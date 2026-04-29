import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { TankAlert } from '@/types/tanks';
import type { DashboardSummaryResponse, PumpTransactionsResponse } from './dashboard.types';

interface PumpTransactionsRequest {
  pump?: number;
  start: Date;
  end: Date;
}

const pad = (value: number): string => String(value).padStart(2, '0');

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function normalizeAlertPayload(payload: unknown): TankAlert[] {
  const root = asRecord(payload);
  const nestedData = asRecord(root?.data);
  const entries = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.data)
      ? root.data
      : Array.isArray(root?.alerts)
        ? root.alerts
        : Array.isArray(nestedData?.alerts)
          ? nestedData.alerts
          : [];

  return entries
    .map((entry, index) => {
      const record = asRecord(entry);
      if (!record) return null;

      const rawType = String(record.type ?? record.alert_type ?? 'low').toLowerCase();
      const rawSeverity = String(record.severity ?? 'warning').toLowerCase();
      const createdAt = String(record.createdAt ?? record.created_at ?? new Date().toISOString());
      const tankId = String(record.tankId ?? record.tank_id ?? 'unknown');

      const type: TankAlert['type'] =
        rawType === 'critical'
          ? 'critical'
          : rawType === 'overfill'
            ? 'overfill'
            : rawType === 'variance'
              ? 'variance'
              : rawType === 'offline'
                ? 'offline'
                : 'low';

      const severity: TankAlert['severity'] =
        rawSeverity === 'critical'
          ? 'critical'
          : rawSeverity === 'error'
            ? 'error'
            : 'warning';

      return {
        id: String(record.id ?? `${tankId}-${createdAt}-${index}`),
        tankId,
        type,
        message: String(record.message ?? record.title ?? 'Alert'),
        severity,
        isAcknowledged: Boolean(record.isAcknowledged ?? record.is_acknowledged ?? false),
        ...(typeof record.acknowledgedBy === 'string'
          ? { acknowledgedBy: record.acknowledgedBy }
          : typeof record.acknowledged_by === 'string'
            ? { acknowledgedBy: record.acknowledged_by }
            : {}),
        ...(typeof record.acknowledgedAt === 'string'
          ? { acknowledgedAt: record.acknowledgedAt }
          : typeof record.acknowledged_at === 'string'
            ? { acknowledgedAt: record.acknowledged_at }
            : {}),
        createdAt,
      } satisfies TankAlert;
    })
    .filter(Boolean) as TankAlert[];
}

function toApiDateTime(date: Date): string {
  return [
    date.getFullYear(),
    '-',
    pad(date.getMonth() + 1),
    '-',
    pad(date.getDate()),
    'T',
    pad(date.getHours()),
    ':',
    pad(date.getMinutes()),
    ':',
    pad(date.getSeconds()),
  ].join('');
}

export async function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  return api.get<DashboardSummaryResponse>(endpoints.dashboard.summary);
}

export async function getPumpTransactionsReport(
  request: PumpTransactionsRequest,
): Promise<PumpTransactionsResponse> {
  return api.get<PumpTransactionsResponse>(endpoints.ptsReports.pumpTransactions, {
    params: {
      pump: request.pump ?? 0,
      start: toApiDateTime(request.start),
      end: toApiDateTime(request.end),
    },
  });
}

export async function getDashboardAlerts(): Promise<TankAlert[]> {
  try {
    const primary = await api.get<unknown>(endpoints.dashboard.alerts);
    const normalizedPrimary = normalizeAlertPayload(primary);
    if (normalizedPrimary.length > 0) {
      return normalizedPrimary;
    }
  } catch {
    // Fall through to tank alerts endpoint.
  }

  try {
    const fallback = await api.get<unknown>(endpoints.tanks.alerts);
    return normalizeAlertPayload(fallback);
  } catch {
    return [];
  }
}
