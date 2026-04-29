import { getResolvedApiUrl, getResolvedWsUrl, getServerIp, buildApiUrl, buildWsUrl } from '@/lib/storage/serverConfig';

const envSchema = {
  VITE_API_URL: import.meta.env.VITE_API_URL as string | undefined,
  VITE_WS_URL: import.meta.env.VITE_WS_URL as string | undefined,
  VITE_USE_MONITORING_SIMULATOR: import.meta.env.VITE_USE_MONITORING_SIMULATOR as string | undefined,
  VITE_STATION_ID: import.meta.env.VITE_STATION_ID as string | undefined,
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME as string | undefined,
};

function asBool(value: string | undefined): boolean {
  return String(value).toLowerCase() === 'true';
}

const envApiUrl = envSchema.VITE_API_URL ?? 'http://localhost:3000/api';
const envWsUrl = envSchema.VITE_WS_URL ?? 'ws://localhost:3000/ws';

export const env = {
  /** API URL — in production, only the user-entered localStorage value is used.
   *  The baked-in .env fallback is dev-only. */
  get apiUrl(): string {
    if (import.meta.env.PROD) {
      const ip = getServerIp();
      return ip ? buildApiUrl(ip) : '';
    }
    return getResolvedApiUrl(envApiUrl);
  },
  /** WebSocket URL — same policy as apiUrl. */
  get wsUrl(): string {
    if (import.meta.env.PROD) {
      const ip = getServerIp();
      return ip ? buildWsUrl(ip) : '';
    }
    return getResolvedWsUrl(envWsUrl);
  },
  useMonitoringSimulator: asBool(envSchema.VITE_USE_MONITORING_SIMULATOR),
  stationId: envSchema.VITE_STATION_ID ?? 'station-001',
  appName: envSchema.VITE_APP_NAME ?? 'Maestro-Lite',
  isDev: import.meta.env.DEV,
  isProd: import.meta.env.PROD,
};
