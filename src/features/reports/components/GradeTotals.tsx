import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useId, useState, type ReactNode } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import type { GradeSummary } from '../gradeTotals';
import './gradeTotals.css';

const litres=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:3});
const money=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

export function GradeDisclosure({title,children}:{title:string;children:ReactNode}) {
  useUiLanguage();
  const [expanded,setExpanded]=useState(false);
  const id=useId();
  return <div className="grade-disclosure">
    <button type="button" className="grade-toggle no-print" aria-expanded={expanded}
      aria-controls={id} onClick={()=>setExpanded(open=>!open)}>
      <span>{title}</span>
      <span>{expanded?uiText('ui.Hide'):uiText('ui.Show')} <IconChevronDown size={16} aria-hidden="true"/></span>
    </button>
    <strong className="print-only">{title}</strong>
    <div id={id} className="grade-content">{children}</div>
  </div>;
}

export function GradeTotals({summary}:{summary?:GradeSummary}) {
  useUiLanguage();
  if(!summary)return null;
  const row=({grade,litres:volume,amount}:GradeSummary['total'])=><tr key={grade}>
    <th scope="row">{uiLabel(grade)}</th>
    <td>{volume===null?uiText('ui.Unavailable'):litres.format(volume)}</td>
    <td>{amount===null?uiText('ui.Unavailable'):money.format(amount)}</td>
  </tr>;
  return <div className="grade-totals">
    <GradeDisclosure title={uiLabel(summary.title)}>
    <table aria-label={uiLabel(summary.title)}>
      <thead><tr><th>{uiText('ui.Fuel_grade')}</th><th>{uiLabel('Total litres')} (L)</th><th>{uiLabel('Total amount')} ({stationCurrency.code})</th></tr></thead>
      <tbody>{summary.grades.map(row)}</tbody>
      <tfoot>{row(summary.total)}</tfoot>
    </table>
    </GradeDisclosure>
  </div>;
}
