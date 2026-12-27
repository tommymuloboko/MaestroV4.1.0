// 80 mm roll, 40 columns at 8 pt Courier, 10 pt leading.
export type Slip={station:string;title:string;reference:string;lines:string[];sample:boolean};
export function receipt(station:string,title:string,prefix:string,sample:boolean){
  const lines:string[]=[];
  const reference=prefix+'-'+String(crypto.getRandomValues(new Uint32Array(1))[0]%100000000).padStart(8,'0');
  const clean=(v:string)=>v.replace(/\s+/g,' ').trim();
  function line(v:string){
    let s=clean(v);
    while(s.length>40){
      const i=s.lastIndexOf(' ',40);
      const n=i>15?i:40;
      lines.push(s.slice(0,n));s=s.slice(n).trimStart();
    }
    lines.push(s);
  }
  function pair(key:string,value:string|number){
    const a=clean(key),b=clean(String(value));
    if(a.length+b.length>39){line(a);if(b.length<=40)lines.push(b.padStart(40));else line(b);return}
    lines.push(a+b.padStart(40-a.length));
  }
  function section(name:string){lines.push('-'.repeat(40));line(name.toUpperCase())}
  section('Report details');pair('Reference',reference);
  return {slip:{station:clean(station),title,reference,lines,sample},section,pair,line};
}

// Code 128 set B. Each symbol specifies alternating bar and space widths.
const widths=('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 '+
'112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 '+
'311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 '+
'112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 '+
'313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '+
'314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 '+
'122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 '+
'124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 '+
'114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
export function bars(ref:string){
  const data=Array.from(ref,c=>c.charCodeAt(0)-32);
  const check=data.reduce((a,n,i)=>a+(i+1)*n,104)%103;
  const result:number[][]=[];
  let x=0;
  for(const code of [104,...data,check,106]){
    [...widths[code]].forEach((d,i)=>{if(i%2===0)result.push([x,+d]);x+=+d});
  }
  return {result,width:x};
}
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const subtitle=(s:Slip)=>'FUEL POS | '+s.station.toUpperCase();
const notice=(s:Slip)=>s.sample?'SAMPLE - NOT A FISCAL RECEIPT':'NOT A FISCAL RECEIPT';
export function markup(s:Slip){
  const {result,width}=bars(s.reference);
  return `<article style="box-sizing:border-box;width:80mm;background:white;color:black;padding:8mm 0;text-align:center;font:8pt/11pt Arial;overflow-wrap:anywhere">
    <strong style="font:bold 15pt/18pt Arial">MAESTRO</strong>
    <div>${escape(subtitle(s))}</div><div>${notice(s)}</div>
    <div style="font:bold 15pt/18pt Arial;margin-top:5pt">${escape(s.title)}</div>
    <pre style="display:block;text-align:left;font:8pt/10pt 'Courier New',monospace;width:40ch;margin:0 auto 6pt;background:white;color:black;padding:0;border:none">${escape(s.lines.join('\n'))}</pre>
    <svg style="display:block;margin:auto" width="${width*.32}mm" height="12mm" viewBox="0 0 ${width} 40" preserveAspectRatio="none">${result.map(([x,w])=>'<rect x="'+x+'" width="'+w+'" height="40" fill="black"/>').join('')}</svg>
    <div>${s.reference}</div>Powered by Maestro</article>`;
}
export function thermalHtml(s:Slip){
  return '<meta charset="utf-8"><style>@page{size:80mm '+Math.ceil(64+s.lines.length*10*25.4/72)+'mm;margin:0}body{margin:0;padding:0}</style>'+markup(s);
}
export async function thermalPdf(s:Slip){
  const {jsPDF}=await import('jspdf');
  const pt=25.4/72;
  const height=60+s.lines.length*10*pt;
  const pdf=new jsPDF({format:[80,Math.min(height,4900)],unit:'mm'});
  const center=(text:string,y:number,size=8,bold=false)=>{
    pdf.setFont('helvetica',bold?'bold':'normal').setFontSize(size);
    pdf.text(text,40,y,{align:'center',maxWidth:70});
  };
  center('MAESTRO',11,15,true);
  center(subtitle(s),15);
  const offset=Math.max(0,pdf.splitTextToSize(subtitle(s),70).length-1)*4;
  center(notice(s),19+offset);
  center(s.title,27+offset,15,true);
  let y=31+offset;
  pdf.setFont('courier','normal').setFontSize(8);
  for(const line of s.lines){
    if(y>4860){pdf.addPage();y=10}
    pdf.text(line,40-96*pt,y);y+=10*pt;
  }
  const {result,width}=bars(s.reference);
  pdf.setFillColor(0,0,0);
  for(const [x,w] of result)pdf.rect(40+(x-width/2)*.32,y,w*.32,12,'F');
  center(s.reference,y+16);center('Powered by Maestro',y+20);
  return pdf;
}
