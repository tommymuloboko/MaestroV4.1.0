import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Paper, Group, Text, Badge, Box, SimpleGrid, Loader, Center, Button } from '@mantine/core';
import { IconDroplet, IconTemperature, IconTruckDelivery } from '@tabler/icons-react';
import type { Tank, TankStatus, TankTrendPoint } from '@/types/tanks';
import { TankTrendChart } from './TankTrendChart';
import { buildSimTankTrend } from '@/features/monitoring/simulators/tankSimulator';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';

const _pad = (n: number) => String(n).padStart(2, '0');
function _fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear(), m = _pad(d.getMonth() + 1), day = _pad(d.getDate());
  return `${y}-${m}-${day}T${endOfDay ? '23:59:59' : '00:00:00'}`;
}

async function fetchTankMeasurements(tankNumber: number): Promise<TankTrendPoint[]> {
  const end = new Date();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000); // last 24 h
  const url = `${env.apiUrl}/pts/reports/tank-measurements?tank=${tankNumber}&start=${_fmtDate(start)}&end=${_fmtDate(end, true)}`;
  const tokens = getStoredTokens();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (tokens?.accessToken) headers['Authorization'] = `Bearer ${tokens.accessToken}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const data: Array<Record<string, unknown>> = json.data ?? [];
  return data
    .sort((a, b) => String(a.DateTime).localeCompare(String(b.DateTime)))
    .map((m) => ({
      timestamp: m.DateTime as string,
      volume: m.ProductVolume as number,
      temperature: m.Temperature as number,
    }));
}

interface TankCardProps {
  tank: Tank;
  showDetailsButton?: boolean;
  showTrend?: boolean;
}

const statusColors: Record<TankStatus, string> = {
  normal: 'green',
  low: 'orange',
  critical: 'red',
  overfill: 'violet',
  offline: 'gray',
  sensor_fault: 'orange',
  water_detected: 'orange',
};

const statusLabels: Record<TankStatus, string> = {
  normal: 'NORMAL',
  low: 'LOW',
  critical: 'CRITICAL',
  overfill: 'OVERFILL',
  offline: 'OFFLINE',
  sensor_fault: 'SENSOR FAULT',
  water_detected: 'WATER DETECTED',
};

function toFiniteNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function formatNum(n: unknown): string {
  return toFiniteNumber(n).toLocaleString('en-US', {
    maximumFractionDigits: 0,
  });
}

function formatDate(iso: unknown): string {
  const safeIso =
    typeof iso === 'string' || typeof iso === 'number' || iso instanceof Date ? iso : '';
  const d = new Date(safeIso);
  if (Number.isNaN(d.getTime())) {
    return 'N/A';
  }

  return d.toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function getFuelColor(fuelTypeId: string): string {
  // Diesel: blue, Petrol: fuel-vibe orange
  return fuelTypeId === 'diesel' ? '#3b82f6' : '#f97316';
}

function getStatusDotColor(status: TankStatus): string {
  switch (status) {
    case 'normal': return '#22c55e';
    case 'low': return '#f59e0b';
    case 'critical': return '#ef4444';
    case 'overfill': return '#8b5cf6';
    case 'offline': return '#9ca3af';
    case 'sensor_fault': return '#f59e0b';
    case 'water_detected': return '#f59e0b';
    default: return '#9ca3af';
  }
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Horizontal underground ATG tank visual:
 * - metal shell + inner cavity
 * - product fill + water layer
 * - ATG probe + riser
 * - offline hatch overlay
 */
function AtgTankVisual({
  fillPercent,
  waterMm,
  productMm,
  capacityLiters,
  fuelColor,
  isOffline,
  status,
}: {
  fillPercent: number;
  waterMm: number;
  productMm: number;
  capacityLiters: number;
  fuelColor: string;
  isOffline: boolean;
  status: TankStatus;
}) {
  useUiLanguage();
  const pct = Math.round(clamp(fillPercent, 0, 100));
  const hasWater = waterMm > 0;

  // Visual-only mapping:
  // Water band height should be subtle; we cap it so it never looks crazy.
  // If you later add tankHeightMm, you can do exact scaling.
  const waterBandPct = hasWater ? clamp((waterMm / Math.max(productMm + waterMm, 1)) * pct, 1, 8) : 0;

  const statusDot = getStatusDotColor(status);

  return (
    <Box style={{ width: '100%', maxWidth: 280, flexShrink: 0 }}>
      <style>
        {`
          @keyframes atgWaveMove {
            0% { background-position: 0px 0px; }
            100% { background-position: 120px 0px; }
          }

          .atg-wave {
            background:
              radial-gradient(16px 10px at 16px 12px, rgba(255,255,255,0.55) 45%, rgba(255,255,255,0) 46%) repeat-x;
            background-size: 32px 22px;
            animation: atgWaveMove 2.2s linear infinite;
            filter: blur(0.2px);
          }
        `}
      </style>
      {/* Small hardware row (riser + probe head + status dot) */}
      <Group gap={10} align="center" mb={10}>
        <Box
          style={{
            width: 10,
            height: 22,
            borderRadius: 4,
            background: 'linear-gradient(180deg, #f3f4f6, #cbd5e1)',
            border: '1px solid #d1d5db',
          }}
        />
        <Box
          style={{
            width: 44,
            height: 22,
            borderRadius: 6,
            background: 'linear-gradient(180deg, #ffffff, #e5e7eb)',
            border: '1px solid #d1d5db',
            boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
          }}
        />
        <Group gap={6} align="center">
          <Box
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              background: statusDot,
              boxShadow: `0 0 0 3px rgba(0,0,0,0.04)`,
            }}
          />
          <Text size="xs" c="dimmed" fw={600}>
            ATG
          </Text>
        </Group>
      </Group>

      {/* Tank body */}
      <Box
        style={{
          position: 'relative',
          width: '100%',
          height: 120,
          borderRadius: 999,
          background: 'linear-gradient(180deg, #f8fafc 0%, #e5e7eb 45%, #f8fafc 100%)',
          border: '1px solid #d1d5db',
          boxShadow:
            'inset 0 10px 18px rgba(255,255,255,0.9), inset 0 -10px 18px rgba(0,0,0,0.06), 0 6px 18px rgba(0,0,0,0.06)',
          overflow: 'hidden',
        }}
      >
        {/* Inner cavity */}
        <Box
          style={{
            position: 'absolute',
            inset: 10,
            borderRadius: 999,
            background: 'linear-gradient(180deg, #ffffff, #f3f4f6)',
            border: '1px solid rgba(0,0,0,0.06)',
            overflow: 'hidden',
          }}
        >
          {/* Ullage (empty space) is just the cavity background */}

          {/* Product fill (bottom-to-top) */}
          <Box
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${pct}%`,
              background: `linear-gradient(180deg, rgba(255,255,255,0.18) 0%, ${fuelColor} 35%, rgba(0,0,0,0.10) 140%)`,
              transition: 'height 450ms ease',
              overflow: 'hidden',
            }}
          >
            {/* Wavy surface */}
            <Box
              className="atg-wave"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: -10,
                height: 22,
                opacity: 0.55,
                pointerEvents: 'none',
              }}
            />
          </Box>

          {/* Water layer (subtle band at bottom) */}
          {hasWater && waterBandPct > 0 && (
            <Box
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: `${Math.min(waterBandPct, pct)}%`,
                background: 'rgba(59, 130, 246, 0.40)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)',
              }}
            />
          )}

          {/* Probe (from top down) */}
          <Box
            style={{
              position: 'absolute',
              left: '58%',
              top: -6,
              bottom: -6,
              width: 2,
              background: 'rgba(15, 23, 42, 0.35)',
            }}
          />
          {/* Probe tip marker */}
          <Box
            style={{
              position: 'absolute',
              left: '58%',
              top: '70%',
              transform: 'translateX(-50%)',
              width: 8,
              height: 8,
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.35)',
            }}
          />

          {/* Tick marks (mm scale vibe) */}
          {Array.from({ length: 9 }).map((_, i) => (
            <Box
              key={i}
              style={{
                position: 'absolute',
                right: 10,
                top: 10 + i * 10,
                width: i % 2 === 0 ? 10 : 6,
                height: 1,
                background: 'rgba(15, 23, 42, 0.12)',
              }}
            />
          ))}

          {/* Offline hatch overlay */}
          {isOffline && (
            <Box
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'repeating-linear-gradient(45deg, rgba(148,163,184,0.18), rgba(148,163,184,0.18) 8px, rgba(148,163,184,0.28) 8px, rgba(148,163,184,0.28) 16px)',
              }}
            />
          )}
        </Box>

        {/* Percent bubble (like a gauge label) */}
        <Box
          style={{
            position: 'absolute',
            right: 14,
            top: 14,
            padding: '6px 10px',
            borderRadius: 999,
            background: 'white',
            border: `1px solid rgba(0,0,0,0.12)`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
          }}
        >
          <Text fw={800} size="xs" style={{ letterSpacing: 0.2 }}>
            {pct}%
          </Text>
        </Box>
