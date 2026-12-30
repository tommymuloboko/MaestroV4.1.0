import { uiLabel, uiText } from '@/lib/i18n';
import { useState } from 'react'
import { Menu } from '@mantine/core'
import { IconDots, IconEye, IconSearch, IconTag, IconTrash, IconUserMinus, IconUserPlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { usable } from '@/features/access/employeeRfid'
import type { RfidTagDto } from '@/features/rfidTags/api/rfidTags.api'

const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
})

export function TagTime({ value }: { value: string | null }) {
  if (!value || !Number.isFinite(Date.parse(value))) return <>—</>
  return <time dateTime={value}>{dateTime.format(new Date(value)).replace(' at ', ', ')}</time>
}

interface RegisterProps {
  tags: RfidTagDto[]
  selected: string
  loading: boolean
  error: boolean
  busy: boolean
  manage: boolean
  enroll: boolean
  onOpen: (tag: RfidTagDto | null) => void
  onManage: (tag: RfidTagDto) => void
}

export function TagRegister({ tags, selected, loading, error, busy, manage, enroll, onOpen, onManage }: RegisterProps) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const filters = [
    { id: 'all', title: 'All Tags', rows: tags },
    { id: 'free', title: 'Unassigned', rows: tags.filter(tag => !tag.attendant_id) },
    { id: 'linked', title: 'Assigned', rows: tags.filter(tag => tag.attendant_id) },
    { id: 'registered', title: 'Registered', rows: tags.filter(tag => tag.registered_at) },
  ]
  const needle = search.trim().toLowerCase()
  const rows = filters.find(f => f.id === filter)!.rows.filter(tag =>
    [tag.tag_number, tag.attendant_name, tag.label].some(value => value?.toLowerCase().includes(needle)))
  return <section className="te-panel te-register" aria-label={uiText('ui.Station_tags')}>
    <div className="te-toolbar">
      <div className="te-tabs" role="group" aria-label={uiText('ui.Filter_tags')}>
        {filters.map(f => <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
          {uiLabel(f.title)} ({loading || error ? '—' : f.rows.length})
        </button>)}
      </div>
      <div className="te-field te-search"><IconSearch/>
        <input type="search" aria-label={uiText('ui.Search_tags')} placeholder={uiText('ui.Search_tags_2')} value={search} onChange={e => setSearch(e.target.value)}/>
      </div>
    </div>
    <div className="te-scroll" key={filter + search}>
      <table className="plain-table">
        <thead><tr>
          <th aria-label={uiText('common.select')}/><th>{t('enrollment.tagNumber')}</th><th>{uiText('rfidTags.label')}</th>
          <th>{uiText('settings.attendantsPanel.colStatus')}</th><th>{uiText('settings.attendantsPanel.colAttendant')}</th><th>{uiText('ui.Registered_At')}</th><th aria-label={uiText('settings.attendantsPanel.colActions')}/>
        </tr></thead>
        <tbody>
          {rows.map(tag => {
            const active = tag.is_active && !tag.deactivated_at
            const chosen = selected === String(tag.id)
            return <tr key={tag.id} className={chosen ? 'is-chosen' : undefined}>
              <td><input type="checkbox" checked={chosen} disabled={busy} aria-label={'Show details for ' + tag.tag_number}
                onChange={() => onOpen(chosen ? null : tag)}/></td>
              <td><button className="te-number" disabled={busy} onClick={() => onOpen(tag)}><IconTag/>{tag.tag_number}</button></td>
              <td title={tag.label || undefined}>{tag.label || '—'}</td>
              <td><span className={'te-badge ' + (active ? 'is-green' : '')}>
                {!active ? uiText('common.inactive') : tag.registered_at ? uiText('rfidTags.registered') : uiText('settings.attendantsPanel.tagActive')}
              </span></td>
              <td>{tag.attendant_name || (tag.attendant_id ? uiText('rfidTags.assigned') : <em>{uiText('shifts.transactions.unassigned')}</em>)}</td>
              <td><TagTime value={tag.registered_at}/></td>
              <td>
                <Menu position="bottom-end" withinPortal shadow="sm">
                  <Menu.Target><button className="te-more" disabled={busy} aria-label={'Actions for ' + tag.tag_number}><IconDots/></button></Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item leftSection={<IconEye size={16}/>} onClick={() => onOpen(tag)}>{uiText('ui.View_details')}</Menu.Item>
                    {enroll && usable(tag) && <Menu.Item leftSection={<IconUserPlus size={16}/>} onClick={() => onOpen(tag)}>{uiText('ui.Assign_to_attendant')}</Menu.Item>}
                    {manage && <Menu.Item color="red" leftSection={tag.attendant_id ? <IconUserMinus size={16}/> : <IconTrash size={16}/>}
                      onClick={() => onManage(tag)}>{tag.attendant_id ? uiText('ui.Unassign_tag') : uiText('ui.Delete_tag')}</Menu.Item>}
                  </Menu.Dropdown>
                </Menu>
              </td>
            </tr>
          })}
          {!rows.length && <tr><td colSpan={7} className="te-empty">
            {loading ? uiText('ui.Loading_tags') : error ? uiText('ui.Could_not_load_station_tags') : tags.length ? uiText('ui.No_matching_tags') : uiText('ui.No_tags_registered_yet')}
          </td></tr>}
        </tbody>
      </table>
    </div>
  </section>
}
