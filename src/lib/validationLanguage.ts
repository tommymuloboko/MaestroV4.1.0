import { uiLabel } from './i18n'

// Let the browser keep its own constraints and focus behavior. Do not persist a
// custom error (it would keep programmatically corrected fields invalid).
export function validationMessage(validity:ValidityState,type:string) {
  if(validity.valueMissing) return uiLabel('This field is required.')
  if(validity.typeMismatch&&type==='email') return uiLabel('Enter a valid email address.')
  if(validity.rangeOverflow||validity.rangeUnderflow) return uiLabel('Value is out of range.')
  return uiLabel('Enter a valid value.')
}
document.addEventListener('invalid',event=>{
  const field=event.target
  if(!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement))return
  if(field.validity.customError) return
  const message=validationMessage(field.validity,field.type)
  field.setCustomValidity(message)
  setTimeout(()=>{if(field.validationMessage===message)field.setCustomValidity('')},0)
},true)
