import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {useId} from 'react'
import {IconCookie,IconPackage} from '@tabler/icons-react'

export function ProductArt({line}:{line:{name:string,category?:string,image?:string}}){
  useUiLanguage();
 const steel=useId()
 if(line.image?.startsWith('data:image/webp;base64,'))return <img className="shop-art" style={{objectFit:'contain'}} src={line.image} alt=""/>
 const name=line.name
 const label=/coolant/i.test(name)?'Coolant':/oil/i.test(name)?'Oil':/brake/i.test(name)?'Brake Fluid':/water/i.test(name)?'Water':'Maestro'
 const jug=/oil|windscreen/i.test(name)
 const color=/water|windscreen/i.test(name)?(/water/i.test(name)?'#66cafa':'#1596f6'):/coolant/i.test(name)?'#ee0067':/juice|soda/i.test(name)?'#ff9514':'#58595d'
 if(!/oil|fluid|coolant|water|grease|wiper|freshener|cleaner|juice|soda|cola|shampoo|drink/i.test(name)){
   const I=/snack|chocolate/i.test(line.category||name)?IconCookie:IconPackage
   return <I className="shop-generic"/>
 }
 return <svg className="shop-art" viewBox="0 0 110 100" aria-hidden="true">
  <defs><linearGradient id={steel}><stop stopColor="#18151d"/><stop offset=".16" stopColor="#fff"/><stop offset=".47" stopColor="#fff" stopOpacity=".22"/><stop offset=".85" stopColor="#15151b" stopOpacity=".65"/><stop offset="1" stopColor="#fff"/></linearGradient></defs>
  {/wiper/i.test(name)?[0,12].map(y=><g key={y} transform={'translate(0 '+y+')'}>
    <path d="M8 73Q46 39 101 22" fill="none" stroke="#1e2022" strokeWidth="7"/>
    <path d="M8 71Q46 37 101 20" fill="none" stroke="#888" strokeWidth="1.7"/>
    <path d="M40 43L60 34" stroke="#101013" strokeWidth="7"/>
  </g>):/freshener/i.test(name)?<>
    <path d="M55 3L30 34H40L21 57H35L15 80H48V95H62V80H95L75 57H89L70 34H80Z" fill="#e90048"/>
    <text x="55" y="63" fill="white" fontWeight="900" fontSize="28" textAnchor="middle">M</text>
  </>:/grease/i.test(name)?<>
    <path d="M9 32H101L94 83H16Z" fill={'url(#'+steel+')'}/><rect x="6" y="25" width="98" height="14" rx="4" fill="#ffb619"/><path d="M12 27H98" stroke="#ffe589" strokeWidth="2"/>
    <path d="M14 44H96L92 77H18Z" fill="#391327"/><text x="55" y="65" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold">{uiText('ui.Grease')}</text>
  </>:<g>
   <rect x={jug?27:44} y="3" width="22" height="13" rx="4" fill={color}/>
   <path fillRule="evenodd" fill={color} d={jug?'M28 14H48L60 5H83Q94 6 94 23V88Q94 96 85 96H24Q16 96 16 87V33Z M63 24L73 16H79Q83 16 83 25V49H72L63 42Z':'M44 14H66L80 30V88Q80 96 73 96H37Q30 96 30 88V30Z'}/>
   <path fillRule="evenodd" opacity=".6" fill={'url(#'+steel+')'} d={jug?'M28 14H48L60 5H83Q94 6 94 23V88Q94 96 85 96H24Q16 96 16 87V33Z M63 24L73 16H79Q83 16 83 25V49H72L63 42Z':'M44 14H66L80 30V88Q80 96 73 96H37Q30 96 30 88V30Z'}/>
   <rect x={jug?21:31} y={jug?53:39} width={jug?63:48} height="33" rx="3" fill={color==='#58595d'?'#350e25':color}/>
   <text x="54" y={jug?65:51} fill="white" fontSize="8" textAnchor="middle">Maestro</text>
   <text x="54" y={jug?79:64} fill="white" fontWeight="bold" fontSize="9" textAnchor="middle">{uiLabel(label)}</text>
  </g>}
 </svg>
}

