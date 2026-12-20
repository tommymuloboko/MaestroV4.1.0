const form=document.querySelector('form');
const message=document.getElementById('result');
const existing=document.getElementById('existing');
const button=document.querySelector('button');
window.setup.configured().then(value=>{
  existing.hidden=!value;
  form.elements.old.required=value;
});
form.onsubmit=async event=>{
  event.preventDefault();
  const {old,next,repeat}=form.elements;
  if(next.value!==repeat.value){message.textContent='Passwords do not match.';return;}
  button.disabled=true;
  try {
    const result=await window.setup.save(old.value,next.value);
    if(result.saved){
      form.reset();
      form.hidden=true;
      message.textContent='Password saved. You can close this window.';
    }else message.textContent=result.error;
  }catch{message.textContent='Could not save the password.';}
  finally{button.disabled=false;}
};
