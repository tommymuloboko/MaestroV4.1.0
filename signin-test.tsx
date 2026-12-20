
import {createRoot} from 'react-dom/client'
import {MemoryRouter} from 'react-router-dom'
import {MantineProvider} from '@mantine/core'
import '@mantine/core/styles.css'
import LoginForm from './src/features/auth/components/LoginForm'
import {getServerIp,clearServerIp,setServerIp} from './src/lib/storage/serverConfig'
const prev=getServerIp()
const root=createRoot(document.querySelector('main'))
root.render(<MemoryRouter><MantineProvider><LoginForm onSubmit={async()=>false} loading={false}/></MantineProvider></MemoryRouter>)
const wait=()=>new Promise(r=>setTimeout(r,250))
const btn=(name)=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(name))
const field=(el,val)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,val);el.dispatchEvent(new Event('input',{bubbles:true}))}
async function run(){
 await wait()
 document.querySelector('[aria-label="Show password"]').click()
 await wait()
 if(document.querySelector('#station-password').type!=='text') throw Error('visibility')
 document.querySelector('.login-station').click()
 await wait()
 const server=document.querySelector('.mantine-TextInput-input')
 field(server,'station-test.invalid')
 await wait()
 const old=window.fetch
 window.fetch=async url=>({ok:url.endsWith('/health')})
 btn('Test connection').click()
 await wait()
 if(!document.body.textContent.includes('Server connected')) throw Error('test')
 btn('Save station').click()
 await wait()
 if(getServerIp()!=='station-test.invalid') throw Error('save')
 window.fetch=old
 document.body.innerHTML='PASS'
}
run().catch(e=>document.body.innerHTML='FAIL '+e.stack).finally(()=>prev?setServerIp(prev):clearServerIp())
