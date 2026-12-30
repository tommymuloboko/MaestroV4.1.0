// Binary layout for v1: fixed header, 16-byte salt, 12-byte nonce and authenticated JSON.
const encoder = new TextEncoder()
const signature = encoder.encode('Maestro Station Backup v1\n')
const maxBytes = 96 * 1024 * 1024
const headerSize = signature.length + 28

async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (!globalThis.crypto?.subtle) throw Error('Open Maestro on this PC or over HTTPS to use encrypted backups.')
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:600000},
    material, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt'])
}

export async function seal(value: unknown, password: string) {
  if (password.trim().length < 10) throw Error('Use at least 10 characters for the backup password.')
  const bytes = encoder.encode(JSON.stringify(value))
  if (bytes.length + headerSize + 16 > maxBytes) throw Error('This backup exceeds 96 MB. Save procurement attachments separately.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:signature},
    await keyFor(password,salt), bytes)
  return new Blob([signature,salt,iv,encrypted], {type:'application/octet-stream'})
}

export async function unseal(file: Blob, password: string) {
  if (file.size > maxBytes || file.size < headerSize + 16) throw Error('Select a Maestro backup up to 96 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!signature.every((v,i) => bytes[i] === v)) throw Error('Unsupported file. Use Migrate Data for older JSON exports.')
  const key = await keyFor(password, bytes.slice(signature.length, headerSize - 12))
  try {
    const raw = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes.slice(headerSize-12,headerSize), additionalData:signature},
      key, bytes.subarray(headerSize))
    return JSON.parse(new TextDecoder().decode(raw)) as unknown
  } catch {
    throw Error('Check the backup password and make sure the file is complete and unchanged.')
  }
}

export function downloadBackup(file: Blob, station: string, label: string) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = 'Maestro-' + station.replace(/[^a-z0-9_-]/gi,'-') + '-' + label + '-' +
    new Date().toISOString().slice(0,19).replaceAll(':','-') + '.maestro'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return a.download
}
