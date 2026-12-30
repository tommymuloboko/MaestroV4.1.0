import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  IconArrowDown, IconArrowLeft, IconArrowRight, IconBook2, IconBookDownload, IconChartBar, IconChevronDown,
  IconClipboardList, IconExternalLink, IconGasStation, IconInfoCircle, IconList, IconMapPin,
  IconMaximize, IconPackage, IconReceipt, IconSearch, IconSettings, IconUsers,
  IconX, IconZoomIn, IconZoomOut,
} from '@tabler/icons-react'
import { useAccess } from '@/features/access/useAccess'
import { paths } from '@/routes/paths'
import manualPdf from '../../../docs/Maestro-Station-User-Manual.pdf?url'
import swManual from '../../locales/sw/manual.json'
import ptManual from '../../locales/pt/manual.json'
import {ptScreens,swScreens} from './localizedImages'
import { topics as englishTopics, type Topic } from './topics'
import { screenshots } from './images'
import './support.css'

const icons: Record<string, typeof IconBook2> = {
  'Getting started':IconBook2, 'Pumps & tanks':IconGasStation, 'Attendants & RFID':IconUsers,
  'Shop & stock':IconPackage, Procurement:IconClipboardList, 'Shifts & accounts':IconReceipt,
  Reports:IconChartBar, Administration:IconSettings,
}
const groups=[...new Set(englishTopics.map(t=>t.group))]
const textOf=(topic: Topic)=>[topic.title,topic.group,topic.menu,topic.intro,...topic.steps,topic.tip].join(' ').toLowerCase()
type Manual=Record<string,Pick<Topic,'title'|'intro'|'menu'|'steps'|'tip'>>
const localize=(manual:Manual)=>englishTopics.map(topic=>({...topic,...manual[topic.id]}))
const manuals={
  sw:{topics:localize(swManual),screens:swScreens,image:'Picha ya '},
  pt:{topics:localize(ptManual),screens:ptScreens,image:'Captura de ecrã de '},
}
const normalizeSearch=(text:string)=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
const linkTo=(topic: Topic)=>paths.support+'?topic='+topic.id
const number=(value: number)=>String(value).padStart(2,'0')

