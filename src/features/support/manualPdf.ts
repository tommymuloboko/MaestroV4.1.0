import {jsPDF} from 'jspdf'
import type {Topic} from './topics'

const labels={
  sw:{title:'Mwongozo wa mtumiaji',guide:'Mwongozo',note:'Kumbuka',language:'Kiswahili',file:'Maestro-Mwongozo-wa-Mtumiaji.pdf'},
  pt:{title:'Manual do utilizador',guide:'Guia',note:'Nota',language:'Português',file:'Maestro-Manual-do-Utilizador.pdf'},
}
export function createManual(topics:Topic[],locale:keyof typeof labels='sw'){
  const text=labels[locale]
  const pdf=new jsPDF({unit:'mm',format:'a4',compress:true})
  pdf.setProperties({title:'Maestro Station | '+text.title})
  topics.forEach(({title,menu,intro,steps,tip},i)=>{
    if(i)pdf.addPage()
    const number=String(i+1).padStart(2,'0')
    pdf.setFont('helvetica','bold').setFontSize(12).setTextColor('#c90049')
    pdf.text('Maestro Station',19,21).text(text.guide+' '+number+' / '+topics.length,191,21,{align:'right'})
    pdf.setDrawColor('#c90049').line(19,26,191,26)
    let y=42
    function paragraph(text:string,size:number,bold=false,x=19){
      pdf.setFont('helvetica',bold?'bold':'normal').setFontSize(size)
      const lines=pdf.splitTextToSize(text,191-x)
      pdf.text(lines,x,y,{lineHeightFactor:1.35})
      y+=lines.length*size*0.48+5
    }
    pdf.setTextColor('#12223b')
    paragraph(title,20,true)
    paragraph(menu,11,true)
    paragraph(intro,12)
    steps.forEach((step,index)=>{
      pdf.setTextColor('#c90049').setFont('helvetica','bold').text(String(index+1),19,y)
      pdf.setTextColor('#12223b')
      paragraph(step,12,false,30)
    })
    pdf.setTextColor('#c90049')
    paragraph(text.note,12,true)
    pdf.setTextColor('#12223b')
    paragraph(tip,11)
    pdf.setFontSize(10).text(text.title+'   /   '+text.language,19,282)
  })
  return pdf
}

export function downloadManual(topics:Topic[],locale:keyof typeof labels){
  createManual(topics,locale).save(labels[locale].file)
}
