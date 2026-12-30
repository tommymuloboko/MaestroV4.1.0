import { uiText } from '@/lib/i18n';
import { useRef, useState } from 'react'
import { Button, Group, Modal, Stack } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlarm, IconCheck, IconChevronDown, IconCreditCard, IconInfoCircle, IconNotes,
  IconTag, IconUser, IconUserCheck, IconUsers, IconUserX, IconX } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { env } from '@/config/env'
import { api } from '@/lib/api/client'
import { getStoredStationId, getStoredUser } from '@/lib/storage/secureStore'
import { useAccess } from '@/features/access/useAccess'
import { assignAttendantCard, cardIssue, inspectCard, numberOf, registerCard, usable, type CardSetup, type SetupProgress } from '@/features/access/employeeRfid'
import { getRfidTags, unassignRfidTag, type RfidTagDto } from '@/features/rfidTags/api/rfidTags.api'
import { useStationRfidTags } from '@/features/rfidTags/api/rfidTags.hooks'
import { useDeleteTag, useDismissTag, useEnrollmentAttendants, useEnrollmentReader, usePendingTags } from '../api/enrollment.hooks'
import { EnrollmentReader } from './EnrollmentReader'
import { TagTime, TagRegister } from './TagRegister'
import './tagEnrollment.css'

const blank = { number: '', attendantId: '', tagId: '', label: '', notes: '', scanned: false }
const unassigned = 'leave-unassigned'

export function TagEnrollmentScreen() {
  const user = getStoredUser()
  const station = user?.stationId || getStoredStationId() || ''
  const company = user?.companyId || ''
  return <Enrollment key={[env.apiUrl, company, station].join('/')} company={company} station={station}/>
}

