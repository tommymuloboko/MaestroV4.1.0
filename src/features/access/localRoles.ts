import { env } from '@/config/env';
import { allActions, presets, roleFor, upgradeRole, validateConditions, type Overrides, type Role } from './policy';
import {getStoredUser} from '@/lib/storage/secureStore';
import {scopeOf} from './activity';

// Station servers without the access service (GET /api/access/me returns 404)
// only store role names. Until that service is installed, the permissions
// ticked for each role are kept on this PC, per station server.
// policy.ts is shared with the server, so browser storage stays in this file.
const previousKey = () => 'maestro_role_permissions:' + env.apiUrl;
const storageKey = () => {
  const user=getStoredUser();
  return user?'maestro.roles.v2:'+scopeOf(user):previousKey();
};
const employeeKey=(id:string)=>storageKey()+':employee:'+id;
export function localAccess(id:string):Overrides{
  const access=JSON.parse(localStorage.getItem(employeeKey(id))??'{}');
  return {...access,conditions:validateConditions(access.conditions)};
}
export function saveLocalAccess(id:string,access:Overrides){
  localStorage.setItem(employeeKey(id),JSON.stringify({...access,conditions:validateConditions(access.conditions)}));
}
const normalize = (value: string) => value.toLowerCase().replace(/[-_ ]/g, '');

function isRole(value: unknown): value is Role {
  const role = value as Role;
  return !!role && typeof role.id === 'string' && typeof role.name === 'string' && Array.isArray(role.grants);
}

function readSaved(): Role[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey()) ?? localStorage.getItem(previousKey()) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(isRole).map((r) => ({ ...r, grants: r.grants.filter((g) => allActions.includes(g)) }));
  } catch {
    return [];
  }
}

/** Built-in roles with this PC's edits applied, followed by roles created here. Administrator is never changed. */
export function stationRoles(): Role[] {
  const saved = readSaved();
  const builtIn = presets.map((p) => (p.id === 'admin' ? p : saved.find((r) => r.id === p.id) ?? p));
  return [...builtIn, ...saved.filter((r) => !presets.some((p) => p.id === r.id))].map(upgradeRole);
}

/** Same matching as roleFor, but includes this PC's edited and custom roles. */
export function stationRoleFor(name: string): Role | undefined {
  const key = normalize(name);
  const preset = roleFor(name);
  if (preset) return stationRoles().find((r) => r.id === preset.id);
  return stationRoles().find((r) => normalize(r.id) === key || normalize(r.name) === key);
}

/** Save a role's permissions on this PC. New roles get an id from their name. Returns the saved role. */
export function saveStationRole(role: Role): Role {
  if (role.id === 'admin') throw Error('The Administrator role always has every permission.');
  const name = role.name.trim();
  if (!name) throw Error('Enter a role name.');
  const all = stationRoles();
  if (all.some((r) => r.id !== role.id && normalize(r.name) === normalize(name))) throw Error('A role with this name already exists.');
  let id = role.id;
  if (!id) {
    const base = 'custom-' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'role');
    id = base;
    for (let n = 2; all.some((r) => r.id === id); n++) id = base + '-' + n;
  }
  const saved: Role = { id, name, granular:true, conditions:validateConditions(role.conditions), grants: [...new Set(role.grants)].filter((g) => allActions.includes(g)) };
  const others = readSaved().filter((r) => r.id !== id);
  localStorage.setItem(storageKey(), JSON.stringify([...others, saved]));
  return saved;
}
