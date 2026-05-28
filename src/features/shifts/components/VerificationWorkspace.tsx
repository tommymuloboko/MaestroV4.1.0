import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stack, Text, Paper, Group, Badge, Button, NumberInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { BulkPaymentAllocator } from './BulkPaymentAllocator';
import { attendantShiftsApi } from '../api/attendantShiftsApi';
import { getStoredUser } from '@/lib/storage/secureStore';
import type { CloseDeclaration, ShiftDetails, VerificationResult } from '../types/attendantShifts';

interface VerificationWorkspaceProps {
  shiftId: string;
  details?: ShiftDetails | null;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

function n(v: unknown): number {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? x : 0;
}

export function VerificationWorkspace({ shiftId, details }: VerificationWorkspaceProps) {
  const { t } = useTranslation();
  const [declaration, setDeclaration] = useState<CloseDeclaration | null>(details?.close_declaration ?? null);
  const [verification, setVerification] = useState<VerificationResult | null>(details?.verification_summary ?? null);
  const [loading, setLoading] = useState(false);
  const [verifiedTotal, setVerifiedTotal] = useState<number>(details?.verification_summary?.verified_total ?? 0);

  useEffect(() => {
    setDeclaration(details?.close_declaration ?? null);
    setVerification(details?.verification_summary ?? null);
    setVerifiedTotal(details?.verification_summary?.verified_total ?? 0);
  }, [details]);

  const txSummary = details?.transaction_summary;
  const computed = n(verification?.computed_total ?? txSummary?.total_amount ?? 0);
  const declared = n(verification?.declared_total ?? declaration?.declared_total ?? 0);
  const verified = n(verification?.verified_total ?? verifiedTotal ?? 0);
  const variance = n(verification?.variance_amount ?? (verified - computed));

  const canVerify = Boolean(declaration) && (details?.shift?.is_pending_verification || details?.shift?.is_ended);

  const doRefresh = async () => {
    setLoading(true);
    try {
      const [d, v] = await Promise.allSettled([
        attendantShiftsApi.getCloseDeclaration(shiftId),
        attendantShiftsApi.getShiftDetails(shiftId),
      ]);
      if (d.status === 'fulfilled') setDeclaration(d.value.data);
      if (v.status === 'fulfilled') setVerification(v.value.data.verification_summary);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const doVerify = async () => {
    const user = getStoredUser();
    const userId = user?.id ?? '';
    if (!userId) {
      notifications.show({ color: 'red', title: t('shifts.verification.missingUser'), message: t('shifts.verification.missingUserMsg') });
      return;
    }
    setLoading(true);
    try {
      const res = await attendantShiftsApi.verifyShift(shiftId, {
        verified_by_user_id: userId,
        verified_total: n(verifiedTotal),
        is_disputed: false,
        notes: 'Verified from backoffice',
      });
      setVerification(res.data);
      notifications.show({ color: 'green', title: t('shifts.verification.verified'), message: t('shifts.verification.verifiedMsg') });
    } catch (e: unknown) {
      notifications.show({ color: 'red', title: t('shifts.verification.verifyFailed'), message: getErrorMessage(e) });
    } finally {
      setLoading(false);
    }
  };

  const allocatorTxs = useMemo(() => {
    // Backend does not return raw tx list in the new shift details response.
    // Keep allocator available for future when you add /shift/:id/transactions.
    return [];
  }, []);

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Close declaration + verification is based on the new shift lifecycle (end → declare → verify).
      </Text>

      <Paper p="sm" bg="gray.0" radius="md">
        <Group justify="space-between" align="flex-start">
          <div>
            <Text size="sm" fw={600}>{t('shifts.verification.shiftSummary')}</Text>
            <Text size="xs" c="dimmed">{t('shifts.verification.transactions', { count: txSummary?.transaction_count ?? 0 })}</Text>
            <Text size="xs" c="dimmed">{t('shifts.verification.totalAmount')}: {n(txSummary?.total_amount).toLocaleString()}</Text>
          </div>

          <Group gap="xs">
            <Badge variant="light" color={declaration ? 'green' : 'gray'}>
              {declaration ? t('shifts.verification.declared') : t('shifts.verification.notDeclared')}
            </Badge>
            <Badge variant="light" color={verification?.is_verified ? 'green' : 'orange'}>
              {verification?.is_verified ? t('shifts.verification.verified') : t('shifts.verification.notVerified')}
            </Badge>
          </Group>
        </Group>

        <Group mt="sm" gap="lg">
          <div>
            <Text size="xs" c="dimmed">{t('shifts.variancePanel.computed')}</Text>
            <Text fw={800}>{computed.toLocaleString()}</Text>
          </div>
          <div>
            <Text size="xs" c="dimmed">{t('shifts.variancePanel.declared')}</Text>
            <Text fw={800}>{declared.toLocaleString()}</Text>
          </div>
          <div>
            <Text size="xs" c="dimmed">{t('shifts.variancePanel.verified')}</Text>
            <Text fw={800}>{verified.toLocaleString()}</Text>
          </div>
          <div>
            <Text size="xs" c="dimmed">{t('shifts.variancePanel.variance')}</Text>
            <Text fw={800}>{variance.toLocaleString()}</Text>
          </div>
        </Group>

        <Group justify="space-between" mt="sm">
          <Button variant="light" onClick={doRefresh} loading={loading}>
            {t('common.refresh')}
          </Button>

          <Group gap="sm">
            <NumberInput
              label={t('shifts.verification.verifiedTotal')}
              value={verifiedTotal}
              onChange={(v) => setVerifiedTotal(n(v))}
              min={0}
              w={180}
            />
            <Button onClick={doVerify} loading={loading} disabled={!canVerify}>
              {t('shifts.verification.verifyShift')}
            </Button>
          </Group>
        </Group>
      </Paper>

      <Paper p="sm" bg="gray.0" radius="md">
        <Text size="sm" fw={600} mb="sm">{t('shifts.verification.paymentAllocation')}</Text>
        <BulkPaymentAllocator
          transactions={allocatorTxs}
          onAllocate={(allocations) => {
            notifications.show({
              color: 'blue',
              title: t('shifts.verification.allocCaptured'),
              message: t('shifts.verification.allocCapturedMsg', { count: allocations.length }),
            });
          }}
        />
      </Paper>
    </Stack>
  );
}
