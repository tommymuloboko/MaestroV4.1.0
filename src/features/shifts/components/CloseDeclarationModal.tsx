import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { Modal, Stack, Button, NumberInput, Text, Divider, Group } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

interface CloseDeclarationModalProps {
    opened: boolean;
    onClose: () => void;
    onSubmit: (values: CloseDeclarationValues) => void;
    isLoading?: boolean;
    attendantName?: string;
}

export interface CloseDeclarationValues {
    declared_cash: number;
    declared_card: number;
    declared_debtors: number;
    declared_other: Record<string, unknown>;
    declared_total: number;
    currency: string;
}

export function CloseDeclarationModal({
    opened,
    onClose,
    onSubmit,
    isLoading,
    attendantName,
}: CloseDeclarationModalProps) {
    const { t } = useTranslation();
    const form = useForm({
        initialValues: {
            declared_cash: 0,
            declared_card: 0,
            declared_mobile_money: 0,
            declared_debtors: 0,
            declared_total: 0,
            currency: stationCurrency.code,
        },
        validate: {
            declared_total: (v) => (v <= 0 ? t('shifts.closeDeclaration.totalRequired') : null),
        },
    });

    // Auto-calculate total when parts change
    const cash = form.values.declared_cash || 0;
    const card = form.values.declared_card || 0;
    const mobile = form.values.declared_mobile_money || 0;
    const debtors = form.values.declared_debtors || 0;

    useEffect(() => {
        form.setFieldValue('declared_total', cash + card + mobile + debtors);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cash, card, mobile, debtors]);

    // Reset form when modal opens
    useEffect(() => {
        if (opened) form.reset();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opened]);

    const handleSubmit = (values: typeof form.values) => {
        // Map to the API shape - mobile money goes into declared_other
        const payload: CloseDeclarationValues = {
            declared_cash: values.declared_cash,
            declared_card: values.declared_card,
            declared_debtors: values.declared_debtors,
            declared_other: { mobile_money: values.declared_mobile_money },
            declared_total: values.declared_total,
            currency: values.currency,
        };
        onSubmit(payload);
    };

    return (
        <Modal opened={opened} onClose={onClose} title={t('shifts.closeDeclarationTitle')} centered radius="lg" size="md">
            <form onSubmit={form.onSubmit(handleSubmit)}>
                <Stack gap="md">
                    <Text size="sm" c="dimmed">
                        {attendantName
                            ? t('shifts.closeDeclaration.descriptionNamed', { name: attendantName })
                            : t('shifts.closeDeclaration.description')}
                        {' '}{t('shifts.closeDeclaration.enterAmounts')}
                    </Text>

                    <NumberInput
                        label={t('shifts.closeDeclaration.cashCollected')}
                        placeholder="0.00"
                        min={0}
                        decimalScale={2}
                        thousandSeparator=","
                        prefix={`${stationCurrency.symbol} `}
                        {...form.getInputProps('declared_cash')}
                    />

                    <NumberInput
                        label={t('shifts.closeDeclaration.cardPayments')}
                        placeholder="0.00"
                        min={0}
                        decimalScale={2}
                        thousandSeparator=","
                        prefix={`${stationCurrency.symbol} `}
                        {...form.getInputProps('declared_card')}
                    />

                    <NumberInput
                        label={t('common.mobileMoney')}
                        placeholder="0.00"
                        min={0}
                        decimalScale={2}
                        thousandSeparator=","
                        prefix={`${stationCurrency.symbol} `}
                        {...form.getInputProps('declared_mobile_money')}
                    />

                    <NumberInput
                        label={t('shifts.closeDeclaration.debtorsCredit')}
                        placeholder="0.00"
                        min={0}
                        decimalScale={2}
                        thousandSeparator=","
                        prefix={`${stationCurrency.symbol} `}
                        {...form.getInputProps('declared_debtors')}
                    />

                    <Divider />

                    <Group justify="space-between">
                        <Text fw={600}>{t('shifts.closeDeclaration.declaredTotal')}</Text>
                        <Text fw={700} size="lg">
                            {stationCurrency.symbol} {(form.values.declared_total || 0).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}
                        </Text>
                    </Group>

                    <Button type="submit" fullWidth loading={isLoading}>
                        {t('shifts.closeDeclaration.submit')}
                    </Button>
                </Stack>
            </form>
        </Modal>
    );
}
