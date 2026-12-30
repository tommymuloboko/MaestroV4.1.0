import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type {Section} from './reconciliationExport';

export async function xReadPdf(station:string,id:string,status:string,sections:Section[],daily=false){
  const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
  const doc=new jsPDF();
  function heading(){
    doc.setFont('helvetica','bold').setFontSize(18).text('X-READ',14,17);
    doc.setFontSize(12).text(station,196,17,{align:'right',maxWidth:145});
    doc.setFont('helvetica','normal').setFontSize(9).text((daily?'BUSINESS DAY   ':'SHIFT   ')+id,14,24);
    doc.text(status,196,24,{align:'right'});
    doc.setLineWidth(.55).line(14,27,196,27);
  }
  heading();
  let y=35;
  for(const part of sections){
    if(y+Math.min(235,10+part.rows.length*5.1)>279){doc.addPage();heading();y=35}
    doc.setFont('helvetica','bold').setFontSize(10).text(part.name.toUpperCase(),14,y);
    autoTable(doc,{theme:'plain',head:[part.head],body:part.rows,startY:y+2,
      margin:{top:32,bottom:18,left:14,right:14},rowPageBreak:'avoid',
      styles:{fontSize:8.5,textColor:0,cellPadding:.8,halign:'right',lineColor:0},
      columnStyles:{0:{halign:'left'}},
      headStyles:{lineWidth:{bottom:.23}},
      willDrawPage:({pageNumber})=>{if(pageNumber>1)heading()},
      didParseCell:({row,cell})=>{
        if((row.raw as string[])[0]==='Total'){
          cell.styles.fontStyle='bold';
          cell.styles.lineWidth={top:.2};
        }
      }});
    y=(doc as typeof doc & {lastAutoTable:{finalY:number}}).lastAutoTable.finalY+7;
  }
  const pages=doc.getNumberOfPages();
  for(let i=1;i<=pages;i++){
    doc.setPage(i).setLineWidth(.2).line(14,282,196,282);
    doc.setFont('helvetica','normal').setFontSize(8).text('X-READ    /    '+id+`    /    ${stationCurrency.code}`,14,287);
    doc.text(i+' / '+pages,196,287,{align:'right'});
  }
  return doc;
}
