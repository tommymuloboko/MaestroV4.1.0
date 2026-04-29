import { Paper, Stack, Group, Text, Box, UnstyledButton } from '@mantine/core';
import { IconHistory, IconGasStation } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import type { Pump, PumpStatus } from '@/types/pumps';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { paths } from '@/routes/paths';

interface PumpCardProps {
  pump: Pump;
}

// ─── Status config ──────────────────────────────────────────

const statusConfig: Record<PumpStatus, { color: string; bg: string; label: string }> = {
  idle: { color: '#94a3b8', bg: 'rgba(148,163,184,0.12)', label: 'IDLE' },
  authorized: { color: '#3b82f6', bg: 'rgba(59,130,246,0.12)', label: 'NOZZLE UP' },
  fueling: { color: '#22c55e', bg: 'rgba(34,197,94,0.12)', label: 'FUELING' },
  offline: { color: '#475569', bg: 'rgba(71,85,105,0.2)', label: 'OFFLINE' },
  error: { color: '#ef4444', bg: 'rgba(239,68,68,0.15)', label: 'ERROR' },
};

function fuelColor(fuelType: string): string {
  const t = fuelType.toLowerCase();
  if (t.includes('diesel')) return '#6d28d9';
  if (t.includes('petrol') || t.includes('gasoline') || t.includes('unleaded')) return '#15803d';
  return '#64748b';
}

// ─── Component ──────────────────────────────────────────────

