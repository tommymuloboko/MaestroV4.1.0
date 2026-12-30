import { uiText, useUiLanguage } from '@/lib/i18n';
import { useRef, useState } from 'react';
import { Alert, Modal, MultiSelect, PasswordInput, Select, Switch, TextInput } from '@mantine/core';
import {
  IconArrowLeft, IconArrowRight, IconCalendarClock, IconCheck, IconChevronDown, IconClipboardCheck,
  IconEye, IconEyeOff, IconHome, IconLock, IconMapPin, IconShield, IconUser, IconUserPlus, IconUsers,
} from '@tabler/icons-react';
import { defaultCurrency } from '@/config/stationDefaults';
import { ConditionsEditor, PermissionMatrix } from './AccessControls';
import { actions, resolveAccess, supervisorTemplate, supportsAttendantCard, upgradeRole, validateConditions, type Conditions, type Employee, type Role } from './policy';
import { EmployeeCardStep, type PracticeCards } from './EmployeeCardStep';
import { cardIssue, numberOf, type CardSetup } from './employeeRfid';
import './addEmployee.css';

type StationOption = {value:string; label:string};
type Props = {
  practice?:PracticeCards;
  roles:Role[];
  stations:StationOption[];
  currentStation?:string;
  company?:string;
  country:string;
  linked:string[];
  canEnroll:boolean;
  resume:boolean;
  legacy:boolean;
  advanced:boolean;
  busy:boolean;
  saveError:string;
  onClose:()=>void;
  onCreate:(account:Employee, password:string, pin:string, card?:CardSetup)=>Promise<void>;
};

const baseSteps = [
  ['Employee Details', 'Basic information'],
  ['Role & Access', 'Role and station assignment'],
  ['Permissions', 'System access and functions'],
  ['Limits & Schedule', 'When, where and restrictions'],
  ['Review & Create', 'Confirm and save'],
];

function PasswordToggle({reveal}:{reveal:boolean}) {
  return reveal ? <IconEyeOff/> : <IconEye/>;
}

