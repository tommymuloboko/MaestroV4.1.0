import { uiText } from '@/lib/i18n';
import { useState } from 'react'
import { Alert, Button, Group, Modal, Select, Stack, Textarea, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconTag, IconUser } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getAttendant } from '@/features/attendants/api/attendants.api'
import { getEnrollmentAttendants } from '@/features/enrollment/api/enrollment.api'
import { useEnrollmentAttendants } from '@/features/enrollment/api/enrollment.hooks'
import { numberOf } from '@/features/access/employeeRfid'
import { assignRfidTag, getRfidTag, getRfidTags, registerRfidTag, unassignRfidTag, updateRfidTagStatus,
  type RfidTagDto } from '../api/rfidTags.api'

export type TagAction = { kind: 'register' } | {
  kind: 'assign' | 'unassign' | 'status' | 'details'
  tag: RfidTagDto
}

interface Props {
  action: TagAction
  tags: RfidTagDto[]
  company: string
  station: string
  onClose: () => void
}

export function RfidTagDialog({ action, tags, company, station, onClose }: Props) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const roster = useEnrollmentAttendants()
  const tag = action.kind === 'register' ? null : action.tag
  const [input, setInput] = useState('')
  const [label, setLabel] = useState('')
  const [notes, setNotes] = useState('')
  const [recipient, setRecipient] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const number = numberOf(input)
  const duplicate = !!number && tags.some(card => numberOf(card.tag_number) === number)
  const assigned = new Set(tags.map(card => card.attendant_id))
  const options = (roster.data?.attendants ?? [])
    .filter(a => !a.rfid_tag && !a.tag_number && !assigned.has(a.id))
    .map(a => ({ value: a.id, label: a.full_name }))
  const target = options.find(person => person.value === recipient)
  const titles = {
    register: t('rfidTags.registerModal.title'),
    assign: tag?.attendant_id ? 'Reassign RFID Tag' : t('rfidTags.assignModal.title'),
    unassign: 'Unassign RFID Tag',
    status: tag?.is_active ? t('rfidTags.statusModal.deactivateTitle') : t('rfidTags.statusModal.reactivateTitle'),
    details: 'RFID Tag Details',
  }
  const buttons = {
    register: t('rfidTags.registerTag'),
    assign: tag?.attendant_id ? t('rfidTags.reassign') : t('rfidTags.assignModal.assign'),
    unassign: t('rfidTags.unassign'),
    status: tag?.is_active ? t('rfidTags.deactivate') : t('rfidTags.reactivate'),
    details: '',
  }
  const disabled = busy || (action.kind === 'register' && (!number || duplicate)) ||
    (action.kind === 'assign' && (!target || !roster.isSuccess))

  async function save() {
    if (disabled || action.kind === 'details') return
    setBusy(true)
    setError('')
    let released = false
    try {
      if (!tag) {
        const saved = await registerRfidTag({ tag_number: number, label: label.trim() || undefined, notes: notes.trim() || undefined })
        if (!saved?.id || numberOf(saved.tag_number) !== number) throw Error('The station did not confirm registration.')
      } else {
        const id = String(tag.id)
        const current = await getRfidTag(id)
        if (!current || String(current.id) !== id || current.station_id !== station || current.company_id !== company ||
            current.attendant_id !== tag.attendant_id || current.is_active !== tag.is_active || current.tag_number !== tag.tag_number)
          throw Error('This tag has changed. Close this window and review the latest details.')
        if (action.kind === 'status') {
          const updated = await updateRfidTagStatus(id, { is_active: !tag.is_active, reason: reason.trim() || undefined })
          if (updated?.is_active !== !tag.is_active) throw Error('The station did not confirm the status change.')
        } else if (action.kind === 'unassign') {
          const updated = await unassignRfidTag(id)
          if (!updated || updated.attendant_id) throw Error('Check the assignment before trying again.')
        } else if (action.kind === 'assign') {
          if (!target || !current.is_active || current.deactivated_at) throw Error('Choose an active tag and an available attendant.')
          // The station assignment endpoint can replace another tag. Verify the recipient first.
          const [profile, list, cards] = await Promise.all([getAttendant(target.value), getEnrollmentAttendants(), getRfidTags()])
          const person = list.attendants.find(a => a.id === target.value)
          if (!person || person.tag_number || person.rfid_tag || profile?.id !== person.id || profile.tag_number ||
              profile.blocked || profile.is_active === false || profile.station_id !== station || profile.company_id !== company ||
              profile.full_name !== target.label || cards.some(card => card.attendant_id === person.id))
            throw Error('This attendant is unavailable or already has a tag. Choose another attendant.')
          if (current.attendant_id) {
            // Explicit release also clears the previous attendant’s stored card number.
            const result = await unassignRfidTag(id)
            if (!result || result.attendant_id) throw Error('The station could not release the tag.')
            released = true
          }
          const result = await assignRfidTag(id, { attendant_id: person.id })
          if (result?.attendant_id !== person.id) throw Error('The station did not confirm the assignment.')
        }
      }
      notifications.show({ color: 'green', message: tag ? 'Tag ' + tag.tag_number + ' updated.' : 'Tag ' + number + ' registered.' })
      onClose()
    } catch (e) {
      if (released) {
        notifications.show({ color: 'red', message: uiText('ui.The_previous_assignment_was_removed_Check_the_tag_before_trying') })
        onClose()
      } else setError(e instanceof Error ? e.message : 'Unable to save this tag.')
    } finally {
      setBusy(false)
      for (const key of ['rfidTags', 'attendants', 'enrollment', 'employee-card']) void client.invalidateQueries({ queryKey: [key] })
    }
  }

  return <Modal opened centered onClose={() => !busy && onClose()} radius="lg" size="md"
    title={<span className="rt-dialog-title"><IconTag/>{titles[action.kind]}</span>}>
    <form className="rt-dialog" onSubmit={event => { event.preventDefault(); void save() }}>
      <Stack gap="sm">
        {tag ? <div className="rt-card-details">
          <strong>{tag.tag_number}</strong>
          <span>{tag.is_active ? t('rfidTags.active') : t('rfidTags.inactive')}</span>
          <span>{tag.label || '—'}</span>
          <span>{tag.attendant_name || t('rfidTags.unassigned')}</span>
          {tag.notes && <p>{tag.notes}</p>}
        </div> : <>
          <TextInput required autoFocus maxLength={100} label={t('rfidTags.tagNumber')}
            placeholder={t('rfidTags.registerModal.tagNumberPlaceholder')} leftSection={<IconTag size={17}/>}
            value={input} onChange={event => setInput(event.target.value)} error={duplicate && uiText('ui.This_tag_is_already_registered')}/>
          <TextInput label={t('rfidTags.label')} placeholder={t('rfidTags.registerModal.labelPlaceholder')}
            value={label} maxLength={100} onChange={event => setLabel(event.target.value)}/>
          <Textarea label={t('common.notes')} placeholder={t('rfidTags.registerModal.notesPlaceholder')}
            value={notes} onChange={event => setNotes(event.target.value)} rows={3}/>
        </>}
        {action.kind === 'assign' && <>
          {tag?.attendant_id && <Alert color="orange">{t('rfidTags.assignModal.currentlyAssigned', { name: tag.attendant_name })}</Alert>}
          <Select required searchable label={t('common.attendant')} placeholder={t('rfidTags.assignModal.selectAttendant')}
            leftSection={<IconUser size={17}/>} data={options} value={recipient} onChange={setRecipient}
            nothingFoundMessage={uiText('ui.No_available_attendants')} error={roster.isError && uiText('ui.Unable_to_load_attendants')}
            description={uiText('ui.Only_attendants_without_an_assigned_tag_are_available')}/>
        </>}
        {action.kind === 'unassign' && <div>{uiText('ui.Remove_this_tag_from') + ' '}{tag?.attendant_name || uiText('ui.this_attendant')}{uiText('ui.It_will_remain_registered_at_the_station')}</div>}
        {action.kind === 'status' && <>
          <div>{t(tag?.is_active ? 'rfidTags.statusModal.deactivateMsg' : 'rfidTags.statusModal.reactivateMsg', { tag: tag?.tag_number })}</div>
          <TextInput label={t('rfidTags.statusModal.reason')} placeholder={t('rfidTags.statusModal.reasonPlaceholder')}
            value={reason} onChange={event => setReason(event.target.value)}/>
        </>}
        {error && <Alert color="red" role="alert">{error}</Alert>}
        <Group justify="flex-end" mt="xs">
          <Button variant="default" disabled={busy} onClick={onClose}>{action.kind === 'details' ? uiText('common.close') : t('common.cancel')}</Button>
          {action.kind !== 'details' && <Button type="submit" color="#cc004b" disabled={disabled} loading={busy}>{buttons[action.kind]}</Button>}
        </Group>
      </Stack>
    </form>
  </Modal>
}