</Box>

      {/* Small caption row */}
      <Group justify="space-between" mt={10}>
        <Text size="xs" c="dimmed">{uiText('common.product')}</Text>
        <Text size="xs" c="dimmed">{capacityLiters > 0 ? `${pct}% full` : '-'}</Text>
      </Group>
    </Box>
  );
}

export function TankCard({ tank, showDetailsButton = true, showTrend = true }: TankCardProps) {
  useUiLanguage();
  const navigate = useNavigate();
  const [trendData, setTrendData] = useState<TankTrendPoint[]>([]);
  const [isLoadingTrend, setIsLoadingTrend] = useState(true);

  useEffect(() => {
    if (!showTrend) {
      setTrendData([]);
      setIsLoadingTrend(false);
      return;
    }

    if (tank.atgSource === 'SIMULATOR') {
      setTrendData(buildSimTankTrend(tank));
      setIsLoadingTrend(false);
      return;
    }

    async function loadTrend() {
      try {
        const data = await fetchTankMeasurements(tank.number);
        setTrendData(data);
      } catch (error) {
        console.error('Failed to load tank trend:', error);
        setTrendData([]);
      } finally {
        setIsLoadingTrend(false);
      }
    }
    loadTrend();
  }, [showTrend, tank]);

  const capacity = toFiniteNumber(tank.capacity);
  const currentVolume = toFiniteNumber(tank.currentVolume);
  const ullage = toFiniteNumber(tank.ullage, Math.max(0, capacity - currentVolume));
  const currentLevel = toFiniteNumber(
    tank.currentLevel,
    capacity > 0 ? (currentVolume / capacity) * 100 : 0
  );
  const productHeight = toFiniteNumber(tank.productHeight);
  const waterHeight = toFiniteNumber(tank.waterHeight);
  const temperature = toFiniteNumber(tank.temperature);
  const fuelColor = getFuelColor(tank.fuelTypeId);
  const fillPercent = clamp(currentLevel, 0, 100);
  const waterWarning = waterHeight > 0;
  const isOffline = tank.status === 'offline';
  const missing = isOffline || tank.status === 'sensor_fault';
  const deliveries = Array.isArray(tank.deliveries) ? tank.deliveries : [];

  const latestDelivery = deliveries.length > 0
    ? deliveries[deliveries.length - 1]
    : null;

  return (
    <Paper p="lg" radius="md" withBorder>
      {/* Header: Tank name + fuel type + status */}
      <Group justify="space-between" align="flex-start" mb="md">
        <div>
          <Group gap={8} align="baseline">
            <Text fw={700} size="lg">{tank.name}</Text>
            <Text c="dimmed" size="sm">- {tank.fuelType}</Text>
          </Group>
          <Text size="xs" c="dimmed" mt={2} ff="monospace">{uiText('ui.ATG_2') + ' '}{tank.atgSource}
          </Text>
        </div>

        <Group gap="xs" align="center">
        <Badge
          color={statusColors[tank.status]}
          variant="filled"
          size="lg"
          styles={{ root: { textTransform: 'uppercase', fontWeight: 700 } }}
        >
          {statusLabels[tank.status]}
        </Badge>

        {showDetailsButton && (
          <Button
            size="xs"
            variant="light"
            color="gray"
            onClick={() => navigate(`/monitoring/tanks/${tank.id}`)}
          >{uiText('common.details')}</Button>
        )}
      </Group>
      </Group>

      {/* Main content: ATG Tank visual + Stats */}
      <Group align="flex-start" gap="lg" wrap="wrap">
        {/* Realistic ATG tank */}
        <AtgTankVisual
          fillPercent={fillPercent}
          waterMm={waterHeight}
          productMm={productHeight}
          capacityLiters={capacity}
          fuelColor={fuelColor}
          isOffline={isOffline}
          status={tank.status}
        />

        {/* Stats side */}
        <Box style={{ flex: 1, minWidth: 220 }}>
          <SimpleGrid cols={2} spacing="xs" mb="sm">
            <Paper p="xs" withBorder radius="sm">
              <Text size="xs" c="dimmed">{uiText('ui.Product_Height')}</Text>
              <Text fw={700} size="md">{missing ? '-' : formatNum(productHeight) + ' mm'}</Text>
            </Paper>
            <Paper p="xs" withBorder radius="sm">
              <Text size="xs" c="dimmed">{uiText('ui.Product_Volume')}</Text>
              <Text fw={700} size="md">{missing ? '-' : formatNum(currentVolume) + ' L'}</Text>
            </Paper>
          </SimpleGrid>

          <Group gap="lg" mb="sm">
            <div>
              <Group gap={4} align="center">
                <IconDroplet size={14} color="#999" />
                <Text size="xs" c="dimmed">{uiText('pos.fleet.colCapacity')}</Text>
              </Group>
              <Text fw={700}>{formatNum(capacity)} L</Text>
            </div>
            <div>
              <Group gap={4} align="center">
                <IconTemperature size={14} color="#999" />
                <Text size="xs" c="dimmed">{uiText('ui.Temperature')}</Text>
              </Group>
              <Text fw={700}>{temperature.toFixed(1)} °C</Text>
            </div>
          </Group>

          <Group gap="lg">
            <div>
              <Text size="xs" c="dimmed">{uiText('reports.tankInventory.ullage')}</Text>
              <Text fw={700}>{formatNum(ullage)} L</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">{uiText('ui.Water_Height')}</Text>
              <Text fw={700} c={waterWarning ? 'orange' : undefined}>
                {formatNum(waterHeight)} mm
              </Text>
            </div>
          </Group>
        </Box>
      </Group>

      {/* 24h Volume Trend Chart */}
      {showTrend && (isLoadingTrend ? (
        <Center h={180} mt="md">
          <Loader size="sm" />
        </Center>
      ) : trendData.length > 0 && (
        <Box mt="md">
          <Text size="xs" c="dimmed" mb={4}>{uiText('ui.24h_Volume_Trend')}</Text>
          <TankTrendChart
            data={trendData}
            deliveries={deliveries}
            capacity={capacity}
            fuelTypeId={tank.fuelTypeId}
            height={180}
          />
        </Box>
      ))}

      {/* Latest Delivery Info */}
      {latestDelivery && (
        <Paper p="xs" withBorder radius="sm" mt="sm" bg="gray.0">
          <Group gap={6} align="center" mb={2}>
            <IconTruckDelivery size={14} color="#f97316" />
            <Text size="xs" fw={600}>{uiText('ui.Latest_Delivery')}</Text>
          </Group>
          <Text size="sm" fw={700}>
            +{formatNum(latestDelivery.volumeDelivered)} L
          </Text>
          <Text size="xs" c="dimmed">
            {formatDate(latestDelivery.startTime)}
          </Text>
        </Paper>
      )}

      <Text size="xs" c="dimmed" ta="right" mt="md">{uiText('ui.Last_updated_2') + ' '}{formatDate(tank.lastUpdated)}
      </Text>
    </Paper>
  );
}