export function PumpCard({ pump }: PumpCardProps) {
  const navigate = useNavigate();
  const cfg = statusConfig[pump.status] ?? statusConfig.offline;
  const isFueling = pump.status === 'fueling';
  const isIdle = pump.status === 'idle';
  const isAuthorized = pump.status === 'authorized';
  const isOffline = pump.status === 'offline';
  const nozzles = pump.nozzles ?? [];

  const activeTx = pump.currentTransaction;
  const hasTransaction = activeTx != null;
  const activeFuel = activeTx?.fuelType ?? nozzles[0]?.fuelType ?? '—';
  const accent = fuelColor(activeFuel);

  // Fallback defaults for idle pumps
  const displayVolume = hasTransaction ? formatVolume(activeTx.volume) : '0.00';
  const displayAmount = hasTransaction
    ? formatMoney(activeTx.amount).replace(/^K/, '')
    : '0.00';

  return (
    <Paper
      radius="md"
      p="md"
      style={{
        background: '#ffffff',
        border: `1px solid ${isFueling ? accent : cfg.color}22`,
        boxShadow: isFueling
          ? '0 2px 14px rgba(34,197,94,0.22), 0 1px 3px rgba(0,0,0,0.06)'
          : isAuthorized
            ? '0 2px 14px rgba(59,130,246,0.22), 0 1px 3px rgba(0,0,0,0.06)'
            : isIdle
              ? '0 2px 12px rgba(148,163,184,0.2), 0 1px 3px rgba(0,0,0,0.06)'
              : '0 1px 3px rgba(0,0,0,0.06)',
        opacity: isOffline ? 0.55 : 1,
        transition: 'all 0.3s ease',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        overflow: 'hidden',
      }}
    >
      {/* Colored top bar */}
      <Box
        style={{
          height: 4,
          background: isFueling
            ? `linear-gradient(90deg, ${accent}, ${accent}cc)`
            : `linear-gradient(90deg, ${cfg.color}, ${cfg.color}99)`,
          width: '100%',
          position: 'absolute',
          top: 0,
          left: 0,
          borderTopLeftRadius: 8,
          borderTopRightRadius: 8,
        }}
      />

      <Stack gap="lg" style={{ flex: 1 }}>
        {/* ── Header: Minimalist Pump ID & Status ── */}
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Group gap="sm" align="center" wrap="nowrap">
            {/* Fuel icon — drips when fueling */}
            <Box
              style={{
                position: 'relative',
                color: accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                overflow: 'visible',
              }}
            >
              <Box style={{ display: 'flex', opacity: 0.7 }}>
                <IconGasStation size={28} />
              </Box>
              {/* Fuel drops falling from nozzle */}
              {isFueling && (
                <>
                  <Box
                    style={{
                      position: 'absolute',
                      top: 14,
                      right: -2,
                      width: 5,
                      height: 8,
                      borderRadius: '50% 50% 50% 50% / 30% 30% 70% 70%',
                      background: accent,
                      animation: 'nozzleDrip1 0.8s ease-in infinite',
                    }}
                  />
                  <Box
                    style={{
                      position: 'absolute',
                      top: 14,
                      right: 1,
                      width: 4,
                      height: 6,
                      borderRadius: '50% 50% 50% 50% / 30% 30% 70% 70%',
                      background: accent,
                      opacity: 0.7,
                      animation: 'nozzleDrip2 0.8s ease-in 0.4s infinite',
                    }}
                  />
                  <Box
                    style={{
                      position: 'absolute',
                      top: 16,
                      right: -1,
                      width: 3,
                      height: 5,
                      borderRadius: '50% 50% 50% 50% / 30% 30% 70% 70%',
                      background: accent,
                      opacity: 0.5,
                      animation: 'nozzleDrip3 0.8s ease-in 0.2s infinite',
                    }}
                  />
                </>
              )}
            </Box>
            <Text fw={600} size="lg" c="#334155" style={{ letterSpacing: '-0.3px', lineHeight: 1.2 }}>
              {pump.name}
            </Text>
          </Group>

          {/* Status badge pill */}
          <Box
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 12,
              background: isFueling ? `${accent}18` : cfg.bg,
              border: `1px solid ${isFueling ? `${accent}30` : `${cfg.color}20`}`,
            }}
          >
            {isFueling && (
              <Box
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#22c55e',
                  boxShadow: '0 0 8px rgba(34,197,94,0.7)',
                  animation: 'shineGreen 2s ease-in-out infinite',
                }}
              />
            )}
            {isAuthorized && (
              <Box
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#3b82f6',
                  boxShadow: '0 0 8px rgba(59,130,246,0.7)',
                  animation: 'shineBlue 2s ease-in-out infinite',
                }}
              />
            )}
            {isIdle && (
              <Box
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#94a3b8',
                  boxShadow: '0 0 8px rgba(148,163,184,0.7)',
                  animation: 'shineGrey 2.5s ease-in-out infinite',
                }}
              />
            )}
            <Text
              size="xs"
              fw={700}
              tt="uppercase"
              style={{
                color: isFueling ? accent : cfg.color,
                letterSpacing: '0.8px',
                lineHeight: 1,
              }}
            >
              {cfg.label}
            </Text>
          </Box>
        </Group>

        {/* ── Data Display: Clean typography, no boxes ── */}
        <Stack gap="md">
          {/* Amount Row */}
          <Group justify="space-between" align="baseline" wrap="nowrap">
            <Group gap={6} align="center">
              <Text size="xs" c="#94a3b8" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>
                Amount
              </Text>
            </Group>
            <Group gap={4} align="baseline">
              <Text size="xl" c="#94a3b8" fw={700}>ZMW</Text>
              <Text
                fw={600}
                size="xl"
                c={isFueling ? accent : '#1e293b'}
                style={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.5px' }}
              >
                {displayAmount}
              </Text>
            </Group>
          </Group>

          <Box style={{ height: 1, background: '#f1f5f9' }} />

          {/* Volume & Grade Row */}
          <Group justify="space-between" align="baseline" wrap="nowrap">
            {/* Volume */}
            <Group gap="xl" align="baseline" style={{ flex: 1 }}>
              <Stack gap={0}>
                <Text size="xs" c="#94a3b8" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>
                  Volume
                </Text>
                <Group gap={4} align="baseline">
                  <Text
                    fw={400}
                    size="lg"
                    c="#334155"
                    style={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.5px' }}
                  >
                    {displayVolume}
                  </Text>
                  <Text size="xs" c="#94a3b8" fw={500}>Lt</Text>
                </Group>
              </Stack>
            </Group>

            {/* Grade Text - Just simple text, no backgrounds */}
            <Stack gap={0} align="flex-end">
              <Text size="xs" c="#94a3b8" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>
                Grade
              </Text>
              <Text
                size="sm"
                fw={500}
                c={hasTransaction ? accent : '#64748b'}
                style={{ letterSpacing: '0.3px' }}
              >
                {activeFuel}
              </Text>
            </Stack>
          </Group>
        </Stack>
      </Stack>

      {/* ── Footer / Actions: Subtle text link ── */}
      <Box style={{ borderTop: '1px solid #f1f5f9', paddingTop: 12, marginTop: 'auto' }}>
        <UnstyledButton
          onClick={() => navigate(paths.pumpTransactions(pump.id))}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            color: '#64748b',
            transition: 'color 0.2s ease',
          }}
          styles={{
            root: {
              '&:hover': { color: '#0f172a' },
            },
          }}
        >
          <Group gap={8} wrap="nowrap">
            <IconHistory size={16} stroke={1.5} />
            <Text size="xs" fw={500} style={{ letterSpacing: '0.5px' }}>
              History
            </Text>
          </Group>
          <Text size="sm" c="dimmed">→</Text>
        </UnstyledButton>
      </Box>

      {/* Keyframes */}
      <style>{`
        @keyframes pulse {
          0% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(1.3); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes nozzleDrip1 {
          0%   { opacity: 1; transform: translateY(0) scaleY(1); }
          60%  { opacity: 0.8; transform: translateY(14px) scaleY(1.3); }
          100% { opacity: 0; transform: translateY(22px) scaleY(0.5); }
        }
        @keyframes nozzleDrip2 {
          0%   { opacity: 0.7; transform: translateY(0) scaleY(1); }
          60%  { opacity: 0.5; transform: translateY(12px) scaleY(1.2); }
          100% { opacity: 0; transform: translateY(20px) scaleY(0.4); }
        }
        @keyframes nozzleDrip3 {
          0%   { opacity: 0.5; transform: translateY(0) scaleY(1); }
          60%  { opacity: 0.3; transform: translateY(10px) scaleY(1.1); }
          100% { opacity: 0; transform: translateY(18px) scaleY(0.3); }
        }
        @keyframes shineGrey {
          0%   { opacity: 0.6; transform: scale(1); box-shadow: 0 0 4px rgba(148,163,184,0.4); }
          50%  { opacity: 1;   transform: scale(1.4); box-shadow: 0 0 12px rgba(148,163,184,0.8); }
          100% { opacity: 0.6; transform: scale(1); box-shadow: 0 0 4px rgba(148,163,184,0.4); }
        }
        @keyframes shineBlue {
          0%   { opacity: 0.6; transform: scale(1); box-shadow: 0 0 4px rgba(59,130,246,0.4); }
          50%  { opacity: 1;   transform: scale(1.4); box-shadow: 0 0 14px rgba(59,130,246,0.85); }
          100% { opacity: 0.6; transform: scale(1); box-shadow: 0 0 4px rgba(59,130,246,0.4); }
        }
        @keyframes shineGreen {
          0%   { opacity: 0.6; transform: scale(1); box-shadow: 0 0 4px rgba(34,197,94,0.4); }
          50%  { opacity: 1;   transform: scale(1.4); box-shadow: 0 0 14px rgba(34,197,94,0.85); }
          100% { opacity: 0.6; transform: scale(1); box-shadow: 0 0 4px rgba(34,197,94,0.4); }
        }
      `}</style>
    </Paper>
  );
}

