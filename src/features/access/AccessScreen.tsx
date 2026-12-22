import { ChangePasswordForm } from '../settings/components/AccountPanel';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Checkbox, Group, Loader, Modal, MultiSelect, Paper, PasswordInput,
  Select, SimpleGrid, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { IconUsers, IconShieldCheck, IconBuildingStore, IconKey, IconHistory, IconPlus, IconSearch, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api/client';
import { env } from '@/config/env';
import { stationUsers } from './stationUsers';
import { actions, gatedActions, modules, pages, type Directory, type Employee, type Role } from './policy';
import { useAccess } from './useAccess';
import { saveStationRole, stationRoleFor, stationRoles } from './localRoles';
import './access.css';

const icons=[IconUsers,IconShieldCheck,IconBuildingStore,IconKey,IconHistory];
type Change = ({kind:'role'} & Role) |
  {kind:'stations'; id:string; stations:string[]} | {kind:'rules';rules:string[]};

export function AccessScreen(){
  const {section='users'}=useParams();
  const {session,can}=useAccess();
  const {user}=useAuth();
  const station=user?stationUsers(api,user,env.apiUrl,localStorage,{list:stationRoles,find:stationRoleFor}):undefined;
  const client=useQueryClient();
  const legacy=!!session.data?.legacy;
  const key=['station-directory',env.apiUrl,user?.companyId,user?.stationId,user?.id,legacy];
  const query=useQuery({queryKey:key,staleTime:10000,retry:false,refetchInterval:legacy?false:30000,
    queryFn:async():Promise<Directory>=>{
      if(!legacy) return api.get('/access/directory');
      if(!station)throw Error('Please sign in again.');
      return station.directory();
    }});
  const [search,setSearch]=useState('');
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
  function dismiss(){
    setEmployee(undefined);setReset(undefined);setPassword('');setConfirm('');setPin('');setSaveError('');
  }
  async function saveUser(){
    if(!data||savingUser||(!employee&&!reset))return;
    setSaveError('');
    setSavingUser(true);
    try {
      let warning='';
      let updated:Directory;
      if(legacy){
        if(!station||!employee||reset)throw Error('This operation requires the station access service.');
        const saved=await station.create(employee,password);
        warning=saved.warning;
        updated={...data,employees:[...data.employees.filter(e=>e.id!==saved.record.id),saved.record]};
      }else{
        const change=reset?{kind:'password',id:reset.id,password}:
          {...employee,kind:'employee',pin,...(!employee?.id?{password}:{})};
        updated=await api.post<Directory>('/access/directory',change);
      }
      client.setQueryData(key,updated);
      dismiss();
      notifications.show({color:warning?'orange':'green',message:warning||(reset?'Employee password reset.':'Employee saved to the station database.')});
    }catch(error){
      setSaveError(error instanceof Error?error.message:'Could not save employee.');
    }finally{setSavingUser(false);}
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
      notifications.show({message:'Access changes saved.',color:'green'});
    },
    onError:error=>notifications.show({message:error.message,color:'red'}),
  });
  if(query.isError) return <Alert color="red">{query.error.message} <Button onClick={()=>void query.refetch()}>Retry</Button></Alert>;
  if(!data) return <Loader color="pink"/>;
  const stations=data.stations.map(s=>({value:s.id,label:s.name}));
  const roles=data.roles.map(r=>({value:r.id,label:r.name}));
  const role=draft??data.roles.find(r=>r.id===roleId)??data.roles[0];
  const selected=rules??data.rules;
  const staff=section==='users'||section==='stations';
  const match=(value:string)=>value.toLowerCase().includes(search.trim().toLowerCase());
  const employees=data.employees.filter(e=>match(e.name+' '+e.username+' '+e.role));
  const events=data.logs.filter(e=>match(Object.values(e).join(' ')));
  const busy=save.isPending||savingUser;
  const tooLong=new TextEncoder().encode(password).length>72;
  const passwordValid=password.trim().length>=12&&!tooLong&&password===confirm;
  const passwordFields=<Stack gap="xs">

    <PasswordInput label={reset?'New password':'Password'} required autoComplete="new-password"
      description="Use at least 12 characters." value={password} maxLength={256}
      onChange={e=>setPassword(e.currentTarget.value)}
      error={tooLong?'Password exceeds 72 UTF-8 bytes':password&&password.trim().length<12?'Password is too short':undefined}/>
    <PasswordInput label="Confirm password" required autoComplete="new-password" maxLength={256}
      value={confirm} onChange={e=>setConfirm(e.currentTarget.value)}
      error={confirm&&password!==confirm?'Passwords do not match':undefined}/>
  </Stack>;
  const admin=!legacy&&!!session.data?.administrator;
  // Administrators can always choose role permissions. Without the server's
  // access service they are saved on this PC (see localRoles.ts).
  const canEditRoles=!!session.data?.administrator;
  function saveRole(){
    if(!legacy){
      save.mutate({...role,kind:'role'},{onSuccess:updated=>setRoleId(updated.roles.find(r=>r.name===role.name.trim())?.id??roleId)});
      return;
    }
    try{
      const saved=saveStationRole(role);
      client.setQueryData(key,{...data!,roles:stationRoles()});
      void client.invalidateQueries({queryKey:['access']});
      setRoleId(saved.id);setDraft(undefined);
      notifications.show({color:'green',message:'Permissions for '+saved.name+' saved on this PC.'});
    }catch(error){
      notifications.show({color:'red',message:error instanceof Error?error.message:'Could not save the role.'});
    }
  }
  return <Stack className="access-page" gap="md">
    <Group justify="space-between">
      <div><Title order={2}>Access Management</Title><Text c="dimmed" size="sm">Manage employee access across fuel stations.</Text></div>
      <Badge size="lg" color="pink" variant="light">{session.data?.role}</Badge>
    </Group>
    <nav aria-label="Access management">{pages.map(([slug,label,grant],i)=>{
      const Icon=icons[i];
      return can(grant)&&<Link key={slug} to={'/settings/'+slug} aria-current={slug===section?'page':undefined}
        onClick={()=>{setSearch('');setDraft(undefined);setRules(undefined);}}><Icon size={18}/>{label}</Link>;
    })}</nav>
    {legacy&&<Alert color="blue" title="Station accounts">
      New accounts are saved on the station server. This list shows your account and employees registered on this device.
      {section==='roles'?' Role permissions you choose here are saved on this PC.':
        ' Editing access and resetting other employees\' passwords require the station access service.'}
    </Alert>}
    <Paper withBorder radius="lg" p="lg">
      <Stack gap="md">
        <Group justify="space-between">
          <Title order={4}>{pages.find(p=>p[0]===section)?.[1]}</Title>
          {(staff||section==='audit')&&<TextInput aria-label="Search" placeholder={staff?'Find an employee':'Search audit logs'} value={search}
            leftSection={<IconSearch size={16}/>} onChange={e=>setSearch(e.currentTarget.value)}/>}
          {session.data?.administrator&&section==='users'&&<Button leftSection={<IconPlus size={16}/>} onClick={()=>setEmployee({
            name:'',id:'',username:'',stations:stations.slice(0,1).map(s=>s.value),role:'cashier',active:true})}>Add employee</Button>}
          {canEditRoles&&section==='roles'&&<Button leftSection={<IconPlus size={16}/>} onClick={()=>setDraft({id:'',name:'',grants:[]})}>New role</Button>}
        </Group>
        {staff&&<Table.ScrollContainer minWidth={640}><Table verticalSpacing="sm" highlightOnHover>
          <Table.Thead><Table.Tr>{['Employee','Role','Stations','Status',''].map(label=><Table.Th key={label}>{label}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{employees.map(e=><Table.Tr key={e.id}>
            <Table.Td><b>{e.name}</b><Text size="xs" c="dimmed">{e.username}</Text></Table.Td>
            <Table.Td>{roles.find(r=>r.value===e.role)?.label??'Unassigned'}</Table.Td>
            <Table.Td>{stations.filter(s=>e.stations.includes(s.value)).map(s=>s.label).join(', ')}</Table.Td>
            <Table.Td>{legacy&&e.id!==user?.id?<Badge color="gray">Registered</Badge>:<Badge color={e.active?'teal':'gray'}>{e.active?'Active':'Disabled'}</Badge>}</Table.Td>
            <Table.Td><Group gap="xs" justify="flex-end">
              {section==='users'&&e.id===user?.id&&<Button variant="light" color="pink" size="xs" onClick={()=>setOwnPassword(true)}>Change Password</Button>}
              {section==='users'&&admin&&e.role!=='admin'&&e.id!==user?.id&&<Button variant="subtle" color="pink" size="xs" onClick={()=>setReset(e)}>Reset Password</Button>}
              {admin&&e.role!=='admin'&&<Button variant="light" size="xs" onClick={()=>setEmployee(e)}>{section==='stations'?'Assign stations':'Edit'}</Button>}
              {section==='users'&&session.data?.administrator&&e.role!=='admin'&&e.id!==user?.id&&<Button variant="subtle" color="red" size="xs"
                leftSection={<IconTrash size={14}/>} onClick={()=>setRemoving(e)}>Delete</Button>}</Group></Table.Td>
          </Table.Tr>)}</Table.Tbody></Table>{!employees.length&&<Text py="md">No matching employees</Text>}</Table.ScrollContainer>}
        {section==='roles'&&role&&<>
          <Group align="end">
            <Select label="Role" data={roles} allowDeselect={false} value={role.id||null} placeholder="New role" onChange={v=>{if(v){setRoleId(v);setDraft(undefined);}}}/>
            <TextInput label="Role name" value={role.name} disabled={!canEditRoles||role.id==='admin'} onChange={e=>setDraft({...role,name:e.currentTarget.value})}/>
            <Text size="sm" c="dimmed">{role.grants.length} permissions</Text>
            {canEditRoles&&role.id!=='admin'&&<Group gap="xs">
              <Button variant="subtle" size="xs" onClick={()=>setDraft({...role,grants:actions.map(a=>a.id)})}>Tick all</Button>
              <Button variant="subtle" size="xs" color="gray" onClick={()=>setDraft({...role,grants:[]})}>Clear all</Button>
            </Group>}
            <Button ml="auto" loading={busy} disabled={!canEditRoles||!draft||!role.name.trim()||!role.grants.length||role.id==='admin'}
              onClick={saveRole}>Save role</Button>
          </Group>
          {role.id==='admin'&&<Text size="sm" c="dimmed">The Administrator role always has every permission. Pick another role, or create a new one, to choose permissions.</Text>}
          <Checkbox.Group value={role.grants} onChange={grants=>setDraft({...role,grants})}>
            {modules.map(([title,prefix])=><div key={prefix} className="access-row"><b>{title}</b>
              <Group gap="md">{actions.filter(a=>a.title===title).map(a=><Checkbox color="pink" key={a.id} value={a.id} label={a.label}
                disabled={!canEditRoles||role.id==='admin'}/>)}</Group></div>)}
          </Checkbox.Group>
        </>}
        {section==='approvals'&&<>
          <Text size="sm">Require a second employee with PIN authorization and the same action permission at this station.</Text>
          <Checkbox.Group value={selected} onChange={setRules}><SimpleGrid cols={{base:1,md:2}}>
            {actions.filter(a=>gatedActions.includes(a.id)).map(a=><Checkbox disabled={!admin} color="pink" key={a.id} label={a.title+' · '+a.label} value={a.id}/>)}
          </SimpleGrid></Checkbox.Group>
          <Button ml="auto" loading={busy} disabled={!admin||!rules} onClick={()=>save.mutate({kind:'rules',rules:selected})}>Save approval rules</Button>
        </>}
        {section==='audit'&&<Table.ScrollContainer minWidth={720}><Table verticalSpacing="sm">
          <Table.Thead><Table.Tr>{['Date & time','Employee','Station','Action','Target','Outcome'].map(h=><Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{events.map((event,i)=><Table.Tr key={i}>{[new Date(event.time).toLocaleString(),event.actor,event.station,event.action,event.target,event.result].map((v,j)=><Table.Td key={j}>{v}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
        </Table>{!events.length&&<Text py="md">No matching events</Text>}</Table.ScrollContainer>}
      </Stack>
    </Paper>
    <Modal opened={!!removing} onClose={()=>{if(!remove.isPending)setRemoving(undefined);}} title="Delete employee" centered>
      {removing&&<Stack>
        <Text>Delete <b>{removing.name}</b> ({removing.username})? They will no longer be able to use Maestro-Lite.</Text>
        {legacy&&<Text size="sm" c="dimmed">The station server keeps the account record, but all of its roles are removed.</Text>}
        <Group justify="flex-end">
          <Button variant="default" disabled={remove.isPending} onClick={()=>setRemoving(undefined)}>Cancel</Button>
          <Button color="red" loading={remove.isPending} onClick={()=>remove.mutate(removing)}>Delete</Button>
        </Group>
      </Stack>}
    </Modal>
    <Modal opened={ownPassword} onClose={()=>setOwnPassword(false)} title="My account" centered>
      {ownPassword&&<ChangePasswordForm/>}
    </Modal>
    <Modal opened={!!reset} onClose={()=>{if(!busy)dismiss();}} title="Reset Password" centered>
      {reset&&<Stack>
        <Text fw={600}>{reset.name} ({reset.username})</Text>
        {passwordFields}
        {saveError&&<Alert color="red">{saveError}</Alert>}
        <Button color="pink" loading={busy} disabled={!passwordValid} onClick={saveUser}>Reset Password</Button>
      </Stack>}
    </Modal>
    <Modal opened={!!employee} onClose={()=>{if(!busy)dismiss();}} title={section==='stations'?'Station Access':employee?.id?'Edit employee':'Add employee'} centered>
      {employee&&<Stack>
        {section==='stations'?<b>{employee.name}</b>:<>
          <TextInput required label="Full name" value={employee.name} onChange={e=>setEmployee({...employee,name:e.currentTarget.value})}/>
          <TextInput required label="Username" disabled={!!employee.id} value={employee.username} onChange={e=>setEmployee({...employee,username:e.currentTarget.value})}/>
          {!employee.id&&passwordFields}
          <Select label="Role" required value={employee.role} data={roles.filter(r=>r.value!=='admin')} allowDeselect={false}
            onChange={v=>{if(v){setPin('');setEmployee({...employee,role:v});}}}/>
          {!legacy&&<Switch color="pink" label="Active employee" checked={employee.active} onChange={e=>setEmployee({...employee,active:e.currentTarget.checked})}/>}
          {!legacy&&data.roles.find(r=>r.id===employee.role)?.grants.includes('supervisor.approve')&&
            <PasswordInput label="New supervisor PIN" description="6-12 digits. Leave blank to retain an existing PIN." autoComplete="new-password" value={pin} onChange={e=>setPin(e.currentTarget.value)}/>}
        </>}
        <MultiSelect disabled={legacy} label="Authorized stations" required data={stations} value={employee.stations} onChange={ids=>setEmployee({...employee,stations:ids})}/>
        {saveError&&<Alert color="red">{saveError}</Alert>}
        <Button loading={busy} disabled={(!employee.id&&!passwordValid)||!employee.name.trim()||!employee.username.trim()||!employee.stations.length||!!pin&&!/^\d{6,12}$/.test(pin)}
          onClick={()=>section==='stations'?save.mutate({kind:'stations',id:employee.id,stations:employee.stations}):void saveUser()}>Save changes</Button>
      </Stack>}
    </Modal>
  </Stack>;
}
