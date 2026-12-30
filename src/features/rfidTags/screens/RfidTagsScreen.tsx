import { uiText } from '@/lib/i18n';
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Menu, NativeSelect, Pagination, Popover, Stack } from '@mantine/core'
import {
  IconChevronDown, IconCircleCheck, IconDots, IconEye, IconFilterPlus, IconPencil, IconPlayerPause,
  IconPlus, IconSearch, IconTag, IconToggleLeft, IconUserMinus, IconUserPlus, IconUsers, IconUserX,
} from '@tabler/icons-react'
import { GridActions } from '@/components/common/GridActions'
import { env } from '@/config/env'
import { useAccess } from '@/features/access/useAccess'
import { getStoredStationId, getStoredUser } from '@/lib/storage/secureStore'
import { downloadGridCsv } from '@/components/common/gridFiles'
import type { RfidTagDto } from '../api/rfidTags.api'
import { useStationRfidTags } from '../api/rfidTags.hooks'
import { RfidTagDialog, type TagAction } from './RfidTagDialog'
import './rfidTags.css'

const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
function stamp(value: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)).replace(' at ', ', ') : '—'
}
const modes = ['all', 'active', 'inactive', 'assigned', 'unassigned'] as const
type Mode = typeof modes[number]
const icons = [IconTag, IconCircleCheck, IconPlayerPause, IconUsers, IconUserX]

function matches(tag: RfidTagDto, mode: Mode) {
  switch (mode) {
    case 'active': return tag.is_active
    case 'inactive': return !tag.is_active
    case 'assigned': return !!tag.attendant_id
    case 'unassigned': return !tag.attendant_id
    default: return true
  }
}

export function RfidTagsScreen() {
  const user = getStoredUser()
  const station = user?.stationId || getStoredStationId() || ''
  const company = user?.companyId || ''
  return <StationTags key={[env.apiUrl, company, station].join('/')} station={station} company={company}/>
}

