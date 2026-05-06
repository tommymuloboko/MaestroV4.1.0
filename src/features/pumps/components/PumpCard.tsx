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
  idle:       { color: '#94a3b8', bg: 'rgba(148,163,184,0.12)', label: 'IDLE' },
  calling:    { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)',  label: 'CALLING' },
  authorized: { color: '#3b82f6', bg: 'rgba(59,130,246,0.12)',  label: 'AUTHORIZED' },
  fueling:    { color: '#22c55e', bg: 'rgba(34,197,94,0.12)',   label: 'FUELING' },
  offline:    { color: '#475569', bg: 'rgba(71,85,105,0.2)',    label: 'OFFLINE' },
  error:      { color: '#ef4444', bg: 'rgba(239,68,68,0.15)',   label: 'ERROR' },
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
  const displayPumpNumber = Number.isFinite(pump.number)
    ? String(pump.number)
    : (pump.name.match(/\d+/)?.[0] ?? pump.name);
  const nozzleNumber = nozzles[0]?.number ?? '—';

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
        border: `1px solid ${cfg.color}33`,
        boxShadow: '0 1px 4px rgba(0,0,0,0.07), 0 2px 10px rgba(0,0,0,0.05)',
        opacity: isOffline ? 0.65 : 1,
        transition: 'all 0.2s ease',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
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

      <Stack gap="md" style={{ flex: 1 }}>
        {/* Header: large pump number + status */}
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Group gap="xs" align="center" wrap="nowrap">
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
              <Box style={{ display: 'flex', opacity: 0.88 }}>
                <IconGasStation size={24} />
              </Box>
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
            <Text
              fw={800}
              size="38px"
              c={isFueling ? accent : '#334155'}
              style={{
                letterSpacing: '-1px',
                lineHeight: 1,
              }}
            >
              {displayPumpNumber}
            </Text>
          </Group>

          <Box
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 9px',
              borderRadius: 12,
              background: `${cfg.color}12`,
              border: `1px solid ${cfg.color}33`,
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
                color: cfg.color,
                letterSpacing: '0.8px',
                lineHeight: 1,
              }}
            >
              {cfg.label}
            </Text>
          </Box>
        </Group>

        <Stack gap="sm">
          <Group justify="space-between" align="center" wrap="nowrap">
            <Stack gap={0}>
              <Text
                size="xs"
                c="dimmed"
                tt="uppercase"
                fw={700}
                style={{ letterSpacing: '0.6px' }}
              >
                Fuel
              </Text>
              <Text size="sm" fw={600} c={isFueling ? accent : '#1e293b'}>
                {activeFuel}
              </Text>
            </Stack>

            <Stack gap={0} align="flex-end">
              <Text
                size="xs"
                c="dimmed"
                tt="uppercase"
                fw={700}
                style={{ letterSpacing: '0.6px' }}
              >
                Nozzle
              </Text>
              <Text size="sm" fw={700} c="#1e293b">
                {nozzleNumber}
              </Text>
            </Stack>
          </Group>

          <Group grow wrap="nowrap" gap={8}>
            <Box
              style={{
                borderRadius: 8,
                padding: '8px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
              }}
            >
              <Text size="10px" c="dimmed" tt="uppercase" fw={700} style={{ letterSpacing: '0.5px' }}>
                Volume
              </Text>
              <Group gap={4} align="baseline" wrap="nowrap">
                <Text fw={700} size="lg" c="#1e293b" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {displayVolume}
                </Text>
                <Text size="xs" c="dimmed" fw={600}>L</Text>
              </Group>
            </Box>

            <Box
              style={{
                borderRadius: 8,
                padding: '8px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
              }}
            >
              <Text size="10px" c="dimmed" tt="uppercase" fw={700} style={{ letterSpacing: '0.5px' }}>
                Amount
              </Text>
              <Group gap={4} align="baseline" wrap="nowrap">
                <Text size="xs" c="dimmed" fw={700}>K</Text>
                <Text
                  fw={700}
                  size="lg"
                  c={hasTransaction ? '#16a34a' : '#334155'}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {displayAmount}
                </Text>
              </Group>
            </Box>
          </Group>
        </Stack>
      </Stack>

      <Box style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10, marginTop: 'auto' }}>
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
              '&:hover': { color: '#1e293b' },
            },
          }}
        >
          <Group gap={8} wrap="nowrap">
            <IconHistory size={16} stroke={1.5} />
            <Text size="xs" fw={500} style={{ letterSpacing: '0.5px' }}>
              History
            </Text>
          </Group>
          <Text size="sm" c="#94a3b8">→</Text>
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

