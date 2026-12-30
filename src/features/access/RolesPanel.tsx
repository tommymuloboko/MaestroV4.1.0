import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Menu} from '@mantine/core'
import {
  IconAdjustmentsHorizontal,IconBuildingStore,IconCalendar,IconCashRegister,IconChartBar,
  IconCheck,IconCircleCheckFilled,IconCopy,IconCrownFilled,IconCube,IconDatabase,IconDots,
  IconEdit,IconFileAnalytics,IconGasStation,IconHistory,IconIdBadge2,IconKey,IconLayoutGrid,
  IconMinus,IconPlus,IconReceipt,IconSearch,IconSettings,IconShield,IconShieldCheck,
  IconStack2,IconTruckDelivery,IconUser,IconUsers,IconWallet,type TablerIcon
} from '@tabler/icons-react'
import {ConditionsEditor} from './AccessControls'
import {actions,allActions,modules,presets,supervisorTemplate,upgradeRole,type Role} from './policy'

// These are drafts only. Never add a preset to the sign-in policy merely to show it in the list.
const templates:Role[]=[
  {id:'',name:'Inventory Officer',granular:true,grants:['dashboard.view','inventory.view','inventory.count','inventory.product','inventory.catalog','inventory.receive']},
  supervisorTemplate
]
const rolesInfo:Record<string,[TablerIcon,string,string]>={
  manager:[IconCrownFilled,'gold','Station operations and control'],
  cashier:[IconCashRegister,'pink','Process sales and payments'],
  attendant:[IconUser,'coral','Fuel dispensing and pump operations'],
  'inventory officer':[IconCube,'blue','Stock, products and deliveries'],
  supervisor:[IconShieldCheck,'coral','Operations oversight and approvals'],
  accountant:[IconWallet,'blue','Finance and reconciliation'],
  admin:[IconShield,'pink','All permissions · Protected role']
}
const custom:[TablerIcon,string,string]=[IconIdBadge2,'pink','Custom role']
function details(r:Role){
  const key=Object.hasOwn(rolesInfo,r.id)?r.id:r.name.trim().toLowerCase()
  return Object.hasOwn(rolesInfo,key)?rolesInfo[key]:custom
}
function RoleIcon({role}:{role:Role}){
  const [Icon,tone]=details(role)
  return <span className={'ar-icon '+tone}><Icon/></span>
}
const groups:Record<string,TablerIcon>={
  dashboard:IconChartBar,tanks:IconDatabase,pos:IconCashRegister,deliveries:IconTruckDelivery,
  inventory:IconCube,attendants:IconUsers,pumps:IconGasStation,forecourt:IconBuildingStore,
  shifts:IconCalendar,accounts:IconReceipt,reports:IconFileAnalytics,security:IconShield,
  settings:IconSettings,self:IconUser,supervisor:IconKey
}
const groupOrder=Object.keys(groups)
const sections=[...modules].sort((a,b)=>groupOrder.indexOf(a[1])-groupOrder.indexOf(b[1]))
const captions:Record<string,string>={
  'tanks.levels':'View tank levels','pos.reprint':'Reprint receipt','deliveries.receive':'Receive deliveries',
  'deliveries.reconcile':'Reconcile deliveries','deliveries.approve':'Approve deliveries',
  'attendants.register':'Register attendants'
}
type EditorProps={
  roles:Role[];role:Role;dirty:boolean;editable:boolean;advanced:boolean;legacy:boolean;busy:boolean
  stations:{value:string;label:string}[];onEdit:(r:Role)=>void;onSelect:(id:string)=>void;onSave:()=>void
}
function Search({value,onChange,placeholder}:{value:string;onChange:(s:string)=>void;placeholder:string}){
  return <label className="ar-search"><IconSearch/><input type="search" aria-label={placeholder} placeholder={placeholder+'...'} value={value}
    onChange={e=>onChange(e.target.value)}/></label>
}
function Mark({checked,partial=false}:{checked:boolean;partial?:boolean}){
  return <span aria-hidden="true" className="ar-mark" data-state={partial?'mixed':checked?'yes':'no'}>
    {partial?<IconMinus/>:checked?<IconCheck/>:null}
  </span>
}
function PermissionCards({role,onEdit,disabled}:{role:Role;onEdit:(r:Role)=>void;disabled:boolean}){
  useUiLanguage();
  const [term,search]=useState('')
  const [expanded,expand]=useState<Record<string,boolean>>({})
  const query=term.toLowerCase().trim()
  const enabled=new Set(role.grants)
  const update=(keys:string[],allow:boolean)=>{
    const next=new Set(enabled)
    for(const key of keys)if(allow)next.add(key);else next.delete(key)
    onEdit({...role,grants:[...next]})
  }
  const visible=sections.map(([heading,prefix])=>{
    const title=prefix==='inventory'?'Products & Inventory':heading
    const Icon=groups[prefix]??IconLayoutGrid
    const matches=actions.filter(a=>a.title===heading&&[title,a.title,a.id,a.label,captions[a.id]].join(' ').toLowerCase().includes(query))
    if(!matches.length)return null
    const count=matches.filter(a=>enabled.has(a.id)).length
    const ids=matches.map(a=>a.id)
    const all=count===matches.length,partial=count>0&&!all
    const limit=query?matches.length:prefix==='pos'?6:4
    const more=matches.length-limit
    return <section className="ar-card" key={prefix} data-module={prefix}>
      <button type="button" className="ar-card-head" disabled={disabled} role="checkbox" aria-checked={partial?'mixed':all}
        aria-label={'Toggle '+title} title={title+' · '+count+' of '+matches.length+' enabled'}
        onClick={()=>update(ids,!all)}>
        <Icon/><strong>{title}</strong><span className="ar-count" data-tone={all?'all':partial?'some':'none'}>{count}/{matches.length}</span>
        <Mark checked={all} partial={partial}/>
      </button>
      <div className="ar-options">
        {matches.slice(0,expanded[prefix]?undefined:limit).map(a=>
          <label key={a.id}><input type="checkbox" checked={enabled.has(a.id)} disabled={disabled}
            onChange={e=>update([a.id],e.target.checked)}/><Mark checked={enabled.has(a.id)}/><span>{captions[a.id]??a.label}</span></label>)}
        {more>0&&<button className="ar-more" aria-expanded={!!expanded[prefix]} onClick={()=>expand({...expanded,[prefix]:!expanded[prefix]})}>
          {expanded[prefix]?uiText('ui.Show_less'):'+ '+more+' more...'}</button>}
      </div>
    </section>
  }).filter(Boolean)
  return <>
    <div className="ar-filter">
      <Search value={term} onChange={search} placeholder={uiText('ui.Search_permission')}/>
      <button disabled={disabled} aria-pressed={enabled.size===allActions.length} onClick={()=>update(allActions,true)}>
        <Mark checked={enabled.size===allActions.length} partial={enabled.size>0&&enabled.size<allActions.length}/>{uiText('ui.Tick_All')}</button>
      <button disabled={disabled} aria-pressed={!enabled.size} onClick={()=>update(allActions,false)}>
        <Mark checked={!enabled.size}/>{uiText('ui.Clear_All')}</button>
    </div>
    <div key={query} className="ar-cards" tabIndex={0} aria-label={uiText('ui.Permission_groups')}>
      {visible.length?visible:<p className="ar-empty">{uiText('ui.No_permissions_match_your_search')}</p>}
    </div>
  </>
}

