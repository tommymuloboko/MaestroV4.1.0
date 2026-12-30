import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * SettingsTab - Account configuration, credit, POS options, statements.
 * Mirrors the Hipos "Settings" tab in Debtors Maintenance.
 */

import {
    Grid, TextInput, Select, NumberInput, Switch, Divider, Text, Paper, Stack, Checkbox,
} from '@mantine/core';
import type { Debtor } from '@/types/debtors';

interface Props {
    debtor: Debtor;
    onChange: (patch: Partial<Debtor>) => void;
    readOnly?: boolean;
}

export function SettingsTab({ debtor, onChange, readOnly }: Props) {
  useUiLanguage();
    return (
        <Grid gutter="xl">
            {/* ── Left column ── */}
            <Grid.Col span={{ base: 12, md: 6 }}>
                <Stack gap="md">
                    {/* Main Account */}
                    <Switch
                        label={uiText('debtors.settingsTab.mainAccount')}
                        checked={debtor.isMainAccount}
                        onChange={(e) => onChange({ isMainAccount: e.currentTarget.checked })}
                        disabled={readOnly}
                    />

                    {!debtor.isMainAccount && (
                        <>
                            <Select
                                label={uiText('debtors.settingsTab.mainAccountNo')}
                                data={[]}
                                value={debtor.mainAccountNo}
                                onChange={(v) => onChange({ mainAccountNo: v ?? '' })}
                                placeholder={uiText('ui.Select_main_account')}
                                readOnly={readOnly}
                            />
                            <TextInput
                                label={uiText('debtors.settingsTab.mainAccountName')}
                                value={debtor.mainAccountName}
                                onChange={(e) => onChange({ mainAccountName: e.currentTarget.value })}
                                readOnly={readOnly}
                            />
                        </>
                    )}

                    <Divider />

                    <Select
                        label={uiText('debtors.settingsTab.debtorCategory')}
                        data={[
                            { value: 'Corporate', label: 'Corporate' },
                            { value: 'Fleet', label: 'Fleet' },
                            { value: 'Government', label: 'Government' },
                            { value: 'Individual', label: 'Individual' },
                        ]}
                        value={debtor.debtorCategory}
                        onChange={(v) => onChange({ debtorCategory: v ?? '' })}
                        clearable
                        readOnly={readOnly}
                    />

                    <NumberInput
                        label={uiText('debtors.settingsTab.creditLimit')}
                        value={debtor.creditLimit}
                        onChange={(v) => onChange({ creditLimit: Number(v) || 0 })}
                        decimalScale={2}
                        fixedDecimalScale
                        thousandSeparator=","
                        prefix={`${stationCurrency.symbol} `}
                        readOnly={readOnly}
                    />

                    <Select
                        label={uiText('debtors.settingsTab.terms')}
                        data={['Cash', 'COD', '30 Days', '60 Days', '90 Days']}
                        value={debtor.termsOfPayment}
                        onChange={(v) => onChange({ termsOfPayment: (v as Debtor['termsOfPayment']) ?? 'Cash' })}
                        readOnly={readOnly}
                    />

                    <Divider />

                    {/* Statement */}
                    <Text fw={600} size="sm">{uiText('debtors.settingsTab.statement')}</Text>
                    <Select
                        label={uiText('common.type')}
                        data={[
                            { value: 'monthly', label: 'Monthly' },
                            { value: 'weekly', label: 'Weekly' },
                            { value: 'on_request', label: 'On Request' },
                        ]}
                        value={debtor.statementType}
                        onChange={(v) => onChange({ statementType: (v as Debtor['statementType']) ?? 'monthly' })}
                        readOnly={readOnly}
                    />

                    <Text size="sm" c="dimmed">{uiText('debtors.settingsTab.sendVia')}</Text>
                    <Switch
                        label={uiText('common.print')}
                        checked={debtor.sendViaPrint}
                        onChange={(e) => onChange({ sendViaPrint: e.currentTarget.checked })}
                        disabled={readOnly}
                    />
                    <Switch
                        label={uiText('debtors.general.email')}
                        checked={debtor.sendViaEmail}
                        onChange={(e) => onChange({ sendViaEmail: e.currentTarget.checked })}
                        disabled={readOnly}
                    />
                </Stack>
            </Grid.Col>

            {/* ── Right column ── */}
            <Grid.Col span={{ base: 12, md: 6 }}>
                <Stack gap="md">
                    {/* Overdue */}
                    <Paper p="md" withBorder radius="md">
                        <Text fw={600} size="sm" mb="sm">{uiText('debtors.settingsTab.overdueAccounts')}</Text>
                        <Checkbox
                            label={uiText('debtors.settingsTab.chargeInterest')}
                            checked={debtor.chargeInterest}
                            onChange={(e) => onChange({ chargeInterest: e.currentTarget.checked })}
                            disabled={readOnly}
                        />
                    </Paper>

                    {/* Point of Sale */}
                    <Paper p="md" withBorder radius="md">
                        <Text fw={600} size="sm" mb="sm">{uiText('nav.pos')}</Text>
                        <Stack gap="xs">
                            <Checkbox
                                label={uiText('debtors.settingsTab.enterOrderNo')}
                                checked={debtor.enterOrderNumber}
                                onChange={(e) => onChange({ enterOrderNumber: e.currentTarget.checked })}
                                disabled={readOnly}
                            />
                            <Checkbox
                                label={uiText('debtors.settingsTab.enterOdometer')}
                                checked={debtor.enterOdometer}
                                onChange={(e) => onChange({ enterOdometer: e.currentTarget.checked })}
                                disabled={readOnly}
                            />
                            <Checkbox
                                label={uiText('debtors.settingsTab.enterRegionCode')}
                                checked={debtor.enterRegionCode}
                                onChange={(e) => onChange({ enterRegionCode: e.currentTarget.checked })}
                                disabled={readOnly}
                            />
                        </Stack>
                    </Paper>

                    {/* Print Balance */}
                    <Select
                        label={uiText('debtors.settingsTab.printBalance')}
                        data={[
                            { value: 'system_default', label: 'Use System Default' },
                            { value: 'main_balance_only', label: 'Main Balance Only' },
                            { value: 'all_balances', label: 'All Balances' },
                            { value: 'none', label: 'None' },
                        ]}
                        value={debtor.printBalance}
                        onChange={(v) => onChange({ printBalance: v ?? 'system_default' })}
                        readOnly={readOnly}
                    />

                    {/* Account Status */}
                    <Select
                        label={uiText('debtors.settingsTab.accountStatus')}
                        data={[
                            { value: 'enabled', label: 'Enabled' },
                            { value: 'disabled', label: 'Disabled' },
                            { value: 'suspended', label: 'Suspended' },
                        ]}
                        value={debtor.accountStatus}
                        onChange={(v) => onChange({ accountStatus: (v as Debtor['accountStatus']) ?? 'enabled' })}
                        readOnly={readOnly}
                    />
                </Stack>
            </Grid.Col>
        </Grid>
    );
}