function StationTags({ company, station }: { company: string, station: string }) {
  const { t } = useTranslation()
  const { can } = useAccess()
  const manage = can('attendants.manage')
  const register = manage || can('attendants.register')
  const canExport = can('reports.export')
  const query = useStationRfidTags(company, station)
  const tags = query.data || []
  const [action, setAction] = useState<TagAction | null>(null)
  const [status, setStatus] = useState<Mode>('all')
  const [assignment, setAssignment] = useState<Mode>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [checked, setChecked] = useState<Set<RfidTagDto['id']>>(new Set())
  const tabs = modes.map((mode, i) => ({
    mode, icon: icons[i], label: t('rfidTags.' + mode),
    count: query.isSuccess ? tags.filter(tag => matches(tag, mode)).length : '—',
    pressed: mode === 'all' ? status === 'all' && assignment === 'all' : mode === status || mode === assignment,
  }))
  const needle = search.trim().toLowerCase()
  const filtered = tags.filter(tag => matches(tag, status) && matches(tag, assignment) &&
    (!needle || [tag.tag_number, tag.label, tag.attendant_name].some(text => text?.toLowerCase().includes(needle))))
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const current = Math.min(pages, page)
  const start = (current - 1) * size
  const rows = filtered.slice(start, start + size)
  const selected = filtered.filter(tag => checked.has(tag.id))
  const marked = rows.filter(tag => checked.has(tag.id)).length
  const headings = [t('rfidTags.tagNumber'), t('rfidTags.label'), t('common.status'),
    t('rfidTags.assignedTo'), t('rfidTags.assignedAt'), t('rfidTags.registered')]
  const statusText = (tag: RfidTagDto) => tag.is_active ? t('rfidTags.active') : t('rfidTags.inactive')
  const holder = (tag: RfidTagDto) => tag.attendant_name || t(tag.attendant_id ? 'rfidTags.assigned' : 'rfidTags.unassigned')
  const exportRows = (selected.length ? selected : filtered).map(tag => [
    tag.tag_number, tag.label || '', statusText(tag), holder(tag),
    stamp(tag.attendant_id ? tag.assigned_at : null), stamp(tag.registered_at || tag.created_at),
  ])

  function changeResults() {
    setPage(1)
    setChecked(new Set())
  }
  function filter(mode: Mode) {
    setStatus(mode === 'active' || mode === 'inactive' ? mode : 'all')
    setAssignment(mode === 'assigned' || mode === 'unassigned' ? mode : 'all')
    changeResults()
  }
  function select(items: RfidTagDto[], value: boolean) {
    const next = new Set(checked)
    items.forEach(tag => value ? next.add(tag.id) : next.delete(tag.id))
    setChecked(next)
  }

  return <section className="rt-page" aria-label={t('rfidTags.title')}>
    <div className="rt-heading">
      <svg className="rt-symbol" viewBox="0 0 72 56" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4.5" aria-hidden="true">
        <rect x="3" y="4" width="66" height="48" rx="10"/>
        <path d="M52 4v10q0 4 4 4h3v-4M34 13h4M21 29q15-14 30 0M27 35q9-9 18 0M34 41l2 2 2-2q-2-2-4 0" />
      </svg>
      <div><h1>{t('rfidTags.title')}</h1><p>{t('rfidTags.description', 'Manage RFID cards, view status, and assign to attendants.')}</p></div>
      <button className="rt-add" disabled={!register || !query.isSuccess} onClick={() => setAction({ kind: 'register' })}>
        <IconPlus/>{t('rfidTags.registerTag')}
      </button>
    </div>
    <div className="rt-stats">
      {tabs.map(({ mode, icon: Icon, count, label, pressed }) =>
        <button key={mode} className={'rt-stat rt-' + mode} onClick={() => filter(mode)} aria-pressed={pressed}>
          <span><Icon/></span><div><strong>{count}</strong>{mode === 'all' ? t('rfidTags.total', 'Total Tags') : label}</div>
        </button>)}
    </div>
    <div className="rt-tools">
      <div role="group" aria-label={uiText('ui.Filter_by_tag_status_or_assignment')} className="rt-tabs">
        {tabs.map(({ mode, label, count, pressed }) =>
          <button key={mode} aria-pressed={pressed} onClick={() => filter(mode)}>{label} ({count})</button>)}
      </div>
      <div className="rt-search"><IconSearch/>
        <input type="search" placeholder={t('rfidTags.searchPlaceholder')} aria-label={t('rfidTags.searchPlaceholder')}
          value={search} onChange={event => { setSearch(event.target.value); changeResults() }}/>
      </div>
      <Popover position="bottom-end" shadow="md" radius="md" width={248}>
        <Popover.Target>
          <button className="rt-filter" aria-label={uiText('ui.Filter_tags')} title={uiText('ui.Combine_status_and_assignment_filters')}
            data-active={status !== 'all' || assignment !== 'all'}><IconFilterPlus/></button>
        </Popover.Target>
        <Popover.Dropdown>
          <Stack gap="xs">
            <NativeSelect label={t('common.status')} value={status}
              onChange={e => { setStatus(e.target.value as Mode); changeResults() }}>
              <option value="all">{uiText('ui.All_statuses')}</option>
              <option value="active">{t('rfidTags.active')}</option>
              <option value="inactive">{t('rfidTags.inactive')}</option>
            </NativeSelect>
            <NativeSelect label={uiText('ui.Assignment')} value={assignment}
              onChange={e => { setAssignment(e.target.value as Mode); changeResults() }}>
              <option value="all">{uiText('ui.All_assignments')}</option>
              <option value="assigned">{t('rfidTags.assigned')}</option>
              <option value="unassigned">{t('rfidTags.unassigned')}</option>
            </NativeSelect>
            <Button variant="default" onClick={() => { setSearch(''); filter('all') }}>{uiText('ui.Reset_filters')}</Button>
          </Stack>
        </Popover.Dropdown>
      </Popover>
      {canExport && <GridActions title={t('rfidTags.title')} file="RFID-Tags" exportMenu hidePrint
        data={{ headers: headings, rows: exportRows }} disabled={!query.isSuccess || !exportRows.length}
        scope={selected.length ? selected.length + ' selected tags' : filtered.length + ' matching tags'}
        csv={() => downloadGridCsv('rfid-tags.csv', { headers: headings, rows: exportRows })}/>}
    </div>
    <div className="rt-panel">
      {query.isError || !company || !station ?
        <div className="rt-empty" role="alert">{uiText('ui.Could_not_load_station_tags') + ' '}<Button size="xs" variant="default" onClick={() => query.refetch()}>{uiText('common.retry')}</Button></div> :
        <div className="rt-scroll" key={[current, size, status, assignment, search].join(':')}>
          <table className="plain-table">
            <thead><tr>
              <th>{canExport && <Checkbox size="xs" color="#d50050" checked={!!marked && marked === rows.length}
                indeterminate={marked > 0 && marked < rows.length} disabled={!rows.length}
                aria-label={uiText('ui.Select_all_tags_on_this_page')} onChange={e => select(rows, e.currentTarget.checked)}/>}</th>
              {headings.map(title => <th key={title}>{title}</th>)}
              <th>{t('common.actions')}</th>
            </tr></thead>
            <tbody>
              {rows.map(tag => {
                const assign = tag.is_active && (tag.attendant_id ? manage : register)
                const edit = assign ? 'assign' : manage ? 'status' : null
                const assigned = !!tag.attendant_id
                return <tr key={tag.id} data-checked={checked.has(tag.id)}>
                  <td>{canExport && <Checkbox size="xs" color="#d50050" checked={checked.has(tag.id)} aria-label={'Select ' + tag.tag_number}
                    onChange={e => select([tag], e.currentTarget.checked)}/>}</td>
                  <td>
                    <button className="rt-number" title={tag.tag_number} onClick={() => setAction({ kind: 'details', tag })}>
                      <IconTag/><span>{tag.tag_number}</span>
                    </button>
                  </td>
                  <td title={tag.label || undefined}>{tag.label || '—'}</td>
                  <td><span className="rt-status" data-active={tag.is_active}>{statusText(tag)}</span></td>
                  <td title={holder(tag)}>{assigned ? holder(tag) : <em>{holder(tag)}</em>}</td>
                  <td data-label={headings[4]}>{stamp(assigned ? tag.assigned_at : null)}</td>
                  <td data-label={headings[5]}>{stamp(tag.registered_at || tag.created_at)}</td>
                  <td>
                    <div className="rt-actions">
                      {edit && <button aria-label={'Edit ' + tag.tag_number} title={assign ? uiText('ui.Edit_assignment') : uiText('ui.Change_status')}
                        onClick={() => setAction({ kind: edit, tag })}><IconPencil/></button>}
                      <Menu position="bottom-end" shadow="sm" withinPortal>
                        <Menu.Target><button aria-label={'Actions for ' + tag.tag_number}><IconDots/></button></Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item leftSection={<IconEye size={16}/>} onClick={() => setAction({ kind: 'details', tag })}>{uiText('ui.View_details')}</Menu.Item>
                          {assign && <Menu.Item leftSection={<IconUserPlus size={16}/>} onClick={() => setAction({ kind: 'assign', tag })}>
                            {assigned ? t('rfidTags.reassign') : t('rfidTags.assignToAttendant')}
                          </Menu.Item>}
                          {manage && assigned && <Menu.Item color="orange" leftSection={<IconUserMinus size={16}/>}
                            onClick={() => setAction({ kind: 'unassign', tag })}>{t('rfidTags.unassign')}</Menu.Item>}
                          {manage && <Menu.Item color={tag.is_active ? 'red' : 'green'} leftSection={<IconToggleLeft size={16}/>}
                            onClick={() => setAction({ kind: 'status', tag })}>
                            {tag.is_active ? t('rfidTags.deactivate') : t('rfidTags.reactivate')}
                          </Menu.Item>}
                        </Menu.Dropdown>
                      </Menu>
                    </div>
                  </td>
                </tr>
              })}
            </tbody>
          </table>
          {!rows.length && <div className="rt-empty">{query.isLoading ? t('common.loading') : t('rfidTags.noTagsFound')}</div>}
        </div>}
      <div className="rt-bottom">
        <span aria-live="polite">{uiText('ui.Showing') + ' '}{filtered.length ? start + 1 : 0} – {start + rows.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{filtered.length}{' ' + uiText('ui.tags')}</span>
        {!!selected.length && <button className="rt-clear" onClick={() => setChecked(new Set())}>{selected.length}{' ' + uiText('ui.selected_Clear')}</button>}
        <label>{uiText('ui.Rows_per_page')}<span><select value={size} aria-label={uiText('ui.Rows_per_page')} onChange={e => { setSize(+e.target.value); setPage(1) }}>
            {[5, 10, 20, 50, 100].map(n => <option key={n}>{n}</option>)}
          </select><IconChevronDown/></span>
        </label>
        <Pagination total={pages} value={current} onChange={setPage} color="#cd004d" radius="md" size="sm" siblings={1}/>
      </div>
    </div>
    {action && <RfidTagDialog action={action} station={station} company={company} tags={tags} onClose={() => setAction(null)}/>}
  </section>
}
