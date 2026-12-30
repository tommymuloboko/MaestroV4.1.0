import {createContext,useContext} from 'react'
import type {Incident,Reading,Rules} from './nozzleWatch'
import type {Notice} from '../notifications/alerts'
import type {Activity} from './nozzleActivity'

export type Report={station:string,now:number,rules:Rules,rows:Reading[],events:Incident[],feedLost?:boolean,autoClose?:boolean}
export type Source=Report & {
 mode:'station'|'device'|'simulator'|'unavailable'
 save?:(rules:Rules)=>Promise<void>
}
export type Monitor=Source & {
 notices:Notice[]
 activity:Activity[]
 pausedUntil:number
 pauseAlerts:(minutes:number)=>void
}
export const NozzleContext=createContext<Monitor|null>(null)
export function useNozzles(){return useContext(NozzleContext)}
