import { uiLabel } from '@/lib/i18n'
import type { Notice } from './alerts'

// Notice IDs, titles used for deduplication, and text from devices are never rewritten in storage.
export function noticeText(n:Notice){
  const {message,title}=n
  if(title==='Pump offline'||title==='Pump exception'){
    return message.replace(/Check equipment status\.$/,uiLabel)
  }
  if(title==='ATG offline'||title==='ATG sensor fault'){
    return message.replace(/Check the tank gauge connection\.$/,uiLabel)
  }
  if(n.id.startsWith('exception')||n.id.startsWith('reader')) return message
  if(n.reminder){
    const clock=message.match(/\d\d:\d\d/)?.[0]
    if(clock)return uiLabel(message.replace(clock,'{{time}}')).replace('{{time}}',clock)
  }
  return uiLabel(message)
}
