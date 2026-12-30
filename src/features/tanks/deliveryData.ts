import type { PtsTankMeasurement, PtsTankDelivery } from '@/types/tanks';
export interface DetectedDelivery {
  driver?: string;
  noteRef?: string;
  tank: number;
  fuelGrade: string;
  startTime: string;
  endTime: string;
  volumeBefore: number | null;
  volumeAfter: number | null;
  volumeDelivered: number;
  durationMinutes: number | null;
  source: 'pts-delivery' | 'pts-scan';
}

export const DELIVERY_THRESHOLD_L = 200; // min volume rise to count as a delivery

function litres(value: unknown) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Ignore unusable records before deciding whether to scan the gauge readings. */
export function mapPtsDelivery(d: PtsTankDelivery, fuelGradeFallback: string): DetectedDelivery | null {
  if (!d || typeof d.StartDateTime !== 'string' || typeof d.EndDateTime !== 'string') return null;
  const startMs = Date.parse(d.StartDateTime);
  const endMs = Date.parse(d.EndDateTime);
  const volumeDelivered = litres(d.VolumeDelivered);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs || volumeDelivered == null) return null;
  const volumeBefore = litres(d.VolumeStart);
  const volumeAfter = litres(d.VolumeEnd);
  return {
    driver:d.DriverName, noteRef:d.DeliveryNote,
    tank: d.Tank,
    fuelGrade: d.FuelGradeName || fuelGradeFallback,
    startTime: d.StartDateTime,
    endTime: d.EndDateTime,
    volumeBefore, volumeAfter, volumeDelivered,
    durationMinutes: startMs === endMs && volumeBefore == null && volumeAfter == null
      ? null : Math.round((endMs - startMs) / 60_000),
    source: 'pts-delivery',
  };
}

export function deliveriesForTank(rows: PtsTankDelivery[], tank: {number: number; fuelType: string}): DetectedDelivery[] {
  const results: DetectedDelivery[] = [];
  for (const row of rows) {
    if (!row || (row.Tank != null && Number(row.Tank) !== tank.number)) continue;
    const delivery = mapPtsDelivery({...row, Tank:tank.number}, tank.fuelType);
    if (delivery) results.push(delivery);
  }
  return results;
}

export function detectDeliveries(measurements: PtsTankMeasurement[]): DetectedDelivery[] {
  if (measurements.length < 2) return [];

  const sorted = measurements.flatMap(m => {
    if (typeof m?.DateTime !== 'string' || !Number.isFinite(Date.parse(m.DateTime))) return [];
    const volume = litres(m.ProductVolume);
    return volume == null ? [] : [{...m, ProductVolume:volume}];
  }).sort((a,b) => Date.parse(a.DateTime) - Date.parse(b.DateTime));
  const deliveries: DetectedDelivery[] = [];

  let i = 0;
  while (i < sorted.length - 1) {
    // Only start a delivery when volume is strictly increasing
    if (sorted[i + 1].ProductVolume > sorted[i].ProductVolume) {
      const delivStart = sorted[i];
      let j = i + 1;
      // Extend the delivery window only while volume keeps increasing
      while (j < sorted.length - 1 && sorted[j + 1].ProductVolume >= sorted[j].ProductVolume) {
        j++;
      }
      const delivEnd = sorted[j];
      const volumeDelivered = delivEnd.ProductVolume - delivStart.ProductVolume;

      if (volumeDelivered >= DELIVERY_THRESHOLD_L) {
        const startMs = new Date(delivStart.DateTime).getTime();
        const endMs = new Date(delivEnd.DateTime).getTime();
        deliveries.push({
          tank: delivStart.Tank,
          fuelGrade: delivStart.FuelGradeName,
          startTime: delivStart.DateTime,
          endTime: delivEnd.DateTime,
          volumeBefore: delivStart.ProductVolume,
          volumeAfter: delivEnd.ProductVolume,
          volumeDelivered: volumeDelivered,
          durationMinutes: Math.round((endMs - startMs) / 60_000),
          source: 'pts-scan' as const,
        });
        i = j + 1;
        continue;
      }
    }
    i++;
  }

  return deliveries;
}

