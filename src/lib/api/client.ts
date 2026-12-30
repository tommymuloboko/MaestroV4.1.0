import { env } from '@/config/env';
import { getStoredTokens, getStoredUser } from '@/lib/storage/secureStore';
import { record, tillId } from '@/features/access/activity';
import { ApiError } from './errors';

interface RequestOptions extends RequestInit {
  params?: object;
  skipAuthRedirect?: boolean; // Skip auto-redirect on 401 (for login requests)
}

// Guard against multiple simultaneous 401 responses all triggering the redirect.
// When several queries fire at once (e.g. on dashboard mount), every in-flight
// request can return 401 at the same moment. Without this flag each one would
// dispatch multiple session-expired events, causing React to call logout() many times.
let _isHandling401 = false;
const lastFailure=new Map<string,number>();

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const method=options.method??'GET';
  const user=getStoredUser();
  // Never retain bodies, query parameters, credentials or references.
  const target=endpoint.split('?')[0].split('/').map(s=>/^[a-z-]{1,35}$/i.test(s)?s:s?'…':'').join('/');
  const action=method+' '+target;
  const poll=method==='GET'||target==='/handover/pos/cart'||target==='/auth/refresh';
  try{
    const result=await send<T>(endpoint,options);
    if(!poll&&user)record('Station request',action,'completed',user);
    lastFailure.delete(action);
    return result;
  }catch(error){
    const now=Date.now();
    if(user&&(!poll||now-(lastFailure.get(action)??0)>300000)){
      lastFailure.set(action,now);
      record('Station request',action,error instanceof ApiError?'HTTP '+error.statusCode:'failed',user);
    }
    throw error;
  }
}

async function send<T>(endpoint:string,options:RequestOptions):Promise<T>{
  const { params, skipAuthRedirect, ...init } = options;

  let url = `${env.apiUrl}${endpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  const tokens = getStoredTokens();
  if(tokens?.accessToken&&!endpoint.startsWith('/auth/')){
    url+=(url.includes('?')?'&':'?')+'_maestroTill='+encodeURIComponent(tillId());
  }

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...init.headers,
  };

  if (tokens?.accessToken) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${tokens.accessToken}`;
  }

  // TODO: Enable X-Station-Id header after backend CORS is updated to allow it
  // const stationId = getStoredStationId();
  // if (stationId) {
  //   (headers as Record<string, string>)['X-Station-Id'] = stationId;
  // }

  let response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status===428 && !skipAuthRedirect) {
    const challenge=await response.clone().json().catch(()=>null);
    if (challenge?.code==='SUPERVISOR_REQUIRED' && typeof challenge.action==='string') {
      const destination=new URL(url,window.location.href);
      if(destination.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(destination.hostname))
        throw new ApiError('HTTPS_REQUIRED','Supervisor approval requires a secure station connection.',403);
      const approval=await new Promise<{username:string;pin:string}|undefined>(finish=>{
        window.dispatchEvent(new CustomEvent('maestro:approval',{detail:{action:challenge.action,finish}}));
      });
      if(!approval) throw new ApiError('CANCELLED','Approval cancelled',403);
      response=await fetch(url,{...init,redirect:'error',headers:{...headers,
        'X-Supervisor':encodeURIComponent(approval.username),'X-Supervisor-Pin':approval.pin}});
    }
  }
  if (!response.ok) {
    // Handle 401 Unauthorized - session expired or invalid token
    if (response.status === 401 && !skipAuthRedirect) {
      if (!_isHandling401) {
        // Only trigger a full logout if our locally-stored token is actually
        // expired or missing. If the token is still valid locally but the server
        // returned 401 (e.g. a transient server rejection, a fresh token not yet
        // propagated, or a server-side permission issue), we throw the error so
        // the individual query can show an error state - but we do NOT log the
        // user out. This prevents the login→dashboard→instant-401→logout loop.
        const currentTokens = getStoredTokens();
        const tokenExpiredOrMissing =
          !currentTokens?.accessToken ||
          (typeof currentTokens.expiresAt === 'number' && currentTokens.expiresAt <= Date.now());

        if (tokenExpiredOrMissing) {
          _isHandling401 = true;
          console.warn('[API] Unauthorized - token expired/missing, dispatching session-expired');
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
          setTimeout(() => { _isHandling401 = false; }, 3000);
        } else {
          console.warn('[API] Unauthorized (401) but local token is still valid - not logging out');
        }
      }
      throw new ApiError('UNAUTHORIZED', 'Session expired. Please log in again.', 401);
    }

    const error = await response.json().catch(() => ({}));
    throw new ApiError(
      error.code ?? 'UNKNOWN_ERROR',
      error.message ?? error.error ?? 'An unknown error occurred',
      response.status
    );
  }

  return response.json();
}

export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),

  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PATCH', body: JSON.stringify(body) }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
};
