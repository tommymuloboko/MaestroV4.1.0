import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getEnrollmentAttendants } from '../enrollment/api/enrollment.api';
import { env } from '@/config/env';
import { Modal, Pagination, Popover } from '@mantine/core';
import {
  IconChevronDown, IconCircleCheck, IconDots, IconFilter, IconKey, IconLock,
  IconMapPin, IconPencil, IconPlus, IconSearch, IconShieldCheck, IconTrash, IconUsers, IconX,
} from '@tabler/icons-react';
import { resolveAccess, type Directory, type Employee } from './policy';
import './users.css';

type Props = {
  directory: Directory;
  legacy: boolean;
  administrator: boolean;
  currentId?: string;
  onAdd: () => void;
  onAddAttendant?: () => void;
  onEdit: (employee: Employee) => void;
  onChangePassword: () => void;
  onReset: (employee: Employee) => void;
  onRemove: (employee: Employee) => void;
};

const roleColors: Record<string, string> = {
  admin: 'rose', manager: 'blue', cashier: 'purple', attendant: 'teal', accountant: 'orange',
};
const avatarColors = ['rose', 'blue', 'purple', 'teal', 'orange'];

function AttendantDetails({id}:{id:string}){
  useUiLanguage();
  const roster=useQuery({queryKey:['employee-card',env.apiUrl,'profile',id],queryFn:getEnrollmentAttendants,retry:false});
  const profile=roster.data?.attendants.find(person=>person.id===id);
  return <>
    <dt>{uiText('settings.attendantsPanel.colAttendant')}</dt><dd>{profile?.full_name??(roster.isLoading?uiText('ui.Loading'):uiText('ui.Unavailable_at_this_station'))}</dd>
    {profile&&<><dt>{uiText('ui.RFID_card_2')}</dt><dd>{profile.rfid_tag||profile.tag_number||uiText('shifts.transactions.unassigned')}</dd></>}
  </>;
}