export function SupportScreen() {
  const language=useUiLanguage()
  const locale=language==='sw'||language==='pt'?language:null
  const manual=locale?manuals[locale]:null
  const topics=manual?.topics??englishTopics
  const {allows,session}=useAccess()
  const [params]=useSearchParams()
  const [search,setSearch]=useState('')
  const [mobileList,setMobileList]=useState(false)
  const [expanded,setExpanded]=useState<{forId:string,section:string}>()
  const [zoom,setZoom]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const menu=useRef<HTMLElement>(null)
  const instructions=useRef<HTMLOListElement>(null)
  const terms=normalizeSearch(search.trim()).split(/\s+/)
  const results=topics.filter((topic,i)=>{
    if(!search.trim())return true
    const text=normalizeSearch([textOf(topic),textOf(englishTopics[i]),uiLabel(topic.group)].join(' '))
    return terms.every(term=>text.includes(term))
  })
  const current=results.find(t=>t.id===params.get('topic'))??results[0]
  const screenshot=current && (manual?.screens??screenshots)[current.id]
  const imageLabel=current && (manual?manual.image+current.title:current.title+' screenshot')
  const position=topics.indexOf(current)
  const active=expanded?.forId===current?.id ? expanded?.section : current?.group
  const canOpen=current && allows(current.route) && (current.route!==paths.dataBackup || session.data?.administrator)
  const previous=topics[position-1]
  const next=topics[position+1]
  function select() {
    setMobileList(false)
    setSearch('')
    setExpanded(undefined)
    requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}))
  }
  useEffect(()=>{
    dialog.current?.close()
    const title=heading.current
    if (title && title.getBoundingClientRect().top<58) title.scrollIntoView({block:'start'})
    const list=menu.current
    const row=list?.querySelector('[aria-current="page"]')
    if (list && row && !search) {
      const outer=list.getBoundingClientRect(),inner=row.getBoundingClientRect()
      if (inner.bottom>outer.bottom || inner.top<outer.top) list.scrollTop+=inner.top-outer.top-55
    }
  },[current?.id,search])

  return <div className="um-page">
    <div className="um-banner">
      <span className="um-mark"><IconBook2 size={31}/></span>
      <div><span>{uiText('nav.support')}</span><h1>{uiText('ui.User_Manual')}</h1></div>
      <div className="um-search">
        <IconSearch size={19}/>
        <input type="search" aria-label={uiText('ui.Search_the_user_manual')} placeholder={uiText('ui.Search_steps_screens_or_terms')} value={search}
          onChange={e=>{setSearch(e.target.value);setMobileList(true);setExpanded(undefined)}}/>
      </div>
      <a className="um-download" href={manualPdf} onClick={event=>{
        if(!locale)return
        event.preventDefault()
        void import('./manualPdf').then(({downloadManual})=>downloadManual(topics,locale))
      }} download="Maestro-Station-User-Manual.pdf">
        <IconBookDownload size={20}/>{uiText('ui.Download_PDF')}</a>
    </div>
    <div className="um-grid">
      <aside className="um-index">
        <div className="um-list-title"><IconList size={19}/>{uiText('ui.Contents') + ' '}<span aria-live="polite">{results.length} {results.length===1?uiText('ui.guide'):uiText('ui.guides')}</span></div>
        <button className="um-toggle" onClick={()=>setMobileList(!mobileList)} aria-expanded={mobileList}>
          <IconList size={19}/>{uiText('ui.Contents_2')}{results.length})<IconChevronDown size={18}/>
        </button>
        <nav aria-label={uiText('ui.Manual_chapters')} ref={menu} data-open={mobileList}>
          {groups.map(group=>{
            const matches=results.filter(t=>t.group===group)
            if (!matches.length) return null
            const open=!!search.trim() || active===group
            const Icon=icons[group]
            return <div key={group} className="um-group">
              <button type="button" aria-expanded={open} disabled={!!search.trim()} onClick={()=>setExpanded({forId:current.id,section:open?'':group})}>
                <Icon size={19}/>{uiLabel(group)}<IconChevronDown size={15}/>
              </button>
              {open && matches.map(t=><Link key={t.id} to={linkTo(t)} onClick={select}
                aria-current={current===t?'page':undefined}>
                <span>{number(topics.indexOf(t)+1)}</span>{t.title}
              </Link>)}
            </div>
          })}
          {!current && <p>{uiText('ui.No_matching_guides')}</p>}
        </nav>
        <div className="um-index-foot">Maestro Station <b>V4.1.0</b></div>
      </aside>
      {!current ? <section className="um-empty">
        <IconSearch size={40}/><h2>{uiText('ui.No_matching_guides')}</h2>
        <p>{uiText('ui.Try_a_shorter_search_such_as_RFID_shift_or_invoice')}</p>
        <button onClick={select}>{uiText('ui.Show_all_guides')}</button>
      </section> : <article className="um-article">
        <div className="um-top">
          <span>{uiLabel(current.group)} <b>/</b>{' ' + uiText('ui.Guide') + ' '}{number(position+1)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{topics.length}</span>
          <div>
            <button className="um-jump" onClick={()=>{instructions.current?.focus({preventScroll:true});instructions.current?.scrollIntoView({block:'start'})}}>{uiText('ui.Steps') + ' '}<IconArrowDown size={15}/>
            </button>
            {previous && <Link to={linkTo(previous)} aria-label={uiText('ui.Previous_guide')} onClick={select}><IconArrowLeft size={18}/></Link>}
            {next && <Link to={linkTo(next)} aria-label={uiText('ui.Next_guide')} onClick={select}><IconArrowRight size={18}/></Link>}
          </div>
        </div>
        <h2 ref={heading} tabIndex={-1}>{current.title}</h2>
        <p>{current.intro}</p>
        <div className="um-path">
          <IconMapPin size={17}/><span>{current.menu.split(' / ').join('  ›  ')}</span>
          {canOpen && <Link to={current.route}>{uiText('ui.Open_page') + ' '}<IconExternalLink size={15}/></Link>}
        </div>
        <figure>
          <button type="button" className="um-photo" aria-label={uiText('ui.Enlarge')+' '+imageLabel}
            onClick={()=>{setZoom(false);dialog.current?.showModal()}}>
            <img key={current.id} src={screenshot} alt={imageLabel}/>
            <span><IconMaximize size={17}/>{uiText('ui.Enlarge')}</span>
          </button>
          <figcaption>{uiText('ui.Demo_station_example_Menus_and_actions_depend_on_your_access')}</figcaption>
        </figure>
        <ol ref={instructions} tabIndex={-1} aria-label={uiText('ui.Steps')}>{current.steps.map((step,i)=><li key={step}><span>{i+1}</span>{step}</li>)}</ol>
        <div className="um-note"><IconInfoCircle size={20}/>{current.tip}</div>
        <div className="um-next">
          {previous && <Link to={linkTo(previous)} onClick={select}><IconArrowLeft size={18}/>{previous.title}</Link>}
          {next && <Link to={linkTo(next)} onClick={select}>{next.title}<IconArrowRight size={18}/></Link>}
        </div>
        <dialog ref={dialog} aria-label={imageLabel} onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close()}}>
          <div className="um-image-controls">
            <strong>{current.title}</strong>
            <button type="button" aria-label={zoom?uiText('ui.Fit_screenshot'):uiText('ui.Zoom_in')} onClick={()=>setZoom(!zoom)}>{zoom?<IconZoomOut/>:<IconZoomIn/>}</button>
            <button type="button" aria-label={uiText('ui.Close_screenshot')} onClick={()=>dialog.current?.close()}><IconX/></button>
          </div>
          <div className="um-view" data-zoom={zoom}><img src={screenshot} alt={imageLabel}/></div>
        </dialog>
      </article>}
    </div>
  </div>
}
