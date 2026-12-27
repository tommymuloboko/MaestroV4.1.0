export type ReportSection={name:string;headers:string[];rows:(string|number|null)[][]};
const navy='#14284C',teal='#00776F',rose='#CC0053',pale='#F0F5FA';
const total=(row:ReportSection['rows'][number])=>/^(grand total|total|total cash|total amount|subtotal)$/i.test(String(row[0]).trim());
const share='Share of litres';
function withMix(part:ReportSection):ReportSection{
  const {headers,rows}=part;
  const index=headers.findIndex(h=>/litres/i.test(h));
  if(index<0||! /^(fuel )?grade$/i.test(headers[0])||headers.includes(share))return part;
  const totals=rows.filter(total);
  const litres=totals.length===1?value(totals[0][index],headers[index]):null;
  if(typeof litres!=='number'||litres<=0)return part;
  return {...part,headers:[...headers,share],rows:rows.map(row=>{
    const volume=value(row[index],headers[index]);
    return [...row,typeof volume==='number'?volume/litres:null];
  })};
}
function tone(value:unknown){
  switch(String(value).trim().toLowerCase()){
    case 'gold':return '#975700';
    case 'silver':return '#526582';
    case 'bronze':return '#A04318';
    case 'paid':case 'open':case 'reconciled':case 'completed':return teal;
    case 'pending':case 'unpaid':case 'void':case 'failed':return rose;
  }
}
const numeric=(h:string)=>/\b(amount|balance|sales|volume|litres|liters|revenue|zmw|price|discounts|variance|cash|transactions|quantity|qty|count|cost)\b/i.test(h);
function value(v:string|number|null,h:string){
  if(typeof v==='string'&&numeric(h)&&/^-?(?:0|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)(?:\.\d+)?$/.test(v)&&v.replace(/\D/g,'').length<=15)
    return Number(v.replaceAll(',',''));
  return v;
}
function decimals(h:string){
  return /litres|volume|\(L\)/i.test(h)?3:/\b(count|transactions|qty|rank)\b|^#$/i.test(h)?0:2;
}
function display(v:string|number|null,h:string){
  const n=value(v,h);
  if(typeof n!=='number')return n??'';
  if(h===share)return (n*100).toFixed(1)+'%';
  const digits=numeric(h)?decimals(h):0;
  return n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:Math.max(digits,4)});
}
const escape=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function reportHtml(title:string,subtitle:string,parts:ReportSection[]){
  parts=parts.map(withMix);
  const wide=parts.some(p=>p.headers.length>6);
  return '<!doctype html><html><head><meta charset="utf-8"><title>'+escape(title)+'</title><style>'+`
    @page{size:A4 ${wide?'landscape':'portrait'};margin:12mm}
    body{margin:0;padding:0;font:10pt Arial,sans-serif;color:${navy};print-color-adjust:exact;-webkit-print-color-adjust:exact}
    header{border-top:4px solid ${rose};padding:14px 0 12px;border-bottom:1px solid #cfdbea}
    header b{color:${rose};font-size:9pt;letter-spacing:2px}h1{margin:6px 0;font-size:22pt}
    header div{color:#435573}h2{font-size:12pt;color:${teal};margin:18px 0 7px;break-after:avoid}
    table{border-collapse:collapse;width:100%;font-size:9pt;font-variant-numeric:tabular-nums}
    .wide{font-size:7.5pt;table-layout:fixed}tr{break-inside:avoid}thead{display:table-header-group}
    td,th{padding:7px 5px;text-align:left;overflow-wrap:anywhere;border:0;border-bottom:1px solid #dae3ee}
    th{background:${navy};color:white;font-weight:bold}tr:nth-child(even) td{background:${pale}}
    .num{text-align:right}tr.sum td{background:#DCF5F0;color:#005B56;font-weight:bold;border-top:2px solid ${teal}}
    footer{margin-top:16px;padding-top:8px;border-top:1px solid #ccd7e7;color:#536481;font-size:8pt}
  `+'</style></head><body><header><b>MAESTRO &nbsp; / &nbsp; STATION</b><h1>'+escape(title)+'</h1><div>'+escape(subtitle)+'</div></header>'+
  parts.map(({name,headers,rows})=>'<h2>'+escape(name)+'</h2><table class="'+(headers.length>9?'wide':'')+'"><thead><tr>'+
    headers.map(h=>'<th class="'+(numeric(h)?'num':'')+'">'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr class="'+(total(row)?'sum':'')+'">'+row.map((v,i)=>{
      if(headers[i]===share&&typeof v==='number'&&!total(row)){
        const width=Math.min(100,Math.max(0,100*v));
        return '<td class="num"><span style="display:inline-block;width:48%;margin-right:8px;background:#dee8ef;text-align:left"><i style="display:block;height:6px;background:'+teal+';width:'+width+'%"></i></span>'+display(v,share)+'</td>';
      }
      const color=tone(v);
      return '<td class="'+(numeric(headers[i])||typeof v==='number'?'num':'')+'"'+(color?' style="color:'+color+';font-weight:bold"':'')+'>'+escape(display(v,headers[i]))+'</td>';
    }).join('')+'</tr>').join('')+'</tbody></table>').join('')+
    '<footer>Maestro Station &nbsp; / &nbsp; '+escape(title)+'</footer></body></html>';
}