export function RolesPanel({roles,role,dirty,editable,advanced,legacy,busy,stations,onEdit,onSelect,onSave}:EditorProps){
  useUiLanguage();
  const [term,search]=useState('')
  const [rules,showRules]=useState(false)
  const [rename,showName]=useState(false)
  const locked=!editable||role.id==='admin'||busy
  const preset=presets.find(r=>r.id===role.id)
  const template=templates.find(t=>t.name.toLowerCase()===role.name.trim().toLowerCase())
  const original=roles.find(r=>r.id===role.id)
  const items=[...roles,...(editable?templates.filter(t=>!roles.some(r=>r.name.trim().toLowerCase()===t.name.toLowerCase())):[])]
  const order=['manager','cashier','attendant','inventory officer','supervisor']
  const rank=(r:Role)=>{
    const i=order.indexOf(order.includes(r.id)?r.id:r.name.trim().toLowerCase())
    return i>=0?i:r.id==='admin'?100:10
  }
  const matches=items.sort((a,b)=>rank(a)-rank(b)).filter(r=>r.name.toLowerCase().includes(term.trim().toLowerCase()))
  const canSwitch=()=>!busy&&(!dirty||window.confirm('Discard unsaved changes to this role?'))
  function select(r:Role,mode:'pick'|'edit'|'copy'|'rules'='pick'){
    const same=!!r.id&&r.id===role.id
    if((!same||mode==='copy')&&!canSwitch())return
    if(mode==='copy')onEdit({...r,id:'',name:r.name+' copy',granular:true})
    else if(!r.id)onEdit(r)
    else if(!same)onSelect(r.id)
    showName(mode==='edit'||mode==='copy')
    showRules(mode==='rules')
  }
  function reset(){
    if(preset)onEdit(upgradeRole(preset))
    else if(original)onSelect(original.id)
    else onEdit(template??{...role,grants:[],conditions:{}})
    showName(false)
  }
  const nameInput=editable&&role.id!=='admin'&&(rename||!role.id)
  return <div className="ar-workspace">
    <section className="ar-roles ar-panel">
      <div className="ar-list-head">
        <div><h3>{uiText('ui.Roles')}</h3><p>{uiText('ui.Create_and_manage_system_roles')}</p></div>
        {editable&&<button className="ar-button ar-primary" disabled={busy} onClick={()=>{
          if(canSwitch()){search('');showName(true);showRules(false);onEdit({id:'',name:'',grants:[],granular:true})}
        }}><IconPlus/>{uiText('ui.New_Role')}</button>}
      </div>
      <Search value={term} onChange={search} placeholder={uiText('ui.Search_roles')}/>
      <div className="ar-list" aria-label={uiText('ui.Roles')}>
        {matches.map(r=>{
          const selected=r.id?r.id===role.id:!role.id&&r.name===role.name
          const name=r.id==='attendant'&&r.name==='Pump Attendant'?'Attendant':r.name
          return <div className="ar-row" key={r.id||r.name} data-current={selected}>
            <button disabled={busy} className="ar-pick" aria-pressed={selected} onClick={()=>select(r)}
              title={r.id?r.name:r.name+' template · Save to create this role'}>
              <RoleIcon role={r}/><span><strong>{name}</strong><small>{details(r)[2]}</small></span>
            </button>
            <Menu position="bottom-end" shadow="md" width={190} withinPortal>
              <Menu.Target><button className="ar-menu" aria-label={'Options for '+name} disabled={busy}><IconDots/></button></Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconLayoutGrid size={16}/>} onClick={()=>select(r)}>{uiText('ui.View_permissions')}</Menu.Item>
                {advanced&&r.id!=='admin'&&<Menu.Item leftSection={<IconAdjustmentsHorizontal size={16}/>} onClick={()=>select(r,'rules')}>{uiText('ui.Access_rules')}</Menu.Item>}
                {editable&&r.id!=='admin'&&<Menu.Item leftSection={<IconEdit size={16}/>} onClick={()=>select(r,'edit')}>{uiText('ui.Edit_name')}</Menu.Item>}
                {editable&&<Menu.Item leftSection={<IconCopy size={16}/>} onClick={()=>select(r,'copy')}>{uiText('ui.Duplicate_role')}</Menu.Item>}
              </Menu.Dropdown>
            </Menu>
          </div>
        })}
        {!matches.length&&<p className="ar-empty">{uiText('ui.No_roles_match_your_search')}</p>}
      </div>
      {legacy&&<div className="ar-device">{uiText('ui.Role_changes_apply_on_this_PC_only')}</div>}
    </section>
    <section className="ar-editor ar-panel">
      <div className="ar-heading">
        <RoleIcon role={role}/>
        <div className="ar-name">
          {nameInput?<input aria-label={uiText('ui.Role_name')} placeholder={uiText('ui.Enter_role_name')} autoFocus maxLength={100} value={role.name} onChange={e=>onEdit({...role,name:e.target.value})}/>:
            <h3 title={role.name}>{uiText('ui.Role') + ' '}{role.name}</h3>}
          <p>{!role.id?uiText('ui.New_role_Save_to_create'):details(role)[2]+'.'}</p>
        </div>
        <div className="ar-summary" aria-live="polite">
          <span><IconStack2/>{role.grants.length}{' ' + uiText('ui.Permissions')}</span>
          <span><IconCircleCheckFilled/>{role.grants.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{allActions.length}{' ' + uiText('debtors.settingsTab.enabled')}</span>
        </div>
      </div>
      <div className="ar-tools">
        <button className="ar-button" aria-pressed={!rules} onClick={()=>showRules(false)}><IconLayoutGrid/>{uiText('ui.Permissions')}</button>
        {advanced&&role.id!=='admin'&&<button className="ar-button" aria-pressed={rules} onClick={()=>showRules(true)}><IconAdjustmentsHorizontal/>{uiText('ui.Access_Rules')}<span>{' ' + uiText('ui.When_Where_Limits')}</span></button>}
        {editable&&role.id!=='admin'&&<>
          <button className="ar-button ar-reset" disabled={busy} onClick={reset}><IconHistory/>{preset||!original?uiText('ui.Reset_to_Defaults'):uiText('ui.Reset_Changes')}</button>
          <button className="ar-button ar-primary" disabled={busy||!dirty||!role.name.trim()||!role.grants.length} onClick={()=>{showName(false);onSave()}}>
            <IconCheck/>{busy?uiText('ui.Saving'):uiText('ui.Save_Role')}</button>
        </>}
      </div>
      {rules&&advanced&&role.id!=='admin'?<div className="ar-conditions">
        <ConditionsEditor value={role.conditions} stations={stations} disabled={locked} onChange={conditions=>onEdit({...role,conditions})}/>
      </div>:<PermissionCards key={role.id} role={role} onEdit={onEdit} disabled={locked}/>}
    </section>
  </div>
}