export function AddEmployeeDialog({roles,stations,currentStation,company,country,linked,canEnroll,resume,legacy,advanced,busy,saveError,onClose,onCreate,practice}:Props) {
  useUiLanguage();
  const available = roles.filter(r => r.id !== 'admin' && (practice || r.id !== 'attendant'));
  const [card,setCard]=useState<CardSetup>();
  const [account, setAccount] = useState<Employee>(() => {
    const home = stations.find(s => s.value === currentStation) ?? stations[0];
    return {id:'',name:'',username:'',role:available.find(r => r.id === 'cashier')?.id ?? available[0]?.id ?? '',
      active:true,stations:home ? [home.value] : []};
  });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pin, setPin] = useState('');
  const [step, setStep] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const creatingRole=account.role==='new:supervisor';
  const supervisorIndex=available.findIndex(r=>r.name.trim().toLowerCase()==='supervisor');
  const selectable=supervisorIndex<0?[...available,{...supervisorTemplate,id:'new:supervisor'}]:
    available.map((r,i)=>creatingRole&&i===supervisorIndex?{...r,id:'new:supervisor'}:r);
  const definition = selectable.find(r => r.id === account.role);
  const role = definition && upgradeRole(definition);
  const eligible=supportsAttendantCard(role);
  const steps=eligible?[...baseSteps.slice(0,2),['Attendant & RFID','Profile and card enrollment'],...baseSteps.slice(2)]:baseSteps;
  const permissionsStep=eligible?3:2;
  const disabledReason=!account.active?'Activate the employee before enrolling a card.':
    !canEnroll?'Attendant registration and management permissions are required.':
    !currentStation||!company||!account.stations.includes(currentStation)?'Authorize the signed-in station to use its enrollment reader.':'';
  const access = account.access ?? {};
  const grants = role ? resolveAccess(role, {grant:access.grant, revoke:access.revoke}).grants : [];
  const supervisor = !practice && !legacy && grants.includes('supervisor.approve');
  const authorized = stations.filter(s => account.stations.includes(s.value));
  // The station service uses the first authorized station as the home of a new account.
  const home = account.stations[0];
  const stationName = (id:string) => stations.find(s => s.value === id)?.label ?? id;
  const issues = {
    name: !account.name.trim() && 'Enter the employee’s full name.',
    username: !account.username.trim() && 'Enter a username.',
    password: practice?false:password.trim().length < 12 ? 'Use at least 12 characters.' :
      new TextEncoder().encode(password).length > 72 && 'Use at most 72 UTF-8 bytes.',
    confirm: password !== confirm && 'Passwords do not match.',
    role: !role && 'Select an employee role.',
    stations: (!home || authorized.length !== account.stations.length) && 'Choose an authorized station.',
  };
  function selectStep(target:number) {
    setStep(target);
    setError('');
    setSubmitted(false);
    if (target < 2 && step < 2) {
      const section = scroll.current?.querySelectorAll<HTMLElement>('.ae-section')[target];
      section?.querySelector('input')?.focus({preventScroll:true});
      section?.scrollIntoView({block:'nearest'});
    } else {
      scroll.current?.scrollTo(0,0);
      scroll.current?.focus({preventScroll:true});
    }
  }
  function move(target:number) {
    if (busy||resume&&target!==steps.length) return;
    if (target < 2 || target < step) return selectStep(target);
    if (Object.values(issues).some(Boolean)) {
      setAttempted(true);
      selectStep(issues.name || issues.username || issues.password || issues.confirm ? 0 : 1);
      requestAnimationFrame(() => scroll.current?.querySelector<HTMLElement>('input[data-error]')?.focus());
      return;
    }
    if(eligible&&card&&target>2&&(disabledReason||cardIssue(card))){
      selectStep(2);
      setError(disabledReason||cardIssue(card));
      return;
    }
    if (target > permissionsStep && supervisor && pin && !/^\d{6,12}$/.test(pin)) {
      selectStep(permissionsStep);
      setError('The supervisor PIN must contain 6 to 12 digits.');
      return;
    }
    if (target >= permissionsStep+2) {
      try {
        const limits = validateConditions(access.conditions);
        if (limits.branches?.some(id => !account.stations.includes(id))) {
          throw Error('Choose allowed stations from the employee’s authorized stations.');
        }
      } catch (err) {
        selectStep(permissionsStep+1);
        setError((err as Error).message);
        return;
      }
    }
    if (target === steps.length) {
      setSubmitted(true);
      void onCreate({...account,name:account.name.trim(),username:account.username.trim()},password,supervisor ? pin : '',eligible?card:undefined);
    } else selectStep(target);
  }
  const page = Math.max(step,1);
  const next = page + 1;
  return <Modal opened centered xOffset={0} yOffset={0} size="90vw"
    onClose={() => {if (!busy) onClose();}} closeOnClickOutside={false}
    classNames={{content:'ae-dialog',header:'ae-header',title:'ae-title',body:'ae-body',close:'ae-close'}}
    overlayProps={{color:'#121830',backgroundOpacity:.22,blur:8}}
    closeButtonProps={{'aria-label':'Close Add Employee',disabled:busy}}
    title={<><span className="ae-emblem"><IconUserPlus/></span>
      <span><strong>{uiText('ui.Add_Employee')}</strong><small>{practice?uiText('ui.Training_only_Use_fictional_details_No_login_will_be_created'):uiText('ui.Create_a_new_user_assign_a_role_set_station_access_and_permissio')}</small></span></>}>
    <aside className="ae-rail" data-card={eligible} aria-label={uiText('ui.Employee_setup')}>
      <ol>{steps.map(([title,description],index) => <li key={title}>
        <button type="button" disabled={busy||resume} aria-current={step===index ? 'step' : undefined}
          onClick={() => move(index)}>
          <span className="ae-number">{index+1}</span>
          <span><strong>{title}</strong><small>{description}</small></span>
        </button>
      </li>)}</ol>
      <svg aria-hidden="true" className="ae-waves" viewBox="0 0 354 178" preserveAspectRatio="none">
        <path fill="#fbeaf5" d="M0 6Q88 -10 183 48T354 102V178H0Z"/>
        <defs><linearGradient id="employee-wave" x2="1" y2=".4">
          <stop stopColor="#ffd1e9"/><stop offset="1" stopColor="#fce8f6"/>
        </linearGradient></defs>
        <path fill="url(#employee-wave)" d="M0 37C181 137 209 142 354 94V178H0Z"/>
      </svg>
    </aside>
    <div className="ae-main">
      <div ref={scroll} className="ae-scroll" tabIndex={-1} data-autofocus>
        {page===1 && <>
          <section className="ae-section" onFocus={() => setStep(0)}>
            <h3><IconUser/>{uiText('ui.Employee_Details')}</h3>
            <div className="ae-fields">
              <TextInput label={uiText('attendants.fullName')} placeholder={uiText('attendants.fullNamePlaceholder')} required autoComplete="off" leftSection={<IconUser/>}
                value={account.name} onChange={e => setAccount({...account,name:e.currentTarget.value})} error={attempted && issues.name}/>
              <TextInput label={uiText('login.username')} placeholder={uiText('ui.Enter_username')} required autoComplete="off" leftSection={<IconUser/>}
                value={account.username} onChange={e => setAccount({...account,username:e.currentTarget.value})} error={attempted && issues.username}/>
              {!practice&&<><PasswordInput label={uiText('login.password')} placeholder={uiText('ui.Enter_password')} required autoComplete="new-password" maxLength={256}
                leftSection={<IconLock/>} visibilityToggleIcon={PasswordToggle} visibilityToggleButtonProps={{'aria-label':'Show or hide password'}}
                value={password} onChange={e => setPassword(e.currentTarget.value)} error={attempted && issues.password}/>
              <PasswordInput label={uiText('ui.Confirm_Password')} placeholder={uiText('ui.Confirm_password')} required autoComplete="new-password" maxLength={256}
                leftSection={<IconLock/>} visibilityToggleIcon={PasswordToggle} visibilityToggleButtonProps={{'aria-label':'Show or hide password confirmation'}}
                value={confirm} onChange={e => setConfirm(e.currentTarget.value)} error={attempted && issues.confirm}/></>}
            </div>
          </section>
          <section className="ae-section ae-assignment" onFocus={() => setStep(1)}>
            <h3><IconShield/>{uiText('ui.Role_Station_Access')}</h3>
            <div className="ae-fields">
              <Select label={uiText('common.role')} required placeholder={uiText('ui.Select_role')} allowDeselect={false}
                leftSection={<IconUsers/>} rightSection={<IconChevronDown/>}
                data={selectable.map(r => ({value:r.id,label:r.id==='new:supervisor'&&supervisorIndex<0?'Supervisor (new role)':r.name}))} value={account.role || null} error={attempted && issues.role}
                onChange={id => {if (id && id!==account.role) {setCard(undefined);setPin(''); setAccount({...account,role:id,access:{}});}}}/>
              <div className="ae-status" title={legacy ? uiText('ui.This_station_only_registers_active_employees') : undefined}>
                <span>{uiText('settings.attendantsPanel.colStatus')}</span>
                <Switch disabled={legacy} color="green" withThumbIndicator={false} checked={account.active} label={account.active?uiText('settings.attendantsPanel.tagActive'):uiText('common.inactive')}
                  onChange={e => {if(!e.currentTarget.checked)setCard(undefined);setAccount({...account,active:e.currentTarget.checked})}}/>
              </div>
              <MultiSelect label={uiText('ui.Authorized_Stations')} required disabled={legacy} hidePickedOptions
                data={stations} value={account.stations} placeholder={home ? undefined : uiText('ui.Choose_stations')}
                leftSection={<IconMapPin/>} rightSection={<IconChevronDown/>}
                onChange={ids => {if(card&&!ids.includes(card.station))setCard(undefined);setAccount({...account,stations:ids})}} error={attempted && issues.stations}/>
              <Select label={uiText('ui.Home_Station_Default')} placeholder={uiText('ui.Choose_home_station')} allowDeselect={false}
                disabled={!home || legacy} leftSection={<IconHome/>} rightSection={<IconChevronDown/>}
                data={authorized} value={home ?? null}
                onChange={id => {if (id) setAccount({...account,stations:[id,...account.stations.filter(s => s!==id)]});}}/>
            </div>
          </section>
        </>}
        {page===2 && eligible && <EmployeeCardStep name={account.name.trim()} station={currentStation??''} company={company??''}
          country={country} stationName={stationName(currentStation??'')} disabledReason={disabledReason}
          linked={linked} plan={card} practice={practice} change={value=>{setCard(value);setError('')}}/>}
        {page===permissionsStep && role && <section className="ae-section">
          <h3><IconShield/>{uiText('ui.Permissions')}</h3>
          <p>{role.name} · {legacy ? uiText('ui.Individual_permissions_apply_on_this_PC_only') :
            advanced ? uiText('ui.Changes_here_apply_only_to_this_employee') : uiText('ui.This_station_uses_the_permissions_assigned_to_the_role')}</p>
          {supervisor && <PasswordInput label={uiText('ui.Supervisor_PIN_optional')} autoComplete="new-password" maxLength={12}
            description={uiText('ui.Use_6_to_12_digits_for_supervisor_approvals')} value={pin} onChange={e => setPin(e.currentTarget.value)}/>}
          <PermissionMatrix base={role.grants} value={grants} disabled={!advanced} onChange={nextGrants => {
            if (!nextGrants.includes('supervisor.approve')) setPin('');
            setAccount({...account,access:{...access,
              grant:nextGrants.filter(id => !role.grants.includes(id)), revoke:role.grants.filter(id => !nextGrants.includes(id))}});
          }}/>
        </section>}
        {page===permissionsStep+1 && role && <section className="ae-section">
          <h3><IconCalendarClock/>{uiText('ui.Limits_Schedule')}</h3>
          {legacy && <p>{uiText('ui.Individual_limits_apply_on_this_PC_only')}</p>}
          {!advanced && <p>{uiText('ui.This_station_uses_the_limits_assigned_to_the_role')}</p>}
          <ConditionsEditor base={role.conditions??{}} stations={authorized} disabled={!advanced} till={practice?'DEMO-01':undefined}
            value={access.conditions} onChange={conditions => setAccount({...account,access:{...access,conditions}})}/>
        </section>}
        {page===permissionsStep+2 && role && <section className="ae-section">
          <h3><IconClipboardCheck/>{uiText('ui.Review_Create')}</h3>
          <dl className="ae-review">
            <div><dt>{uiText('attendants.fullName')}</dt><dd>{account.name.trim()}</dd></div>
            <div><dt>{uiText('login.username')}</dt><dd>{account.username.trim()}</dd></div>
            <div><dt>{uiText('common.role')}</dt><dd>{role.name}</dd></div>
            <div><dt>{uiText('settings.attendantsPanel.colStatus')}</dt><dd>{account.active?uiText('settings.attendantsPanel.tagActive'):uiText('common.inactive')}</dd></div>
            <div><dt>{uiText('ui.Authorized_Stations')}</dt><dd>{account.stations.map(stationName).join(', ')}</dd></div>
            <div><dt>{uiText('ui.Home_Station')}</dt><dd>{stationName(home)}</dd></div>
            {eligible&&card&&<>
              <div><dt>{uiText('ui.Attendant') + ' '}{stationName(card.station)}</dt><dd>{card.attendantName||account.name.trim()} · {card.attendantId?uiText('ui.Existing'):uiText('settings.fuelPrice.newBadge')}</dd></div>
              <div><dt>{uiText('ui.RFID_card') + ' '}{card.source==='scan'?uiText('ui.Tag_enrollment'):card.source==='manual'?uiText('ui.Manual_registration'):uiText('rfidTags.registered')}</dt><dd>{numberOf(card.number)}</dd></div>
            </>}
          </dl>
          {creatingRole&&supervisorIndex<0&&<p>{uiText('ui.Saving_creates_the_Supervisor_role_using_the_station_s_Superviso')}</p>}
          <details className="access-detail">
            <summary>{uiText('ui.Permissions_2') + ' '}{grants.length}{' ' + uiText('ui.allowed')}</summary>
            <ul>{actions.filter(a => grants.includes(a.id)).map(a => <li key={a.id}>{a.title} · {a.label}</li>)}</ul>
          </details>
          <Schedule limits={resolveAccess(role,access).conditions} stationName={stationName}/>
          {legacy && <p>{uiText('ui.The_station_registers_this_account_Individual_restrictions_apply')}</p>}
        </section>}
        {page>1 && !role && <Alert color="red">{uiText('ui.This_role_is_no_longer_available_Choose_another_role')}</Alert>}
      </div>
      {(error || (submitted && saveError)) && <Alert role="alert" color="red">{error || saveError}</Alert>}
      <footer className="ae-footer">
        {page>1 && !resume&&<button type="button" className="ae-back" disabled={busy} onClick={() => move(page-1)}><IconArrowLeft/>{uiText('common.back')}</button>}
        <button type="button" disabled={busy} onClick={onClose}>{resume?uiText('common.close'):uiText('common.cancel')}</button>
        <button type="button" className="ae-next" disabled={busy} onClick={() => move(next)}>
          {next===steps.length ? <>{busy?uiText('ui.Saving'):resume?uiText('ui.Retry_card_setup'):uiText('ui.Create_Employee')}<IconCheck/></> : <>{uiText('ui.Next') + ' '}{steps[next][0]}<IconArrowRight/></>}
        </button>
      </footer>
    </div>
  </Modal>;
}