export function UsersPanel({
  directory: {employees, roles, stations}, legacy, administrator, currentId,
  onAdd, onAddAttendant, onEdit, onChangePassword, onReset, onRemove,
}: Props) {
  useUiLanguage();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(5);
  const [detailId, setDetailId] = useState<string>();
  const roleMap = new Map(roles.map(r => [r.id, r]));
  const roleName = (e: Employee) => roleMap.get(e.role)?.name ?? 'Unassigned';
  const stationNames = (e: Employee) => stations.filter(s => e.stations.includes(s.id)).map(s => s.name).join(', ') || 'Unassigned';
  // Older station directories only confirm the signed-in account's status.
  const statusOf = (e: Employee) => legacy && e.id !== currentId ? 'Registered' : e.active ? 'Active' : 'Inactive';
  const unknown = employees.some(e => statusOf(e) === 'Registered');
  const active = employees.filter(e => statusOf(e) === 'Active').length;
  const summary = [
    {label:'Total Users', value:employees.length, Icon:IconUsers, color:'rose'},
    {label:'Active Users', value:unknown ? '—' : active, Icon:IconCircleCheck, color:'green'},
    {label:'Inactive Users', value:unknown ? '—' : employees.length - active, Icon:IconLock, color:'orange'},
    {label:'Roles', value:roles.length, Icon:IconShieldCheck, color:'blue'},
  ];
  const query = search.trim().toLowerCase();
  const filtered = employees.filter(e =>
    (!role || (roleMap.has(e.role) ? e.role : 'unassigned') === role) && (!status || statusOf(e) === status) &&
    (!query || [e.name, e.username, roleName(e), e.role].some(text => text.toLowerCase().includes(query)))
  );
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const start = (current - 1) * size;
  const selected = employees.find(e => e.id === detailId);
  const selectedRole = selected && roleMap.get(selected.role);
  function clearFilters() {
    setRole('');
    setStatus('');
    setPage(1);
  }
  return <div className="um-directory">
    <div className="um-stats" aria-label={uiText('ui.User_totals')}>
      {summary.map(({label, value, Icon, color}) =>
        <div className="um-stat" data-color={color} key={label}
          title={value === '—' ? uiText('ui.The_station_does_not_report_the_status_of_all_registered_account') : undefined}>
          <span><Icon/></span>
          <div>{label}<strong>{value}</strong></div>
        </div>)}
    </div>

    <section className="um-panel" aria-labelledby="um-heading">
      <div className="um-toolbar">
        <div className="um-title">
          <IconUsers/>
          <div>
            <h3 id="um-heading">{uiText('admin.userManagement')}</h3>
            <p>{legacy ? uiText('ui.Accounts_are_registered_at_the_station_Role_and_employee_restric_2') :
              uiText('ui.Accounts_are_registered_at_the_station_Role_and_employee_restric_3')}</p>
          </div>
        </div>
        <div className="um-tools">
          <label className="um-search">
            <IconSearch/>
            <input aria-label={uiText('ui.Search_employees')} type="search" placeholder={uiText('ui.Search_employee_username_or_role')}
              value={search} onChange={e => {setSearch(e.currentTarget.value); setPage(1);}}/>
          </label>
          <Popover position="bottom-end" width={244} shadow="md" radius="md" trapFocus returnFocus>
            <Popover.Target>
              <button className="um-filter" aria-label={uiText('ui.Filter_users')} title={uiText('ui.Filter_by_role_or_status')} data-active={!!(role || status)}>
                <IconFilter/>
              </button>
            </Popover.Target>
            <Popover.Dropdown>
              <div className="um-filters">
                <label>{uiText('common.role')}<select value={role} onChange={e => {setRole(e.currentTarget.value); setPage(1);}}>
                  <option value="">{uiText('ui.All_Roles')}</option>
                  {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  {employees.some(e => !roleMap.has(e.role)) && <option value="unassigned">{uiText('shifts.transactions.unassigned')}</option>}
                </select></label>
                <label>{uiText('settings.attendantsPanel.colStatus')}<select value={status} onChange={e => {setStatus(e.currentTarget.value); setPage(1);}}>
                  <option value="">{uiText('ui.All_statuses')}</option><option>Active</option><option>Inactive</option>
                  {unknown && <option>Registered</option>}
                </select></label>
                <button onClick={clearFilters} disabled={!role && !status}>{uiText('ui.Clear_filters')}</button>
              </div>
            </Popover.Dropdown>
          </Popover>
          {onAddAttendant && <button className="um-add" onClick={onAddAttendant}><IconPlus/>{uiText('ui.Add_Fuel_Attendant')}</button>}
          {administrator && <button className="um-add" onClick={onAdd}><IconPlus/>{uiText('ui.Add_Employee')}</button>}
        </div>
      </div>
      {(role || status) && <div className="um-applied">
        {role && <button onClick={() => {setRole(''); setPage(1);}}>{roleMap.get(role)?.name ?? uiText('shifts.transactions.unassigned')}<IconX/></button>}
        {status && <button onClick={() => {setStatus(''); setPage(1);}}>{status}<IconX/></button>}
      </div>}
      <div className="um-scroll">
        <table className="plain-table" aria-label={uiText('ui.Station_users')}>
          <thead><tr>{['Employee','Username','Role','Station(s)','Status','Actions'].map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>
            {filtered.slice(start, start + size).map(e => {
              const self = e.id === currentId;
              const editable = administrator && e.role !== 'admin';
              const statusLabel = statusOf(e);
              const overrides = e.access;
              return <tr key={e.id}>
                <td><div className="um-person">
                  <span className="um-avatar" data-color={avatarColors[employees.indexOf(e) % avatarColors.length]} aria-hidden="true">
                    {(e.name.trim() || e.username).charAt(0).toUpperCase()}
                  </span>
                  <div><strong>{e.name || e.username}</strong><small>{roleName(e)}</small></div>
                </div></td>
                <td>{e.username}</td>
                <td>
                  <span className="um-role" data-color={roleColors[e.role] ?? 'blue'}>{roleName(e)}</span>
                  {(!!overrides?.grant?.length || !!overrides?.revoke?.length) &&
                    <small>+{overrides?.grant?.length ?? 0} / −{overrides?.revoke?.length ?? 0}{' ' + uiText('ui.individual')}</small>}
                </td>
                <td><div className="um-stations"><IconMapPin/>{stationNames(e)}</div></td>
                <td><span className="um-status" data-status={statusLabel}>
                  {statusLabel === 'Active' ? <IconCircleCheck/> : statusLabel === 'Inactive' ? <IconLock/> : <IconShieldCheck/>}
                  {statusLabel}
                </span></td>
                <td><div className="um-actions">
                  {editable && <button title={legacy ? uiText('ui.Edit_access') : uiText('ui.Edit_employee')} aria-label={'Edit '+e.name}
                    onClick={() => onEdit(e)}><IconPencil/></button>}
                  {self ? <button className="um-key" aria-label={uiText('ui.Change_my_password')} title={uiText('ui.Change_password')} onClick={onChangePassword}><IconKey/></button> :
                    editable && !legacy && <button className="um-key" aria-label={'Reset password for '+e.name} title={uiText('ui.Reset_password')}
                      onClick={() => onReset(e)}><IconKey/></button>}
                  {editable && !self && <button className="um-delete" title={uiText('ui.Delete_employee')} aria-label={'Delete '+e.name}
                    onClick={() => onRemove(e)}><IconTrash/></button>}
                  <button title={uiText('ui.Account_details')} aria-label={'Account details for '+e.name}
                    onClick={() => setDetailId(e.id)}><IconDots/></button>
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
        {!filtered.length && <div className="um-empty">
          {employees.length ? <>{uiText('ui.No_matching_employees_2') + ' '}<button onClick={() => {clearFilters(); setSearch('');}}>{uiText('ui.Clear_search_and_filters')}</button></> :
            uiText('ui.No_employees_registered_at_this_station')}
        </div>}
      </div>
      <footer className="um-footer">
        <span aria-live="polite">{uiText('ui.Showing') + ' '}<strong>{filtered.length ? start+1 : 0} – {Math.min(start+size, filtered.length)}</strong>{' ' + uiText('shifts.attendantBalancing.of') + ' '}<strong>{filtered.length} {filtered.length === 1 ? uiText('ui.user') : uiText('ui.users')}</strong></span>
        <Pagination total={pages} value={current} onChange={setPage} color="pink" siblings={0}
          getControlProps={control => ({'aria-label':control+' page'})}/>
        <label>{uiText('ui.Rows_per_page')}<select value={size} onChange={e => {setSize(Number(e.currentTarget.value)); setPage(1);}}>
          {[5,10,20,50].map(n => <option key={n}>{n}</option>)}
        </select><IconChevronDown/></label>
      </footer>
    </section>

    <Modal opened={!!selected} onClose={() => setDetailId(undefined)} title={uiText('ui.Account_details')} centered>
      {selected && <dl className="um-details">
        <dt>{uiText('ui.Employee')}</dt><dd>{selected.name}</dd>
        <dt>{uiText('login.username')}</dt><dd>{selected.username}</dd>
        <dt>{uiText('common.role')}</dt><dd>{roleName(selected)}</dd>
        <dt>{uiText('ui.Station_s')}</dt><dd>{stationNames(selected)}</dd>
        <dt>{uiText('settings.attendantsPanel.colStatus')}</dt><dd>{statusOf(selected)}</dd>
        {administrator&&selected.attendantId&&<AttendantDetails id={selected.attendantId}/>}
        {selectedRole && <><dt>{uiText('ui.Permissions')}</dt><dd>{resolveAccess(selectedRole, selected.access).grants.length}{' ' + uiText('ui.allowed')}</dd></>}
      </dl>}
    </Modal>
  </div>;
}
