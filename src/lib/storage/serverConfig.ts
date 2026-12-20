const SERVER_IP_KEY = 'maestro_server_ip';

/**
 * Get the stored server IP/hostname. Returns null if not set.
 */
let cachedAddress: string | null | undefined;
export function getServerIp(): string | null {
  if (!window.electronAPI?.stationAddress) return localStorage.getItem(SERVER_IP_KEY);
  if (cachedAddress===undefined) cachedAddress=window.electronAPI.stationAddress(localStorage.getItem(SERVER_IP_KEY));
  return cachedAddress;
}

export async function setServerIp(ip: string,key:string): Promise<boolean> {
  if (!ip.trim() || !key || !await window.electronAPI?.saveStation(ip.trim(),key)) return false;
  cachedAddress=ip.trim();
  return true;
}

/**
 * Returns true if the host is a local address (loopback or private LAN IP).
 * Remote public hostnames/domains should use HTTPS.
 */
function isLocalAddress(host: string): boolean {
  return (
    host === 'localhost' ||
    host.startsWith('127.') ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

/**
 * Build the full API base URL from an address.
 * Supports full URLs (https://example.com) or plain IPs/hostnames (192.168.1.5).
 * Non-local http:// addresses are automatically upgraded to https:// to avoid
 * CORS preflight failures caused by HTTP→HTTPS server-side redirects.
 */
export function buildApiUrl(address: string): string {
  const trimmed = address.trim();

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    let base = trimmed.replace(/\/+$/, '');
    // Auto-upgrade http → https for public (non-local) servers
    if (base.startsWith('http://')) {
      try {
        const host = new URL(base).hostname;
        if (!isLocalAddress(host)) {
          base = base.replace(/^http:\/\//, 'https://');
        }
      } catch {
        // Malformed URL — leave as-is
      }
    }
    return base.endsWith('/api') ? base : `${base}/api`;
  }

  // Plain IP or hostname — choose scheme based on locality
  const scheme = isLocalAddress(trimmed.split(':')[0]) ? 'http' : 'https';
  return `${scheme}://${trimmed}/api`;
}

/**
 * Build the full WebSocket URL from an address.
 */
export function buildWsUrl(address: string): string {
  const trimmed = address.trim();

  if (trimmed.startsWith('https://')) {
    const base = trimmed.replace(/^https:\/\//, '').replace(/\/+$/, '').replace(/\/api$/, '');
    return `wss://${base}/ws`;
  }
  if (trimmed.startsWith('http://')) {
    const host = trimmed.replace(/^http:\/\//, '').split('/')[0];
    const base = trimmed.replace(/^http:\/\//, '').replace(/\/+$/, '').replace(/\/api$/, '');
    // Auto-upgrade to wss:// for public servers
    return isLocalAddress(host.split(':')[0]) ? `ws://${base}/ws` : `wss://${base}/ws`;
  }

  // Plain IP or hostname
  const scheme = isLocalAddress(trimmed.split(':')[0]) ? 'ws' : 'wss';
  return `${scheme}://${trimmed}/ws`;
}

/**
 * Get the resolved API URL — from localStorage override or env fallback.
 */
export function getResolvedApiUrl(envFallback: string): string {
  const ip = getServerIp();
  if (ip) return buildApiUrl(ip);
  return envFallback;
}

/**
 * Get the resolved WS URL — from localStorage override or env fallback.
 */
export function getResolvedWsUrl(envFallback: string): string {
  const ip = getServerIp();
  if (ip) return buildWsUrl(ip);
  return envFallback;
}