export async function reportFile(kind:'xlsx'|'pdf',title:string,subtitle:string,parts:ReportSection[]){
  parts=parts.map(withMix);
  if(kind==='xlsx'){
    const {default:Excel}=await import('exceljs');
    const book=new Excel.Workbook();
    book.creator='Maestro Station';
    const rgb=(color:string)=>({argb:'FF'+color.slice(1)});
    const fill=(color:string)=>({type:'pattern' as const,pattern:'solid' as const,fgColor:rgb(color)});
    for(const [index,{name,headers,rows}] of parts.entries()){
      const base=name.replace(/[\\/?:*\[\]']/g,' ').trim().slice(0,27)||'Report';
      let tab=base;
      for(let n=2;book.worksheets.some(w=>w.name.toLowerCase()===tab.toLowerCase());n++)tab=base.slice(0,26)+' '+n;
      const sheet=book.addWorksheet(tab,{
        properties:{tabColor:rgb(index%2?teal:rose)},views:[{state:'frozen',ySplit:4,showGridLines:false}],
        pageSetup:{paperSize:9,orientation:headers.length>6?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:4'},
        headerFooter:{oddFooter:'&LMaestro Station&R&P / &N'}
      });
      headers.forEach((h,i)=>{
        sheet.getColumn(i+1).width=Math.min(52,rows.reduce((w,r)=>Math.max(w,String(r[i]??'').length+4),Math.max(headers.length<4?30:15,h.length+6)));
      });
      for(const [i,line] of ['MAESTRO   /   STATION     +     '+name,title,subtitle].entries()){
        const row=sheet.addRow([line]);
        if(headers.length>1)sheet.mergeCells(row.number,1,row.number,headers.length);
        row.height=[24,34,36][i];
        const c=row.getCell(1);
        c.font={name:'Calibri',size:i===1?17:10,bold:i<2,color:rgb(i===2?navy:'#FFFFFF')};
        c.fill=fill([rose,navy,pale][i]);c.alignment={vertical:'middle',indent:1,wrapText:true};
      }
      const head=sheet.addRow(headers);
      head.height=32;
      head.eachCell(c=>{c.font={bold:true,color:rgb('#FFFFFF')};c.fill=fill(teal);c.alignment={vertical:'middle',indent:1,wrapText:true}});
      for(const [i,raw] of rows.entries()){
        const row=sheet.addRow(raw.map((v,k)=>value(v,headers[k])));
        const sum=total(raw);
        let lines=1;
        row.eachCell({includeEmpty:true},(c,k)=>{
          const h=headers[k-1],color=tone(c.value);
          lines=Math.max(lines,Math.ceil(String(c.value??'').length/Math.max(8,(sheet.getColumn(k).width??16)-4)));
          c.fill=fill(sum?'#DCF5F0':i%2?pale:'#FFFFFF');
          c.font={name:'Calibri',size:11,bold:sum||!!color,color:rgb(color??(sum?teal:navy))};
          c.alignment={vertical:'middle',wrapText:true,indent:1,horizontal:typeof c.value==='number'?'right':'left'};
          if(h===share)c.numFmt='0.0%';
          else if(typeof c.value==='number'&&numeric(h))c.numFmt=['#,##0','#,##0.0','#,##0.00##','#,##0.000#'][decimals(h)];
        });
        row.height=Math.min(405,Math.max(23,lines*16));
      }
      if(headers.includes(share)&&rows.length>1){
        const col=sheet.getColumn(headers.indexOf(share)+1).letter;
        const rule={type:'dataBar' as const,priority:1,color:rgb('#6AD5BF'),
          cfvo:[{type:'num' as const,value:0},{type:'num' as const,value:1}]};
        sheet.addConditionalFormatting({ref:col+'5:'+col+(rows.length+3),rules:[rule]});
      }
      sheet.autoFilter={from:{row:4,column:1},to:{row:4+rows.length-Number(!!rows.length&&total(rows[rows.length-1])),column:headers.length}};
    }
    return new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
  const pdf=new jsPDF({orientation:parts.some(s=>s.headers.length>6)?'landscape':'portrait',compress:true});
  pdf.setProperties({title,author:'Maestro Station'});
  const {width,height}=pdf.internal.pageSize;
  const left=13,right=width-left;
  const lines=pdf.setFont('helvetica','bold').setFontSize(18).splitTextToSize(title,width-26) as string[];
  const meta=pdf.setFont('helvetica','normal').setFontSize(9).splitTextToSize(subtitle,width-26) as string[];
  const top=23+lines.length*7+meta.length*4;
  let y=top;
  for(const part of parts){
    if(y>height-43){pdf.addPage();y=top}
    const wide=part.headers.length>9;
    autoTable(pdf,{startY:y+7,margin:{left,right:left,top:top+7,bottom:17},
      head:[part.headers],body:part.rows.map(row=>row.map((v,i)=>display(v,part.headers[i]))),
      horizontalPageBreak:true,horizontalPageBreakRepeat:0,rowPageBreak:'avoid',
      styles:{textColor:navy,fontSize:wide?7.5:9,cellPadding:wide?1.6:2.3,minCellWidth:12},
      headStyles:{fillColor:navy,textColor:'#ffffff'},alternateRowStyles:{fillColor:pale},
      willDrawPage:({pageNumber})=>{
        pdf.setTextColor(teal).setFont('helvetica','bold').setFontSize(11)
          .text(part.name+(pageNumber>1?'  /  continued':''),left,(pageNumber===1?y:top)+4);
      },
      didDrawCell:({cell,column,row,section})=>{
        if(section!=='body'||part.headers[column.index]!==share||total(part.rows[row.index]))return;
        const fraction=part.rows[row.index][column.index];
        if(typeof fraction!=='number'||cell.width<23)return;
        const width=cell.width-18;
        pdf.setFillColor('#DBE6EF').rect(cell.x+2,cell.y+cell.height/2-0.8,width,1.6,'F');
        pdf.setFillColor(teal).rect(cell.x+2,cell.y+cell.height/2-0.8,width*Math.min(1,Math.max(0,fraction)),1.6,'F');
      },
      didParseCell:({row,column,cell,section})=>{
        const raw=part.rows[row.index];
        if(numeric(part.headers[column.index])||(section==='body'&&typeof raw[column.index]==='number'))cell.styles.halign='right';
        if(section!=='body')return;
        const color=tone(raw[column.index]);
        if(total(raw))Object.assign(cell.styles,{fillColor:'#DCF5F0',textColor:teal,fontStyle:'bold'});
        else if(color)Object.assign(cell.styles,{textColor:color,fontStyle:'bold'});
      }});
    y=(pdf as typeof pdf & {lastAutoTable:{finalY:number}}).lastAutoTable.finalY+6;
  }
  const pages=pdf.getNumberOfPages();
  for(let i=1;i<=pages;i++){
    pdf.setPage(i).setFillColor(rose).rect(left,9,15,1.5,'F');
    pdf.setFont('helvetica','bold').setFontSize(9).setTextColor(rose).text('MAESTRO   /   STATION',left+18,11);
    pdf.setTextColor(navy).setFontSize(18).text(lines,left,21);
    pdf.setFont('helvetica','normal').setTextColor('#465978').setFontSize(9).text(meta,left,21+7*lines.length);
    pdf.setDrawColor('#C4D0E2').line(left,height-13,right,height-13);
    pdf.setFontSize(8).text('Maestro Station',left,height-8).text('Page '+i+' / '+pages,right,height-8,{align:'right'});
  }
  return pdf.output('blob');
}
