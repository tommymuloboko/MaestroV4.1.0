import { uiText, useUiLanguage } from '@/lib/i18n';
import { ChangePasswordForm } from '../settings/components/AccountPanel';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Checkbox, Group, Loader, Modal, MultiSelect, Paper, PasswordInput,
  Select, SimpleGrid, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { IconUsers, IconShield, IconBuildingStore, IconKey, IconHistory, IconSearch } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { api } from '@/lib/api/client';
import { env } from '@/config/env';
import { stationUsers } from './stationUsers';
import {RolesPanel} from './RolesPanel'
import {UsersPanel} from './UsersPanel'
import {EmployeeCardStep} from './EmployeeCardStep'
import {FuelAttendantDialog} from './FuelAttendantDialog'
import {AddEmployeeDialog} from './AddEmployeeDialog'
import {checkEmployee,employeeLinkKey,finishCard,inspectCard,type CardSetup,type SetupProgress} from './employeeRfid'
import {AuditLog} from './AuditLog'
import {ConditionsEditor,PermissionMatrix} from './AccessControls'
import {record} from './activity'
import { supportsAttendantCard, actions, gatedActions, pages, resolveAccess, supervisorTemplate, validateConditions, type Directory, type Employee, type Role } from './policy';
import { useAccess } from './useAccess';
import { localAccess,saveLocalAccess,saveStationRole, stationRoleFor, stationRoles } from './localRoles';
import './access.css';
import './roles.css';

const icons=[IconUsers,IconShield,IconBuildingStore,IconKey,IconHistory];
type Change = ({kind:'role'} & Role) |
  {kind:'stations'; id:string; stations:string[]} | {kind:'rules';rules:string[]};

