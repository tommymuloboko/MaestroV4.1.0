import { uiText, useUiLanguage } from '@/lib/i18n';
import { useId } from 'react';

interface GaugeProps {
  percent: number;
  volume: string;
  color: string;
  unavailable: boolean;
}

export function TankGauge({percent, volume, color, unavailable}: GaugeProps) {
  useUiLanguage();
  const id = useId().replace(/:/g,'');
  const paint = (name: string) => 'url(#' + id + name + ')';
  const level = Math.max(0,Math.min(100,percent));
  const y = 159 - 1.45 * level;
  const amplitude = Math.min(4, level * .6, (100 - level) * .6);
  return <svg className="tank-gauge" viewBox="0 0 380 185" role="img"
    aria-label={unavailable ? uiText('ui.Reading_unavailable') : percent.toFixed(0)+'% full, '+volume}>
    <defs>
      <linearGradient id={id+'steel'}>
        {['#646e78','#d3dbe1','#fff','#9aa5b1','#cbd3d9','#737c88'].map((c,i) =>
          <stop key={i} offset={i/5} stopColor={c}/>)}
      </linearGradient>
      <linearGradient id={id+'rim'} x2="0" y2="1">
        {['#b6bfc7','#f5f8fa','#f8fbfc','#bec6cc','#818c94','#dce5ea'].map((c,i) =>
          <stop key={i} offset={i/5} stopColor={c}/>)}
      </linearGradient>
      <radialGradient id={id+'glass'} cx=".5" cy=".4" r=".62">
        <stop stopColor="#f8fafb"/><stop offset=".73" stopColor="#edf2f5"/>
        <stop offset=".91" stopColor="#c5ccd1"/><stop offset="1" stopColor="#929ca2"/>
      </radialGradient>
      <linearGradient id={id+'shine'} x2="0" y2="1">
        <stop stopColor="#788895" stopOpacity=".35"/><stop offset=".19" stopColor="white" stopOpacity=".87"/>
        <stop offset=".53" stopColor="white" stopOpacity="0"/><stop offset=".94" stopOpacity=".16"/>
        <stop offset="1" stopColor="white" stopOpacity=".48"/>
      </linearGradient>
      <radialGradient id={id+'shadow'}>
        <stop stopColor="#394957" stopOpacity=".52"/><stop offset="1" stopColor="#394957" stopOpacity="0"/>
      </radialGradient>
      <clipPath id={id+'clip'}><rect x="7" y="14" width="366" height="145" rx="72"/></clipPath>
    </defs>
    <ellipse cx="190" cy="177" rx="188" ry="10" fill={paint('shadow')}/>
    <path d="M58 150h20l-8 27H52zM302 150h20l7 27h-18z" fill={paint('steel')} stroke="#8a929a"/>
    <rect x="4" y="10" width="372" height="154" rx="77" fill={paint('rim')} stroke="#bec5d0"/>
    <g clipPath={paint('clip')}>
      <rect x="7" y="14" width="366" height="145" fill={paint('glass')}/>
      {!unavailable && level>0 && <g fill={color} className={level < 100 ? "tank-waves" : undefined}>
        {[1,-1].map(sign => <path stroke="#ffffffc9" strokeWidth="1.3" key={sign} opacity={sign === 1 ? .62 : 1}
          d={`M0 ${y} q32 ${amplitude*sign*2} 64 0 t64 0 t64 0 t64 0 t64 0 t64 0 t64 0 t64 0 V170 H0 Z`}/>)}
      </g>}
      <rect x="7" y="14" width="366" height="145" fill={paint('shine')}/>
      <path d="M56 14Q14 85 55 159M324 14Q366 85 325 159" stroke="#47566c38" fill="none"/>
      {!unavailable && level>9 && [76,95,109,259,269,281].map((x,i)=>
        <circle key={x} cx={x} cy={154-i%3*3} r={2+i%3} fill="#ffffff20" stroke="#ffffff66"/>)}
      <g stroke="#152031" fill="#070f1b" style={{filter:'drop-shadow(0 0 1px white)'}}>
        <path d="M285 14v145" strokeWidth="1.8"/>
        {Array.from({length:21},(_,i)=><path key={i} d={'M285 '+(14+i*7.25)+'h'+(i%5?6:14)} strokeWidth={i%5?1:2}/>)}
      </g>
      {[100,75,50,25,0].map((v,i)=><text key={v} x="302" y={Math.max(26,Math.min(153,18+i*36.25))} fontSize="12" fill="#091021" stroke="#ffffffba" strokeWidth="2" paintOrder="stroke" fontWeight="800">{v}%</text>)}
    </g>
    <g textAnchor="middle" fontWeight="850" fill="#070f1b">
      <text x="179" y="80" fontSize="43" stroke="#ffffffbd" strokeWidth="3" paintOrder="stroke">{unavailable ? '-' : percent.toFixed(0)+'%'}</text>
      <rect x="116" y="87" width="126" height="27" rx="13" fill="#ffffffe6"/>
      <text x="179" y="107" fontSize="19">{unavailable ? uiText('ui.Unavailable') : volume}</text>
    </g>
  </svg>;
}
