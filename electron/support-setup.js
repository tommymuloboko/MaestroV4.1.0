const form=document.querySelector('form');
const message=document.getElementById('result');
const existing=document.getElementById('existing');
const recovery=document.getElementById('recovery');
const toggle=document.getElementById('toggle');
const submit=document.getElementById('save');
const {old,username,password,next,repeat}=form.elements;
let resetting=false;
function mode(reset,configured=true){
  resetting=reset;
  form.reset();
  existing.hidden=reset||!configured;
  old.required=!existing.hidden;
  recovery.hidden=!reset;
  username.required=password.required=reset;
  toggle.textContent=reset?'Use current support password':'Reset with administrator password';
  submit.textContent=reset?'Verify administrator and reset':'Save support password';
  message.textContent='';
  (reset?username:configured?old:next).focus();
}
toggle.onclick=()=>mode(!resetting);
Promise.all([window.setup.configured(),window.setup.canRecover()]).then(([configured,canRecover])=>{
  if(canRecover?.address){
    document.getElementById('destination').textContent='Verify your administrator account at '+canRecover.address+'. Only this PC?s support password will change.';
  }
  mode(!!canRecover?.login,configured);
  toggle.hidden=!configured||!canRecover||canRecover?.login;
  submit.disabled=false;
}).catch(()=>{message.textContent='Close this window and reopen password settings.';});
form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  if(next.value!==repeat.value){message.textContent='Passwords do not match.';return;}
  submit.disabled=toggle.disabled=true;
  message.textContent=resetting?'Verifying administrator…':'Saving…';
  try{
    const result=resetting?await window.setup.recover(username.value,password.value,next.value):await window.setup.save(old.value,next.value);
    if(result.saved){
      form.reset();
      form.hidden=true;
      message.textContent=resetting?'Support password reset. Your sign-in password and station address are unchanged.':'Support password saved.';
      message.style.color='#08714a';
      document.getElementById('done').hidden=false;
    }else message.textContent=result.error;
  }catch{message.textContent='Could not save the password.';}
  finally{password.value=old.value='';submit.disabled=toggle.disabled=false;}
};
document.getElementById('done').onclick=()=>window.close();