export function AccessScreen(){
  useUiLanguage();
  const {section='users'}=useParams();
  const {session,can}=useAccess();
  const {user}=useAuth();
  const {regional}=useStationConfig();
  const canEnroll=!!session.data?.administrator&&can('attendants.register')&&can('attendants.manage');
  const station=user?stationUsers(api,user,env.apiUrl,localStorage,{list:stationRoles,find:stationRoleFor}):undefined;
  const client=useQueryClient();
  const legacy=!!session.data?.legacy;
  const deviceHistoryOnly=legacy&&section==='audit';
  const key=['station-directory',env.apiUrl,user?.companyId,user?.stationId,user?.id,legacy,deviceHistoryOnly];
  const query=useQuery({queryKey:key,staleTime:10000,retry:false,refetchInterval:legacy?false:30000,
    queryFn:async():Promise<Directory>=>{
      if(deviceHistoryOnly)return {stations:[],employees:[],roles:[],rules:[],logs:[]};
      if(!legacy) return api.get('/access/directory');
      if(!station)throw Error('Please sign in again.');
      const local=await station.directory();
      return {...local,employees:local.employees.map(e=>({...e,access:e.role==='admin'?{}:localAccess(e.id)}))};
    }});
  const [search,setSearch]=useState('');
  const [adding,setAdding]=useState(false);
  const [editCard,setEditCard]=useState<CardSetup>();
  const [addingAttendant,setAddingAttendant]=useState(false);
  const [partial,setPartial]=useState<SetupProgress>();
  const [employee,setEmployee]=useState<Employee>();
  const [ownPassword,setOwnPassword]=useState(false);
  const [reset,setReset]=useState<Employee>();
  const [removing,setRemoving]=useState<Employee>();
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [saveError,setSaveError]=useState('');
  const [savingUser,setSavingUser]=useState(false);
  const [pin,setPin]=useState('');
  const [roleId,setRoleId]=useState('manager');
  const [draft,setDraft]=useState<Role>();
  const [rules,setRules]=useState<string[]>();
  const data=query.data;
  const linkKey=(id:string)=>employeeLinkKey(env.apiUrl,user?.companyId??'',user?.stationId??'',id);
  const staff=data?.employees.map(e=>canEnroll&&!e.attendantId&&user?.stationId&&e.stations.includes(user.stationId)
    ? {...e,attendantId:localStorage.getItem(linkKey(e.id))||undefined}:e)??[];
  const linked=staff.flatMap(e=>e.attendantId?[e.attendantId]:[]);
  function dismiss(){
    setEditCard(undefined);
    setPartial(undefined);
    setAdding(false);
    setEmployee(undefined);setReset(undefined);setPassword('');setConfirm('');setPin('');setSaveError('');
  }
  async function saveUser(account=employee,secret=password,approvalPin=pin,card?:CardSetup){
    if(!data||savingUser||(!account&&!reset))return;
    const progress:SetupProgress=card&&partial?{...partial}:{};
    setSaveError('');
    setSavingUser(true);
    try {
      let warning=progress.warning??'';
      if(account)validateConditions(account.access?.conditions);
      let updated=data;
      const atomic=!legacy&&session.data?.employeeRfid;
      const createSupervisor=account?.role==='new:supervisor';
      if(card){
        if(!canEnroll||!account||account.attendantId||reset)throw Error('You cannot enroll this employee.');
        checkEmployee(card,account,createSupervisor?supervisorTemplate:data.roles.find(r=>r.id===account?.role),user?.stationId,user?.companyId);
        if(!progress.employee){
          if(linked.includes(card.attendantId))throw Error('This attendant already has an employee account.');
          await inspectCard(card);
        }
      }
      if(createSupervisor&&account&&!progress.employee){
        if(!session.data?.administrator||account.id)throw Error('You cannot create this role.');
        const supervisor=(directory:Directory)=>directory.roles.find(r=>r.name.trim().toLowerCase()==='supervisor');
        if(!supervisor(updated)){
          updated=legacy?{...data,roles:[...data.roles,saveStationRole(supervisorTemplate)]}:
            await api.post<Directory>('/access/directory',{kind:'role',...supervisorTemplate});
          client.setQueryData(key,updated);
        }
        const role=supervisor(updated);
        if(!role)throw Error('The station did not confirm the Supervisor role.');
        account={...account,role:role.id};
      }
      if(!progress.employee&&legacy){
        if(!station||!account||reset)throw Error('This operation requires the station access service.');
        const saved=account.id?{record:account,warning:''}:await station.create(account,secret);
        warning=saved.warning;
        const recordWithAccess={...saved.record,access:account.access??{}};
        try{saveLocalAccess(saved.record.id,recordWithAccess.access);}
        catch(error){
          if(account.id)throw error;
          warning='The account was registered, but individual permissions could not be saved on this PC. Check the role before use.';
          recordWithAccess.access={};
        }
        updated={...updated,employees:[...data.employees.filter(e=>e.id!==saved.record.id),recordWithAccess]};
        if(card)progress.employee=recordWithAccess;
        record(account.id?'Employee access updated':'Employee registered',account.username);
        void client.invalidateQueries({queryKey:['access']});
      }else if(!progress.employee){
        const change=reset?{kind:'password',id:reset.id,password:secret}:
          {...account,kind:'employee',pin:approvalPin,...(!account?.id?{password:secret}:{}),...(card&&atomic?{card}:{})};
        updated=await api.post<Directory>('/access/directory',change);
        if(card)progress.employee=updated.employees.find(e=>account?.id?e.id===account.id:e.username===account?.username&&!data.employees.some(old=>old.id===e.id));
      }
      client.setQueryData(key,updated);
      if(card){
        const saved=progress.employee;
        progress.warning=warning;
        if(!saved)throw Error('The station did not confirm the employee. Check User Management before retrying.');
        checkEmployee(card,saved,updated.roles.find(r=>r.id===saved.role),user?.stationId,user?.companyId);
        if(atomic&&!saved.attendantId)throw Error('Check the station directory before assigning another card.');
        if(!saved.attendantId){
          const attendantId=await finishCard(card,progress);
          localStorage.setItem(linkKey(saved.id),attendantId);
          record('Attendant RFID linked',saved.username);
          client.setQueryData(key,{...updated,employees:updated.employees.map(e=>e.id===saved.id?{...e,attendantId}:e)});
        }
      }
      dismiss();
      notifications.show({color:warning?'orange':'green',message:warning||(card?uiText('ui.Employee_saved_and_RFID_card_assigned'):legacy&&account?.id?uiText('ui.Employee_access_saved_on_this_PC'):reset?uiText('ui.Employee_password_reset'):uiText('ui.Employee_saved_to_the_station_database'))});
    }catch(error){
      if(progress.employee)setPartial(progress);
      setSaveError((progress.employee?'Employee saved. Card setup incomplete. Retry here or check Tag Enrollment. ':'')+
        (error instanceof Error?error.message:'Could not save employee.'));
    }finally{
      if(card)for(const area of ['attendants','rfidTags','enrollment','employee-card'])void client.invalidateQueries({queryKey:[area]});
      setSavingUser(false);
    }
  }
  const remove=useMutation({
    gcTime:0, retry:false,
    mutationFn:async(target:Employee)=>{
      if(!legacy)return api.post<Directory>('/access/directory',{kind:'delete',id:target.id});
      if(!station)throw Error('Please sign in again.');
      await station.remove(target.id);
      return {...data!,employees:data!.employees.filter(e=>e.id!==target.id)};
    },
    onSuccess:(updated,target)=>{
      client.setQueryData(key,updated);
      record('Employee removed',target.username);
      setRemoving(undefined);
      const kept=updated.employees.some(e=>e.id===target.id);
      notifications.show({color:kept?'orange':'green',message:kept?
        target.name+' has transaction history, so the account was disabled instead of deleted.':
        legacy?target.name+' was removed. Their station account no longer has any role.':target.name+' was deleted.'});
    },
    onError:error=>notifications.show({message:error.message,color:'red'}),
  });
  const save=useMutation({
    gcTime:0, retry:false,
    mutationFn:async(change:Change)=>api.post<Directory>('/access/directory',change),
    onSuccess:updated=>{
      client.setQueryData(key,updated);
      void client.invalidateQueries({queryKey:['access']});
      dismiss();setRules(undefined);setDraft(undefined);
      notifications.show({message:uiText('ui.Access_changes_saved'),color:'green'});
    },
    onError:error=>notifications.show({message:error.message,color:'red'}),
  });
  if(query.isError) return <Alert color="red">{query.error.message} <Button onClick={()=>void query.refetch()}>{uiText('common.retry')}</Button></Alert>;
  if(!data) return <Loader color="pink"/>;
  const stations=data.stations.map(s=>({value:s.id,label:s.name}));
  const roles=data.roles.map(r=>({value:r.id,label:r.name}));
  const role=draft??data.roles.find(r=>r.id===roleId)??data.roles[0];
  const selected=rules??data.rules;
  const stationPage=section==='stations';
  const match=(value:string)=>value.toLowerCase().includes(search.trim().toLowerCase());
  const employees=stationPage?data.employees.filter(e=>match(e.name+' '+e.username+' '+e.role)):[];
  const employeeRole=data.roles.find(r=>r.id===employee?.role);
  const assigned=employeeRole&&employee?resolveAccess(employeeRole,{grant:employee.access?.grant,revoke:employee.access?.revoke}).grants:[];
  const advanced=legacy||!!session.data?.granular;
  const busy=save.isPending||savingUser;
  const tooLong=new TextEncoder().encode(password).length>72;
  const passwordValid=password.trim().length>=12&&!tooLong&&password===confirm;
  const passwordFields=<Stack gap="xs">

    <PasswordInput label={reset?uiText('ui.New_password'):uiText('login.password')} required autoComplete="new-password"
      description={uiText('ui.Use_at_least_12_characters')} value={password} maxLength={256}
      onChange={e=>setPassword(e.currentTarget.value)}
      error={tooLong?uiText('ui.Password_exceeds_72_UTF_8_bytes'):password&&password.trim().length<12?uiText('ui.Password_is_too_short'):undefined}/>
    <PasswordInput label={uiText('ui.Confirm_password')} required autoComplete="new-password" maxLength={256}
      value={confirm} onChange={e=>setConfirm(e.currentTarget.value)}
      error={confirm&&password!==confirm?uiText('ui.Passwords_do_not_match'):undefined}/>
  </Stack>;
  const admin=!legacy&&!!session.data?.administrator;
  // Administrators can always choose role permissions. Without the server's
  // access service they are saved on this PC (see localRoles.ts).
  const canEditRoles=!!session.data?.administrator;
  function saveRole(){
    try{validateConditions(role.conditions);}catch(e){notifications.show({color:"red",message:(e as Error).message});return;}
    if(!legacy){
      save.mutate({...role,kind:'role'},{onSuccess:updated=>setRoleId(updated.roles.find(r=>r.name===role.name.trim())?.id??roleId)});
      return;
    }
    try{
      const saved=saveStationRole(role);
      record('Role permissions saved',saved.name+' · '+saved.grants.length+' allowed');
      client.setQueryData(key,{...data!,roles:stationRoles()});
      void client.invalidateQueries({queryKey:['access']});
      setRoleId(saved.id);setDraft(undefined);
      notifications.show({color:'green',message:'Permissions for '+saved.name+' saved on this PC.'});
    }catch(error){
      notifications.show({color:'red',message:error instanceof Error?error.message:uiText('ui.Could_not_save_the_role')});
    }
  }
  const rolesPage=section==='roles';
  const usersPage=section==='users';
  return <Stack className={'access-page'+(rolesPage?' access-roles':usersPage?' access-users':'')} gap={0}>
    <div className="access-banner">
      <div className="access-emblem"><IconShield/></div>
      <div><Title order={2}>{uiText('ui.Access_Management')}</Title><Text>{uiText('ui.Manage_users_roles_and_permissions_across_the_fuel_station')}</Text></div>
    </div>
    <nav aria-label={uiText('ui.Access_management')}>{pages.map(([slug,label,grant],i)=>{
      const Icon=icons[i];
      return can(grant)&&<Link key={slug} to={'/settings/'+slug} aria-current={slug===section?'page':undefined}
        onClick={e=>{
          if(draft&&!window.confirm('Discard unsaved changes to this role?')){e.preventDefault();return}
          setSearch('');setDraft(undefined);setRules(undefined);
        }}><Icon/>{label}</Link>;
    })}</nav>
    {legacy&&!rolesPage&&!usersPage&&<Alert color="blue" title={section==='audit'?uiText('ui.Device_history'):uiText('ui.Station_accounts')}>
      {section==='audit'?uiText('ui.Showing_logs_available_on_this_PC_Server_audit_history_requires'):
      section==='approvals'?uiText('ui.Supervisor_PIN_approvals_require_the_station_access_update'):
      uiText('ui.Accounts_are_registered_at_the_station_Role_and_employee_restric')}
    </Alert>}
    {usersPage?<UsersPanel key={JSON.stringify([user?.companyId,user?.stationId,user?.id,legacy])}
      directory={{...data,employees:staff}} legacy={legacy} administrator={!!session.data?.administrator} currentId={user?.id}
      onAddAttendant={canEnroll&&user?.stationId&&user.companyId?()=>setAddingAttendant(true):undefined}
      onAdd={()=>{setSaveError('');setPartial(undefined);setAdding(true);}}
      onEdit={setEmployee} onChangePassword={()=>setOwnPassword(true)} onReset={setReset} onRemove={setRemoving}/>:
    rolesPage&&role?<RolesPanel roles={data.roles} role={role} editable={canEditRoles} stations={stations} advanced={advanced}
      legacy={legacy} busy={busy} dirty={!!draft} onEdit={setDraft} onSelect={id=>{setDraft(undefined);setRoleId(id)}} onSave={saveRole}/>:
    <Paper withBorder radius="lg" p="lg">
      <Stack gap="md">
        <Group justify="space-between">
          <Title order={4}>{pages.find(p=>p[0]===section)?.[1]}</Title>
          {stationPage&&<TextInput aria-label={uiText('common.search')} placeholder={uiText('ui.Find_an_employee')} value={search}
            leftSection={<IconSearch size={16}/>} onChange={e=>setSearch(e.currentTarget.value)}/>}
        </Group>
        {stationPage&&<Table.ScrollContainer minWidth={640}><Table verticalSpacing="sm" highlightOnHover>
          <Table.Thead><Table.Tr>{['Employee','Role','Stations','Status',''].map(label=><Table.Th key={label}>{label}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{employees.map(e=><Table.Tr key={e.id}>
            <Table.Td><b>{e.name}</b><Text size="xs" c="dimmed">{e.username}</Text></Table.Td>
            <Table.Td>{roles.find(r=>r.value===e.role)?.label??uiText('shifts.transactions.unassigned')}{(!!e.access?.grant?.length||!!e.access?.revoke?.length)&&<Text fz="xs" c="dimmed">+{e.access?.grant?.length??0} / −{e.access?.revoke?.length??0}{' ' + uiText('ui.individual')}</Text>}</Table.Td>
            <Table.Td>{stations.filter(s=>e.stations.includes(s.value)).map(s=>s.label).join(', ')}</Table.Td>
            <Table.Td>{legacy&&e.id!==user?.id?<Badge color="gray">{uiText('rfidTags.registered')}</Badge>:<Badge color={e.active?'teal':'gray'}>{e.active?uiText('settings.attendantsPanel.tagActive'):uiText('debtors.settingsTab.disabled')}</Badge>}</Table.Td>
            <Table.Td><Group gap="xs" justify="flex-end">
              {admin&&e.role!=='admin'&&<Button variant="light" size="xs" onClick={()=>setEmployee(e)}>{uiText('ui.Assign_stations')}</Button>}</Group></Table.Td>
          </Table.Tr>)}</Table.Tbody></Table>{!employees.length&&<Text py="md">{uiText('ui.No_matching_employees')}</Text>}</Table.ScrollContainer>}
        {section==='approvals'&&<>
          <Text size="sm">{uiText('ui.Require_a_second_employee_with_PIN_authorization_and_the_same_ac')}</Text>
          <Checkbox.Group value={selected} onChange={setRules}><SimpleGrid cols={{base:1,md:2}}>
            {actions.filter(a=>gatedActions.includes(a.id)).map(a=><Checkbox disabled={!admin} color="pink" key={a.id} label={a.title+' · '+a.label} value={a.id}/>)}
          </SimpleGrid></Checkbox.Group>
          <Button ml="auto" loading={busy} disabled={!admin||!rules} onClick={()=>save.mutate({kind:'rules',rules:selected})}>{uiText('ui.Save_approval_rules')}</Button>
        </>}
        {section==='audit'&&can('settings.audit')&&<AuditLog logs={data.logs} stations={data.stations}/>}
      </Stack>
    </Paper>}
    <Modal opened={!!removing} onClose={()=>{if(!remove.isPending)setRemoving(undefined);}} title={uiText('ui.Delete_employee')} centered>
      {removing&&<Stack>
        <Text>{uiText('common.delete') + ' '}<b>{removing.name}</b> ({removing.username}{uiText('ui.They_will_no_longer_be_able_to_use_Maestro_Lite')}</Text>
        {legacy&&<Text size="sm" c="dimmed">{uiText('ui.The_station_server_keeps_the_account_record_but_all_of_its_roles')}</Text>}
        <Group justify="flex-end">
          <Button variant="default" disabled={remove.isPending} onClick={()=>setRemoving(undefined)}>{uiText('common.cancel')}</Button>
          <Button color="red" loading={remove.isPending} onClick={()=>remove.mutate(removing)}>{uiText('common.delete')}</Button>
        </Group>
      </Stack>}
    </Modal>
    <Modal opened={ownPassword} onClose={()=>setOwnPassword(false)} title={uiText('ui.My_account')} centered>
      {ownPassword&&<ChangePasswordForm/>}
    </Modal>
    <Modal opened={!!reset} onClose={()=>{if(!busy)dismiss();}} title={uiText('ui.Reset_Password')} centered>
      {reset&&<Stack>
        <Text fw={600}>{reset.name} ({reset.username})</Text>
        {passwordFields}
        {saveError&&<Alert color="red">{saveError}</Alert>}
        <Button color="pink" loading={busy} disabled={!passwordValid} onClick={()=>void saveUser()}>{uiText('ui.Reset_Password')}</Button>
      </Stack>}
    </Modal>
    {addingAttendant&&usersPage&&canEnroll&&user?.stationId&&user.companyId&&<FuelAttendantDialog
      key={JSON.stringify([user.companyId,user.stationId,user.id])} station={user.stationId} company={user.companyId}
      stationName={stations.find(s=>s.value===user.stationId)?.label??'Current station'} country={regional.region.name}
      linked={linked} onClose={()=>setAddingAttendant(false)}/>}
    {adding&&usersPage&&session.data?.administrator&&<AddEmployeeDialog
      key={JSON.stringify(['add-employee',user?.companyId,user?.stationId,user?.id,legacy])}
      roles={data.roles} stations={stations} currentStation={user?.stationId} legacy={legacy} advanced={advanced}
      company={user?.companyId} country={regional.region.name} canEnroll={canEnroll} linked={linked} resume={!!partial?.employee}
      busy={busy} saveError={saveError} onClose={dismiss} onCreate={saveUser}/>}
    <Modal opened={!!employee} size="xl" onClose={()=>{if(!busy)dismiss();}} title={section==='stations'?uiText('ui.Station_Access'):uiText('ui.Edit_employee')} centered>
      {employee&&<Stack>
        {section==='stations'?<b>{employee.name}</b>:<>
          <TextInput disabled={legacy} required label={uiText('settings.attendantsPanel.namePlaceholder')} value={employee.name} onChange={e=>setEmployee({...employee,name:e.currentTarget.value})}/>
          <TextInput required label={uiText('login.username')} disabled value={employee.username}/>
          <Select disabled={legacy} label={uiText('common.role')} required value={employee.role} data={roles.filter(r=>r.value!=='admin')} allowDeselect={false}
            onChange={v=>{if(v){setPin('');setEmployee({...employee,role:v,access:{}});}}}/>
          {!legacy&&<Switch color="pink" label={uiText('ui.Active_employee')} checked={employee.active} onChange={e=>setEmployee({...employee,active:e.currentTarget.checked})}/>}
          {!legacy&&assigned.includes('supervisor.approve')&&
            <PasswordInput label={uiText('ui.New_supervisor_PIN')} description={uiText('ui.6_12_digits_Leave_blank_to_retain_an_existing_PIN')} autoComplete="new-password" value={pin} onChange={e=>setPin(e.currentTarget.value)}/>}
        </>}
        <MultiSelect disabled={legacy} label={uiText('ui.Authorized_stations')} required data={stations} value={employee.stations} onChange={ids=>setEmployee({...employee,stations:ids})}/>
        {usersPage&&(employee.attendantId?
          <Text size="sm">{uiText('ui.Attendant_linked_Manage_the_tag_under_Attendants_RFID_Tags')}</Text>:
          <EmployeeCardStep name={employee.name} station={user?.stationId??''} company={user?.companyId??''}
            stationName={stations.find(s=>s.value===user?.stationId)?.label??'Current station'} country={regional.region.name}
            linked={linked} plan={editCard} change={setEditCard}
            disabledReason={!supportsAttendantCard(employeeRole)?'Select a Pump Attendant, Station Manager or Supervisor role to assign an RFID tag.':
              !canEnroll?'Attendant registration and management permissions are required.':
              !employee.active?'Activate the employee before assigning a tag.':
              !user?.companyId||!user.stationId||!employee.stations.includes(user.stationId)?'Authorize the signed-in station to assign a tag.':''}/>)}
        {section==='users'&&advanced&&employeeRole&&employeeRole.id!=='admin'&&<>
          <details className="access-detail"><summary>{uiText('ui.Individual_permissions') + ' '}{assigned.length}{' ' + uiText('ui.allowed')}</summary>
            <PermissionMatrix base={employeeRole.grants} value={assigned} onChange={next=>{
              setPin('');
              setEmployee({...employee,access:{...employee.access,grant:next.filter(k=>!employeeRole.grants.includes(k)),revoke:employeeRole.grants.filter(k=>!next.includes(k))}});
            }}/>
          </details>
          <details className="access-detail"><summary>{uiText('ui.When_where_and_limits')}</summary>
            <ConditionsEditor base={employeeRole.conditions??{}} stations={stations} value={employee.access?.conditions}
              onChange={conditions=>setEmployee({...employee,access:{...employee.access,conditions}})}/>
          </details>
        </>}
        {saveError&&<Alert color="red">{saveError}</Alert>}
        <Button loading={busy} disabled={!employee.name.trim()||!employee.username.trim()||!employee.stations.length||!!pin&&!/^\d{6,12}$/.test(pin)}
          onClick={()=>section==='stations'?save.mutate({kind:'stations',id:employee.id,stations:employee.stations}):void saveUser(employee,password,pin,editCard)}>{partial?uiText('ui.Retry_card_setup'):uiText('ui.Save_changes')}</Button>
      </Stack>}
    </Modal>
  </Stack>;
}
