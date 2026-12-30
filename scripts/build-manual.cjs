// Rebuild the printable guide from the exact topics and Demo captures used by Support.
const fs=require('node:fs')
const path=require('node:path')
const {jsPDF}=require('jspdf')
const {buildSync}=require('esbuild')
const root=path.resolve(__dirname,'..')
const source=path.join(root,'src/features/support')
const {outputFiles}=buildSync({entryPoints:[path.join(source,'topics.ts')],bundle:true,platform:'node',write:false})
const mod={exports:{}}
new Function('module',outputFiles[0].text)(mod)
const topics=mod.exports.topics
const pdf=new jsPDF({unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true})
const W=pdf.internal.pageSize.getWidth(), H=pdf.internal.pageSize.getHeight(), m=34, width=W-2*m
const ink='#10192c', accent='#cb004a', muted='#445471', line='#d7dfeb', white='#ffffff'
const number=n=>String(n).padStart(2,'0')
const image=id=>fs.readFileSync(path.join(source,'screens',id+'.jpg'))
const font=(size,bold)=>pdf.setFont('helvetica',bold?'bold':'normal').setFontSize(size)
function label(value,x,y,size,color=ink,bold=false,align='left'){
 font(size,bold).setTextColor(color).text(value,x,y,{align})
}
function block(value,x,y,w,size,color=ink,bold=false){
 const lines=font(size,bold).splitTextToSize(value,w)
 pdf.setTextColor(color).text(lines,x,y,{lineHeightFactor:1.34})
 return y+lines.length*size*1.34
}
function box(x,y,w,h,color,r=0){
 pdf.setFillColor(color)
 if(r)pdf.roundedRect(x,y,w,h,r,r,'F')
 else pdf.rect(x,y,w,h,'F')
}
function frame(id,y){
 const jpg=image(id)
 const {width:w,height:h}=pdf.getImageProperties(jpg)
 const dh=width*h/w
 if(!w||w<1100||dh>326)throw Error('Check screenshot '+id)
 pdf.addImage(jpg,'JPEG',m,y,width,dh,id)
 pdf.setLineWidth(.7).setDrawColor(line).rect(m,y,width,dh)
 return y+dh
}
function footer(page){
 box(m,H-49,width,0.7,line)
 label('Maestro Station',m,H-29,9,ink,true)
 label('User Manual    /    V4.1.0',m+83,H-29,9,muted)
 if(page>2){
   label('Back to contents',W-m-65,H-29,9,accent,true,'right')
   pdf.link(W-m-155,H-44,95,22,{pageNumber:2})
 }
 label(number(page)+' / '+(topics.length+2),W-m,H-29,9,ink,true,'right')
}
pdf.setProperties({title:'Maestro Station User Manual',subject:'Fuel station and shop operations',author:'Maestro Station'})
box(0,0,W,12,accent)
label('Maestro',m,70,25,ink,true)
label('Station',m+99,70,25,accent,true)
label('FUEL STATION MANAGEMENT',W-m,68,10,muted,true,'right')
box(m,111,57,5,accent)
label('User Manual',m,176,49,ink,true)
label('Station operations, sales and accounts',m,211,20,muted)
label('V4.1.0     /     '+topics.length+' illustrated guides',m,244,12,accent,true)
let bottom=frame('overview',274)
label('Start here',m,bottom+45,18,ink,true)
block('Choose a task on the contents page. Follow the menu path above each screenshot and use the numbered steps below it. Select Back to contents to find another task.',m,bottom+70,width,12,muted)
block('All examples use simulated station records. Your available menus and actions depend on the station, user role and access permissions.',m,bottom+129,width,11,muted)
box(m,bottom+173,158,32,accent,6)
label('Open contents   >',m+79,bottom+194,11,white,true,'center')
pdf.link(m,bottom+173,158,32,{pageNumber:2})
footer(1)
pdf.addPage()
box(0,0,W,7,accent)
label('Contents',m,59,30,ink,true)
label('Choose a topic to jump to the illustrated instructions.',m,83,12,muted)
const split=topics.findIndex(t=>t.id==='shifts')
const col=(width-21)/2
for(const [start,end,x] of [[0,split,m],[split,topics.length,m+col+21]]){
 let y=97, last=''
 for(let i=start;i<end;i++){
  const t=topics[i]
  if(t.group!==last){
   last=t.group
   box(x,y+6,col,22,'#ffedf4',4)
   label(last,x+8,y+21,11,accent,true)
   y+=31
  }
  const size=Math.min(10.5,10*(col-39)/font(10,false).getTextWidth(t.title))
  label(t.title,x+6,y+14,size)
  label(number(i+3),x+col-6,y+14,10,accent,true,'right')
  pdf.link(x,y,col,21,{pageNumber:i+3})
  box(x,y+20,col,.45,line)
  y+=21
 }
 if(y>H-52)throw Error('Contents overflow')
}
footer(2)
topics.forEach((t,i)=>{
 pdf.addPage()
 box(0,0,W,6,accent)
 label(t.group.toUpperCase(),m,36,9.5,accent,true)
 label('GUIDE  '+number(i+1),W-m,36,9.5,muted,true,'right')
 label(t.title,m,70,Math.min(24,24*width/font(24,true).getTextWidth(t.title)),ink,true)
 label(t.menu,m,93,11,accent,true)
 const end=block(t.intro,m,119,width,11.5,muted)
 const photoBottom=frame(t.id,end+7)
 let y=photoBottom+31
 t.steps.forEach((step,n)=>{
  box(m,y-13,21,21,accent,6)
  label(String(n+1),m+10.5,y+1.5,10,white,true,'center')
  y=block(step,m+32,y+1,width-32,11,ink)+12
 })
 const tipHeight=font(10.5,false).splitTextToSize(t.tip,width-26).length*14.1+23
 if(y+tipHeight>H-57) throw Error(t.id+' overflows page by '+(y+tipHeight-H+57))
 box(m,y,width,tipHeight,'#f2f5fb',6)
 box(m,y+6,3,tipHeight-12,accent)
 block(t.tip,m+13,y+19,width-26,10.5,muted)
 footer(i+3)
})
const file=path.join(root,'docs','Maestro-Station-User-Manual.pdf')
fs.writeFileSync(file,new Uint8Array(pdf.output('arraybuffer')))
console.log(file,pdf.getNumberOfPages()+' pages')
