import { api } from '@/lib/api/client'
import { requestFile } from '../../inventory/requestFiles'
import type { Book } from '../../inventory/stockroom'
import { collect, ensure, inventory, isRow, practice, type Scope } from './records'
import { commit, preview, unchanged, type Plan, type Snapshot } from './migration'
import { unseal } from './archive'

type Document = { id: string, name: string, type: string, body: string }
type Archive = Snapshot & { version: 1, created: string, files: Document[], missing: number }
export type Review = { plan: Plan, files: Map<string,File>, source: string, missing: number }
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const types = ['application/pdf','image/png','image/jpeg']

async function links(s: Scope, data: Snapshot['data'], restoring?: Document[]) {
  const ids = new Set<string>()
  function include(book: Book) {
    for (const event of book.events) if (event.attachment && uuid.test(event.attachment)) ids.add(event.attachment)
  }
  if (data[practice]) include(JSON.parse(data[practice]).book)
  if (data[inventory(s)]) include(JSON.parse(data[inventory(s)]))
  // After a move, the new PC may not have opened Inventory or may use a new server address.
  // Validate shared links against the signed-in station, never an address supplied in the file.
  const needsShared=restoring ? restoring.some(f=>f && !ids.has(f.id)) : localStorage.getItem(inventory(s)+':connected')
  if (!s.demo && needsShared) {
    const shared = await api.get<{station:string,book:Book}>('/handover/stock')
    ensure(shared.station===s.station,'Cannot match the shared stock register to this station.')
    include(shared.book)
  }
  return ids
}

async function encode(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let raw=''
  for (let i=0;i<bytes.length;i+=16384) raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(raw)
}

export async function capture(s: Scope, includeFiles: boolean): Promise<Archive> {
  const data=collect(s,localStorage)
  const files: Document[]=[]
  let missing=0
  let size=0
  if (includeFiles) {
    for (const id of await links(s,data)) {
      const file=await requestFile(id)
      if (!file) {missing++; continue}
      size+=file.size
      ensure(size<=64*1024*1024,'Attachments exceed 64 MB. Save documents separately and turn off attachments.')
      ensure(file.size<=5242880 && types.includes(file.type),'Unsupported attachment. Save documents separately and turn off attachments.')
      files.push({id,name:file.name,type:file.type,body:await encode(file)})
    }
  }
  return {version:1,source:'MaestroV4.1.0',scope:s,created:new Date().toISOString(),data,files,missing}
}

export async function readBackup(s: Scope, file: File, password: string): Promise<Review> {
  const v=await unseal(file,password)
  ensure(isRow(v) && v.version===1 && v.source==='MaestroV4.1.0' && isRow(v.scope) &&
    typeof v.scope.server==='string' && isRow(v.data) && Array.isArray(v.files) &&
    typeof v.created==='string' && Number.isFinite(Date.parse(v.created)) && Number.isSafeInteger(v.missing),
    'Unsupported Maestro backup version.')
  const archive=v as unknown as Archive
  const plan=preview(s,archive,localStorage,'restore')
  const files=new Map<string,File>()
  if (archive.files.length) {
    const ids=await links(archive.scope,archive.data,archive.files)
    for (const f of archive.files) {
      ensure(f && ids.delete(f.id) && typeof f.name==='string' && types.includes(f.type) &&
        typeof f.body==='string' && f.body.length<=6990508,'Check the documents in this backup.')
      const old=await requestFile(f.id)
      if (old) {
        ensure(old.type===f.type && await encode(old)===f.body,'An attachment with the same ID has different contents.')
        continue
      }
      const bytes=Uint8Array.from(atob(f.body),c=>c.charCodeAt(0))
      ensure(bytes.length<=5242880,'Attachment too large.')
      files.set(f.id,new File([bytes],f.name,{type:f.type}))
    }
  }
  return {source:archive.source+' · '+new Date(archive.created).toLocaleString(),plan,files,missing:archive.missing}
}

export async function applyReview(s: Scope, review: Review) {
  const {plan,files}=review
  unchanged(plan,localStorage)
  // Attachment IDs are immutable. A failed write cannot overwrite another document.
  for (const [id,file] of files) await requestFile(id,file,true)
  unchanged(plan,localStorage)
  if (s.demo) {
    const frame=window as Window & {saveDemoBackupChanges?: (changes: Record<string,string|null>)=>Promise<void>}
    ensure(frame.saveDemoBackupChanges,'Restart Maestro Demo before importing.')
    await frame.saveDemoBackupChanges(Object.fromEntries(plan.changes.map(c=>[c.key,c.after])))
  } else commit(plan,localStorage)
}
