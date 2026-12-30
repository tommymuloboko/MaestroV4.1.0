import {uiLabel} from '@/lib/i18n';
import {translatedTotals,type GradeSummary} from './gradeTotals';
import type {Cell} from './fuelData';

export function appendReportTotals(csv:string,...totals:(GradeSummary|undefined)[]){
  return translatedTotals(csv,uiLabel,...totals);
}

export function reportCell(header:string,value:Cell):Cell {
  if(typeof value!=='string')return value;
  switch(header){
    case 'Fuel grade': case 'Grade': case 'Status': case 'Payment status':
    case 'Payment method': case 'Method': case 'Measure': case 'Sync status':
      return uiLabel(value);
    default:return value;
  }
}

// Keep the raw notes in the data layer so language switches work on cached reports.
export function reportNote(note:string):string {
  if(note.includes('\n'))return note.split('\n').map(reportNote).join(' ');
  const translated=uiLabel(note);
  if(translated!==note)return translated;
  const peak=note.match(/^Peak by volume: (.+) · Lowest active hour: (.+) · Hours combined across the selected dates\.$/);
  if(peak)return uiLabel('Peak by volume')+': '+peak[1]+' · '+uiLabel('Lowest active hour')+': '+peak[2]+' '+uiLabel('· Hours combined across the selected dates.');
  const expiry=note.match(/^Includes expired batches and those expiring within (\d+) days\. Batches without expiry dates excluded: (\d+)\.$/);
  if(expiry)return uiLabel('Includes expired batches and those expiring within')+' '+expiry[1]+' '+uiLabel('days. Batches without expiry dates excluded:')+' '+expiry[2]+'.';
  if(note.startsWith('PTS transactions · ')){
    return note.replace(/^PTS transactions/,uiLabel('PTS transactions'))
      .replace('checked.',uiLabel('checked.'))
      .replace('Incomplete coverage. Missing fields include',uiLabel('Incomplete coverage. Missing fields include'));
  }
  // A summary can combine several independent notices, including tank readings.
  return note.split(/ (?=Fuel costs use |Includes shifts starting |PTS transactions · |Previous price uses )/).map(part=>{
    const text=uiLabel(part);
    if(text!==part)return text;
    if(part!==note && part.startsWith('PTS transactions · '))return reportNote(part);
    return part.replace(/has no usable volume readings\.|Estimated receipts/g,match=>uiLabel(match));
  }).join(' ');
}