function Schedule({limits,stationName}:{limits:Conditions; stationName:(id:string)=>string}) {
  useUiLanguage();
  const {days,hours,branches,terminals,maxDiscountPct,maxPriceDropPct,maxRefund,onExceed} = limits;
  return <div className="ae-schedule">
    <strong>{uiText('ui.Limits_Schedule')}</strong>
    <p>{days?.map(day => ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day]).join(', ') ?? uiText('ui.Every_day')}
      {' · '}{hours ? hours.from+' – '+hours.to : uiText('ui.All_hours')}</p>
    <p>{branches?.map(stationName).join(', ') ?? uiText('ui.All_authorized_stations')} · {terminals?.join(', ') ?? uiText('ui.All_tills')}</p>
    {maxDiscountPct!==undefined && <p>{uiText('ui.Shop_discount_up_to') + ' '}{maxDiscountPct}%</p>}
    {maxPriceDropPct!==undefined && <p>{uiText('ui.Price_reduction_up_to') + ' '}{maxPriceDropPct}%</p>}
    {maxRefund!==undefined && <p>{uiText('ui.Refunds_up_to') + ' '}{defaultCurrency.symbol} {maxRefund.toFixed(2)}</p>}
    {[maxDiscountPct,maxPriceDropPct,maxRefund].some(x => x!==undefined) && <p>{uiText('ui.Over_a_limit_2') + ' '}{onExceed==='DENY'?uiText('ui.Refuse'):uiText('ui.Request_supervisor_approval')}</p>}
  </div>;
}
