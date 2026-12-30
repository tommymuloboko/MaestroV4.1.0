import {useEffect,useState} from 'react'
import {fuelPalette} from '../api/pumpDisplay'
import './refueling.css'
const number=(n:number)=>String(n).padStart(2,'0')
function fuelColour(product:string){
 return fuelPalette(product)?.colour??'#738095'
}
function ForecourtCar({n,product}:{n:number;product:string}){
 const body='car-paint-'+n,glass='car-glass-'+n
 return <g className="pos-car">
  <defs>
   <linearGradient id={body} x2="0" y2="1">
    <stop stopColor="#fff"/><stop offset=".39" stopColor="#d1dae6"/><stop offset=".44" stopColor="#fff"/>
    <stop offset=".79" stopColor="#9eafc4"/><stop offset="1" stopColor="#536580"/>
   </linearGradient>
   <linearGradient id={glass} x2=".25" y2="1"><stop stopColor="#7395ae"/><stop offset="1" stopColor="#102039"/></linearGradient>
  </defs>
  <ellipse cx="76" cy="117" rx="56" ry="4" fill="#22283a" opacity=".2"/>
  <path d="M23 107L24 94Q26 88 49 85L66 72Q70 69 80 69H101Q111 69 121 79L129 84L132 101L129 107L119 109H32Z" fill={'url(#'+body+')'} stroke="#394960" strokeWidth="1.7"/>
  <path d="M55 85L69 74Q72 72 80 72H100Q108 72 118 82L107 83H86Z" fill={'url(#'+glass+')'} stroke="#192638" strokeWidth="1.7"/>
  <path d="M79 73L68 84H73L84 73M98 73L89 83H93L102 73" fill="#abc7e4" opacity=".36"/>
  <path d="M86 72L84 84M106 74L108 83" stroke="#1e293a" strokeWidth="3.2"/>
  <path d="M60 86L57 89L60 104H93L100 94M85 85L84 104" stroke="#6c829b" fill="none"/>
  <path d="M24 99L36 98L50 105H103L115 98H131L128 108H25Z" fill="#243249"/>
  <path d="M59 100L99 99L94 103H61Z" fill="#fff" opacity=".7"/>
  <path d="M25 92L42 89L38 94L25 96Z" fill="#ffefac" stroke="#d59427"/>
  <path d="M120 85L130 87L131 94L121 92Z" fill="#ec0644"/>
  <path d="M76 89H81M94 89H99M58 85H64" stroke="#27334b" strokeWidth="2.5" strokeLinecap="round"/>
  {[45,111].map(x=><g key={x} transform={'translate('+x+' 106)'}>
   <g className="pos-wheel">
    <circle r="12" fill="#111722"/><circle r="7.6" fill="#697789" stroke="#edf5ff" strokeWidth="1.4"/>
    {[0,72,144,216,288].map(a=><path key={a} transform={'rotate('+a+')'} d="M0 0V-7" stroke="#e6edf4" strokeWidth="2.1"/>)}
    <circle r="2.6" fill="#253147"/>
   </g>
  </g>)}
  <circle cx="109" cy="88" r="5.7" fill="#192437" stroke="white" strokeWidth="1.4"/>
  <circle cx="109" cy="88" r="3.4" fill={fuelColour(product)}/>
 </g>
}
function Nozzle({n,product}:{n:number,product:string}){
 const colour=fuelColour(product)
 const metal='steel-'+n,grip='grip-'+n
 return <svg x="64" y="22" width="36" height="96" aria-hidden="true" viewBox="0 0 54 136">
  <defs>
   <linearGradient id={metal}>
    <stop stopColor="#38383d"/><stop offset=".32" stopColor="white"/><stop offset=".65" stopColor="#aaaeb4"/><stop offset="1" stopColor="#35373b"/>
   </linearGradient>
   <linearGradient id={grip} x2="1" y2=".25">
    <stop stopColor="#17171c"/><stop offset=".4" stopColor="#55555b"/><stop offset="1" stopColor="#09090b"/>
   </linearGradient>
  </defs>
  <path d="M5 69V104C5 142 48 143 45 110L41 79" fill="none" stroke="#131316" strokeWidth="9"/>
  <path d="M3 69V104C3 141 46 141 43 110L39 79" fill="none" stroke="#56565b" strokeWidth="2"/>
  <path d="M1 5Q21 6 25 28" stroke="#313036" strokeWidth="10" fill="none"/>
  <path d="M1 4Q20 5 24 28" stroke="#bcbfc4" strokeWidth="6" fill="none"/>
  <path d="M1 2Q16 3 21 17" stroke="white" strokeWidth="2" fill="none"/>
  <g transform="rotate(-16 29 43)">
   <rect x="25" y="74" width="13" height="15" rx="2" fill={`url(#${metal})`}/>
   <path d="M25 82H38M25 86H38" stroke="#333"/>
   <path d="M14 38L13 62Q13 74 31 73L32 39Z" fill="#fafafa" stroke="#19191d" strokeWidth="5"/>
   <path d="M19 43L24 62L28 64" stroke="#62656b" strokeWidth="4" fill="none"/>
   <rect x="25" y="39" width="15" height="39" rx="5" fill={`url(#${grip})`}/>
   <path d="M29 53H38M29 58H38M29 63H38M29 68H38" stroke="#161619" strokeWidth="2"/>
   <rect x="18" y="14" width="20" height="10" rx="3" fill="#202025"/>
   <path d="M17 19Q27 15 37 19L44 36Q46 47 39 48H25L19 42H10L11 33Z" fill={colour} stroke="#0007" strokeWidth="2"/>
   <path d="M14 36L20 22L32 21" stroke="#fff8" strokeWidth="3" fill="none"/>
   <path d="M35 20L41 38Q43 45 36 45H26" stroke="#0003" strokeWidth="5" fill="none"/>
   <circle cx="21" cy="36" r="3" fill={`url(#${metal})`}/>
  </g>
 </svg>
}
function DispensingNozzle({n,product}:{n:number,product:string}){
 const hose='fuel-hose-'+n
 const grip='handle-'+n,chrome='chrome-'+n,paint='paint-'+n
 return <g aria-hidden="true" className="dispensing-nozzle">
  <defs>

   <linearGradient id={grip} x2=".8" y2=".28">
    <stop stopColor="#03060d"/><stop offset=".4" stopColor="#42464d"/><stop offset=".8" stopColor="#10141b"/><stop offset="1" stopColor="#070a10"/>
   </linearGradient>
   <linearGradient id={chrome} x2="0" y2="1">
    <stop stopColor="#63636b"/><stop offset=".4" stopColor="white"/><stop offset="1" stopColor="#676971"/>
   </linearGradient>
   <linearGradient id={paint} x2=".65" y2="1">
    <stop stopColor="#fff" stopOpacity=".64"/><stop offset=".52" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#110424" stopOpacity=".28"/>
   </linearGradient>
  </defs>
  <g fill="none">
   <defs><path id={hose} d="M34 53C26 53 28 38 17 38C5 38 8 54 14 63"/></defs>
   <rect x="30" y="47" width="6" height="12" rx="2" fill="#343947"/>
   <use href={'#'+hose} stroke="#151821" strokeWidth="8"/>
   <use href={'#'+hose} stroke="#475164" strokeWidth="5.6"/>
   <g className="pos-flow" stroke={fuelColour(product)}>
    <use href={'#'+hose} strokeWidth="5.4"/>
    <use href={'#'+hose} stroke="#140a2e" opacity=".28" strokeWidth="1.3" transform="translate(1.6 .9)"/>
    <g stroke="white" strokeLinecap="round">
     <use href={'#'+hose} strokeWidth="3.8" opacity=".12"/>
     <use href={'#'+hose} strokeWidth="1" opacity=".42" transform="translate(-1.3 -1)"/>
     <g className="pos-ripple">
      <use href={'#'+hose} strokeWidth="3.4" strokeDasharray="16 18 7 19" opacity=".17"/>
      <use href={'#'+hose} strokeWidth="2" strokeDasharray="8 26 3 23" opacity=".36"/>
      <use href={'#'+hose} strokeWidth="1.3" strokeDasharray="2 32 1 25" opacity=".8"/>
     </g>
    </g>
   </g>
  </g>
  <g transform="translate(46 88) rotate(72) scale(.74) translate(-127 -21)">
  <g transform="rotate(20 89 34)">
   <rect x="84.5" y="47" width="7" height="9" rx="1" fill={'url(#'+chrome+')'} stroke="#444" strokeWidth=".7"/>
   <path d="M90 33H102V46Q102 49 99 49H90Z" fill="none" stroke="#0c1019" strokeWidth="3.2"/>
   <path d="M98 35Q93 39 98 45" stroke="#262832" strokeWidth="2" fill="none" strokeLinecap="round"/>
   <rect x="83" y="31" width="10" height="20" rx="1.8" fill={'url(#'+grip+')'} stroke="#080911" strokeWidth=".7"/>
  </g>
  <path d="M100 26L111 20Q114 18 118 19L128 21" stroke="#38383d" strokeWidth="5.4" fill="none"/>
  <path d="M100 26L111 20Q114 18 118 19L128 21" stroke={'url(#'+chrome+')'} strokeWidth="4.4" fill="none"/>
  <path d="M109 20.5Q114 17.8 118 18.4L127 20.2" stroke="white" strokeWidth="1.2" fill="none"/>
  <path d="M127 23.5L128 18.5" stroke="#45454d" strokeWidth="1.3"/>
  <g fill={fuelColour(product)} stroke="#10082c77" strokeWidth="1">
   <rect x="97" y="21.5" width="7" height="9" rx="1.4" transform="rotate(-30 100 26)"/>
   <path id={'shell-'+n} d="M84 33Q81 32 84 29L90 23Q92 22 98 22L102 29Q104 36 100 39Z"/>
  </g>
  <use href={'#shell-'+n} fill={'url(#'+paint+')'}/>
  <path d="M85 29L91 24Q94 23 97 23" stroke="#fff7" strokeWidth="1.2" fill="none"/>
  </g>
 </g>
}
export function Refueling({n,product,fueling,lifted=false}:{n:number,product:string,fueling:boolean,lifted?:boolean}){
 const connected=fueling||lifted
 const [parked,setParked]=useState(connected)
 if(connected&&!parked)setParked(true)
 useEffect(()=>{
   if(connected||!parked)return
   const id=setTimeout(()=>setParked(false),1150)
   return ()=>clearTimeout(id)
 },[connected,parked])
 const vehicle=connected||parked
 const metal='body-'+n,screen='screen-'+n,cap='cap-'+n
 return <svg viewBox={vehicle?"0 0 134 124":"0 0 100 122"} className={parked&&!connected?"pump-machine pos-departing":"pump-machine"} data-flowing={fueling} aria-hidden="true">
  <defs>
   <linearGradient id={metal}><stop stopColor="#888"/><stop offset=".12" stopColor="#fff"/><stop offset=".52" stopColor="#f8f8f8"/><stop offset=".9" stopColor="#ddd"/><stop offset="1" stopColor="#686868"/></linearGradient>
   <linearGradient id={cap}><stop stopColor="#222"/><stop offset=".08" stopColor="#888"/><stop offset=".26" stopColor="#303030"/><stop offset=".82" stopColor="#161616"/><stop offset=".94" stopColor="#666"/><stop offset="1" stopColor="#191919"/></linearGradient>
   <linearGradient id={screen} x2="0" y2="1"><stop stopColor="#454545"/><stop offset="1" stopColor="#0a0a0a"/></linearGradient>
  </defs>
  <g transform={vehicle?"translate(26 0)":undefined}>
  <rect x="7" y="10" width="62" height="106" rx="5" fill={'url(#'+metal+')'}/>
  <path d="M8 94L68 66V115H8Z" fill="#e60060"/>
  <path d="M10 93L14 91V113H10Z" fill="#fff" opacity=".24"/>
  <rect x="3" y="3" width="70" height="13" rx="5" fill={'url(#'+cap+')'}/>
  <rect x="3" y="111" width="69" height="9" rx="3" fill={'url(#'+cap+')'}/>
  <rect x="16" y="16" width="44" height="4" rx="2" fill="#ffcf58"/>
  <rect x="17" y="16" width="42" height="3" rx="2" fill="#fffbe7"/>
  <rect x="13" y="27" width="49" height="38" rx="7" fill="#052958"/>
  <rect x="14" y="26" width="47" height="36" rx="6" stroke="#049ff5" strokeWidth="2.5" fill={'url(#'+screen+')'}/>
  <text x="37.5" y="53" textAnchor="middle" fontSize="25" fontWeight="900" fill="white">{number(n)}</text>
  <text x="38" y="106" textAnchor="middle" fontSize="10" fontWeight="900" fontStyle="italic" fill="white">Maestro</text>
  {!connected&&<g className="cp-nozzle"><Nozzle n={n} product={product}/></g>}
  </g>
  {vehicle&&<>
   <g transform="translate(155 0) scale(-1 1)"><ForecourtCar n={n} product={product}/></g>
   <DispensingNozzle n={n} product={product}/>
  </>}
 </svg>
}
