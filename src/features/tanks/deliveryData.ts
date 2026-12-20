import type { PtsTankMeasurement, PtsTankDelivery } from '@/types/tanks';
export interface DetectedDelivery {
  driver?: string;
  noteRef?: string;
  tank: number;
  fuelGrade: string;
  startTime: string;
  endTime: string;
  volumeBefore: number;
  volumeAfter: number;
  volumeDelivered: number;
  durationMinutes: number;
  source: 'pts-delivery' | 'pts-scan';
}

export const DELIVERY_THRESHOLD_L = 200; // min volume rise to count as a delivery

/** Map a PtsTankDelivery row (direct PTS-2 report) to DetectedDelivery */
export function mapPtsDelivery(d: PtsTankDelivery, fuelGradeFallback: string): DetectedDelivery {
  const startMs = new Date(d.StartDateTime).getTime();
  const endMs = new Date(d.EndDateTime).getTime();
  return {
    driver:d.DriverName, noteRef:d.DeliveryNote,
    tank: d.Tank,
    fuelGrade: d.FuelGradeName || fuelGradeFallback,
    startTime: d.StartDateTime,
    endTime: d.EndDateTime,
    volumeBefore: d.VolumeStart,
    volumeAfter: d.VolumeEnd,
    volumeDelivered: Number(d.VolumeDelivered),
    durationMinutes: Math.round((endMs - startMs) / 60_000),
    source: 'pts-delivery',
  };
}

export function detectDeliveries(measurements: PtsTankMeasurement[]): DetectedDelivery[] {
  if (measurements.length < 2) return [];

  const sorted = [...measurements].sort((a, b) => a.DateTime.localeCompare(b.DateTime));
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

