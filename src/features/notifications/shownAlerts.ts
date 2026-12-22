import { getLocalDayKey } from '@/lib/utils/dayKey';

// Pop-up alerts are shown once per station per day. The bell keeps the full list.
const prefix = 'maestro_toasts_';
const memory = new Map<string, Set<string>>();

function load(key: string): Set<string> {
  const cached = memory.get(key);
  if (cached) return cached;
  let ids = new Set<string>();
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved)) ids = new Set(saved.map(String));
    // Drop earlier days for this station.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const other = localStorage.key(i);
      if (other && other !== key && other.startsWith(key.slice(0, key.lastIndexOf('_') + 1))) localStorage.removeItem(other);
    }
  } catch { /* storage unavailable: remember for this session only */ }
  memory.set(key, ids);
  return ids;
}

/** Returns the ids not yet shown today and records them as shown. */
export function takeUnshown(station: string, ids: string[]): string[] {
  const key = prefix + station + '_' + getLocalDayKey(new Date());
  const shown = load(key);
  const fresh = ids.filter((id) => !shown.has(id));
  if (!fresh.length) return fresh;
  for (const id of fresh) shown.add(id);
  try { localStorage.setItem(key, JSON.stringify([...shown])); } catch { /* session only */ }
  return fresh;
}