function Enrollment({ station, company }: { station: string, company: string }) {
  const { t } = useTranslation()
  const { can } = useAccess()
  const manage = can('attendants.manage')
  const enroll = manage || can('attendants.register')
  const demo = document.documentElement.dataset.training === 'true'
  const client = useQueryClient()
  const reader = useEnrollmentReader()
  const scans = usePendingTags()
  const attendants = useEnrollmentAttendants()
  const register = useStationRfidTags(company, station)
  const dismiss = useDismissTag()
  const remove = useDeleteTag()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<RfidTagDto | null>(null)
  const [draft, setDraft] = useState<typeof blank | null>(null)
  const personField = useRef<HTMLSelectElement>(null)
  const numberField = useRef<HTMLInputElement>(null)

  const tags = register.data ?? []
  const linked = tags.filter(tag => tag.attendant_id)
  const assigned = new Set(linked.map(tag => tag.attendant_id))
  const available = (attendants.data?.attendants ?? []).filter(a => !a.tag_number && !a.rfid_tag && !assigned.has(a.id))
  const pending = (scans.data?.pending ?? []).filter(scan => scan.station_id === station && scan.company_id === company)
  const cards = [
    { title: t('enrollment.pendingScans'), value: scans.isSuccess ? pending.length : '—', icon: IconTag, color: 'pink' },
    { title: 'Enrolled Tags', value: register.isSuccess ? tags.length : '—', icon: IconUserCheck, color: 'green' },
    { title: 'Assigned Tags', value: register.isSuccess ? linked.length : '—', icon: IconUsers, color: 'orange' },
    { title: 'Unassigned Tags', value: register.isSuccess ? tags.length - linked.length : '—', icon: IconUserX, color: 'purple' },
  ]
  // Only follow the first pending scan until the operator starts filling out the form.
  const form = draft ?? (pending.length ? { ...blank, number: pending[0].tag_number, scanned: true } : blank)
  const selected = tags.find(tag => String(tag.id) === form.tagId)
  const existing = !!form.tagId
  const readOnly = !enroll || (existing && (!selected || !usable(selected)))
  const number = numberOf(form.number)
  const duplicate = !existing && tags.some(tag => numberOf(tag.tag_number) === number)
  const stale = form.scanned && !pending.some(scan => numberOf(scan.tag_number) === number)
  const person = available.find(a => a.id === form.attendantId)
  const leaveFree = !existing && form.attendantId === unassigned
  const ready = !busy && !readOnly && !!number && !!station && !!company && !duplicate && !stale
    && register.isSuccess && attendants.isSuccess && (!!person || leaveFree)

  function openTag(tag: RfidTagDto | null) {
    setDraft(tag ? { ...blank, number: tag.tag_number, tagId: String(tag.id), label: tag.label || '', notes: tag.notes || '' } : blank)
    requestAnimationFrame(() => (tag && usable(tag) ? personField : numberField).current?.focus())
  }

  function openScan(tagNumber: string) {
    if (!form.scanned || form.number !== tagNumber) setDraft({ ...blank, number: tagNumber, scanned: true })
    else setDraft(form)
    requestAnimationFrame(() => personField.current?.focus())
  }

  async function perform(action: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true)
    try {
      await action()
      notifications.show({ message: success, color: 'green' })
    } catch (error) {
      notifications.show({ message: error instanceof Error ? error.message : uiText('ui.Could_not_complete_the_tag_operation'), color: 'red' })
    } finally {
      await Promise.all(['attendants', 'rfidTags', 'enrollment', 'employee-card'].map(area =>
        client.invalidateQueries({ queryKey: [area] })))
      setBusy(false)
    }
  }

  function submit() {
    if (!ready) return
    const plan: CardSetup = {
      station, company, number, tagId: form.tagId, label: form.label, notes: form.notes,
      attendantId: person?.id || '', attendantName: person?.full_name || '',
      phone: '', email: '', nrc: '', country: '',
      source: existing ? 'registered' : form.scanned ? 'scan' : 'manual',
    }
    void perform(async () => {
      if (person) {
        const progress: SetupProgress = {}
        try {
          await assignAttendantCard(plan, progress, person.full_name)
        } catch (error) {
          // Registration can succeed even when the following assignment fails.
          if (progress.tagId) setDraft({ ...form, tagId: progress.tagId, scanned: false })
          throw error
        }
      } else if (leaveFree) {
        const issue = cardIssue(plan)
        if (issue) throw Error(issue)
        await inspectCard(plan)
        await registerCard(plan)
      }
      setDraft(null)
    }, person ? number + ' assigned to ' + person.full_name + '.' : number + ' registered.')
  }

  function manageTag(tag: RfidTagDto) {
    if (!manage) return
    void perform(async () => {
      const current = (await getRfidTags()).find(item => item.id === tag.id)
      if (!current || current.attendant_id !== tag.attendant_id || current.tag_number !== tag.tag_number)
        throw Error('This tag has changed. Review the latest assignment.')
      if (tag.attendant_id) await unassignRfidTag(String(tag.id))
      else await remove.mutateAsync(String(tag.id))
      if (tag.id === selected?.id) setDraft(null)
      setConfirm(null)
    }, tag.attendant_id ? 'Tag unassigned.' : 'Tag deleted.')
  }

  return <div className="te-page">
    <div className="te-title">
      <svg aria-hidden="true" viewBox="0 0 64 56" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d="M14 12H8a5 5 0 0 0-5 5v30a5 5 0 0 0 5 5h48a5 5 0 0 0 5-5V17a5 5 0 0 0-5-5h-6"/>
        <path d="M19 8Q32-3 45 8M24 14Q32 7 40 14M29 20q3-3 6 0M23 27h18M32 27v10l4-5"/>
      </svg>
      <div><h1>{t('enrollment.title')}</h1><p>{uiText('ui.Scan_and_enroll_RFID_cards_for_attendants_and_system_access')}</p></div>
    </div>
    <EnrollmentReader manage={manage} demo={demo} query={reader}/>
    <div className="te-info"><IconInfoCircle/>
      <span>{uiText('ui.Tap_a_card_on_the_enrollment_reader_Choose') + ' '}<b>{uiText('rfidTags.registerModal.register')}</b>{' ' + uiText('ui.to_enter_its_details_or') + ' '}<b>{uiText('enrollment.dismiss')}</b>{' ' + uiText('ui.to_discard_the_scan')}</span>
    </div>
    <div className="te-metrics">
      {cards.map(({ title, value, icon: Icon, color }) => <div key={color} className={'te-panel te-metric te-' + color}>
        <span><Icon/></span><div><strong>{value}</strong>{title}</div>
      </div>)}
    </div>
    <div className="te-work">
      <section className="te-panel te-pending">
        <div className="te-pending-head">
          <h2><IconAlarm/>{t('enrollment.pendingScans')}</h2>
          {demo && reader.data?.reader?.connected && enroll && scans.isSuccess && !pending.length ?
            <button className="te-button te-outline" disabled={busy}
              onClick={() => perform(async () => {
                await api.post('/enrollment/simulate-scan', {})
                if (!form.number && !form.attendantId && !form.label && !form.notes) setDraft(null)
              }, 'Demo card scanned.')}>{uiText('ui.Simulate_scan')}</button> :
            <span className="te-badge is-amber">{scans.isSuccess ? t('enrollment.awaitingApproval', { count: pending.length }) : '—'}</span>}
        </div>
        <div className="te-scroll">
          <table className="plain-table">
            <thead><tr><th>{t('enrollment.tagNumber')}</th><th>{t('enrollment.scannedAt')}</th><th>{t('enrollment.action')}</th></tr></thead>
            <tbody>
              {pending.map(scan => <tr key={scan.tag_number}>
                <td><strong className="te-number"><IconTag/>{scan.tag_number}</strong></td>
                <td><TagTime value={scan.scanned_at}/></td>
                <td><div className="te-buttons">
                  <button className="te-button te-green-button" disabled={!enroll || busy} onClick={() => openScan(scan.tag_number)}>
                    <IconCheck/>{t('enrollment.register')}
                  </button>
                  <button className="te-button te-muted" disabled={!enroll || busy} onClick={() =>
                    perform(async () => {
                      await dismiss.mutateAsync({ tag_number: scan.tag_number })
                      if (form.scanned && form.number === scan.tag_number) setDraft(null)
                    }, 'Scan dismissed.')}>
                    <IconX/>{t('enrollment.dismiss')}
                  </button>
                </div></td>
              </tr>)}
              {!pending.length && <tr><td colSpan={3} className="te-empty">
                {scans.isError ? uiText('ui.Cannot_load_pending_scans') : scans.isLoading ? uiText('ui.Checking_for_scans') : uiText('ui.No_pending_scans')}
              </td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <TagRegister tags={tags} selected={form.tagId} loading={register.isLoading} error={register.isError} busy={busy}
        manage={manage} enroll={enroll} onOpen={openTag} onManage={setConfirm}/>
      <form className="te-panel te-details" onSubmit={e => { e.preventDefault(); submit() }}>
        <h2><IconCreditCard/>{existing ? readOnly ? uiText('ui.Tag_Details') : uiText('ui.Assign_Registered_Tag') : uiText('ui.Register_Tag_Details')}</h2>
        <label>{t('enrollment.tagNumber')} <b>*</b>
          <span className="te-field"><IconTag/>
            <input ref={numberField} required maxLength={100} readOnly={existing || form.scanned || !enroll}
              disabled={busy} value={form.number} placeholder={uiText('ui.Scan_or_enter_a_tag_number')}
              onChange={e => setDraft({ ...form, number: e.target.value })}/>
          </span>
        </label>
        <label>{readOnly ? uiText('settings.attendantsPanel.colAttendant') : <>{uiText('rfidTags.assignToAttendant') + ' '}<b>*</b></>}
          <span className="te-field"><IconUser/>
            {readOnly ? <input readOnly value={selected?.attendant_name || 'Unassigned'}/> :
              <select ref={personField} value={form.attendantId} required disabled={busy || !attendants.isSuccess}
                onChange={e => setDraft({ ...form, attendantId: e.target.value })}>
                <option value="" disabled>{attendants.isError ? uiText('ui.Attendants_unavailable') : uiText('ui.Select_attendant')}</option>
                {available.map(a => <option key={a.id} value={a.id}>{a.full_name}</option>)}
                {!available.length && <option disabled>No available attendants</option>}
                {!existing && <option value={unassigned}>{uiText('ui.Leave_unassigned')}</option>}
              </select>}
            {!readOnly && <IconChevronDown/>}
          </span>
        </label>
        <label>{uiText('rfidTags.label')}<span className="te-field"><IconTag/>
            <input readOnly={existing || !enroll} disabled={busy} maxLength={100} value={form.label} placeholder={existing ? '—' : uiText('ui.e_g_Practice_card_Attendant_card')}
              onChange={e => setDraft({ ...form, label: e.target.value })}/>
          </span>
        </label>
        <label>{uiText('common.notes')}<span className="te-field"><IconNotes/>
            <textarea readOnly={existing || !enroll} disabled={busy} rows={2} value={form.notes} placeholder={existing ? '—' : uiText('advancedShift.cashUp.notesPlaceholder')}
              onChange={e => setDraft({ ...form, notes: e.target.value })}/>
          </span>
        </label>
        {(duplicate || stale || (existing && !selected)) && <small role="alert">
          {duplicate ? uiText('ui.Already_registered_Select_this_tag_from_the_list') : uiText('ui.This_selection_has_changed_Clear_it_and_choose_again')}
        </small>}
        <div className="te-buttons">
          <button type="button" className="te-button" disabled={busy} onClick={() => openTag(null)}>{uiText('ui.Clear')}</button>
          {!readOnly && <button type="submit" className="te-button te-primary" disabled={!ready}>
            <IconCheck/>{existing ? uiText('settings.attendantsPanel.assignTag') : uiText('rfidTags.registerTag')}
          </button>}
        </div>
      </form>
    </div>
    <Modal opened={!!confirm} title={confirm?.attendant_id ? uiText('ui.Unassign_tag') : uiText('ui.Delete_tag')} centered onClose={() => !busy && setConfirm(null)}>
      {confirm && <Stack>
        <div>{confirm.attendant_id ? 'Unassign ' + confirm.tag_number + ' from ' + (confirm.attendant_name || 'this attendant') + '?' :
          'Permanently delete ' + confirm.tag_number + ' from the station?'}</div>
        <Group justify="flex-end">
          <Button variant="default" disabled={busy} onClick={() => setConfirm(null)}>{uiText('common.cancel')}</Button>
          <Button color="red" loading={busy} onClick={() => manageTag(confirm)}>{confirm.attendant_id ? uiText('rfidTags.unassign') : uiText('common.delete')}</Button>
        </Group>
      </Stack>}
    </Modal>
  </div>
}
