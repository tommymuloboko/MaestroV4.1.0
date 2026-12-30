import { useState } from 'react'
import { Alert, Button, Group, Modal, Tabs } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { IconCar, IconDiscount, IconReceipt, IconSettings, IconSteeringWheel, IconUser } from '@tabler/icons-react'
import type { Debtor } from '@/types/debtors'
import { GeneralTab } from '../components/GeneralTab'
import { SettingsTab } from '../components/SettingsTab'
import { DiscountTab } from '../components/DiscountTab'
import { VehiclesTab } from '../components/VehiclesTab'
import { DriversTab } from '../components/DriversTab'
import { TransactionEnquiryTab } from '../components/TransactionEnquiryTab'

type Props = {
  account: Debtor
  readOnly: boolean
  busy: boolean
  close: () => void
  save: (data: Partial<Debtor>) => Promise<void>
}

export function DebtorDetails({ account, readOnly, busy, close, save }: Props) {
  const { t } = useTranslation()
  const [changes, setChanges] = useState<Partial<Debtor>>({})
  const [error, setError] = useState('')
  const debtor = { ...account, ...changes }
  const fields = {
    debtor, readOnly,
    onChange: (patch: Partial<Debtor>) => { setChanges(previous => ({ ...previous, ...patch })); setError('') },
  }
  const submit = async () => {
    try { await save(debtor) }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to update account.') }
  }
  return <Modal opened onClose={busy ? () => {} : close} size="min(1120px, 95vw)" centered
    title={<strong>{account.accountNumber} · {account.companyName}</strong>}>
    <Tabs defaultValue="general" keepMounted={false}>
      <Tabs.List mb="md">
        <Tabs.Tab value="general" leftSection={<IconUser size={16}/>}>{t('debtors.tabGeneral')}</Tabs.Tab>
        <Tabs.Tab value="settings" leftSection={<IconSettings size={16}/>}>{t('debtors.tabSettings')}</Tabs.Tab>
        <Tabs.Tab value="discount" leftSection={<IconDiscount size={16}/>}>{t('debtors.tabDiscount')}</Tabs.Tab>
        <Tabs.Tab value="vehicles" leftSection={<IconCar size={16}/>}>{t('debtors.tabVehicles')}</Tabs.Tab>
        <Tabs.Tab value="drivers" leftSection={<IconSteeringWheel size={16}/>}>{t('debtors.tabDrivers')}</Tabs.Tab>
        <Tabs.Tab value="enquiry" leftSection={<IconReceipt size={16}/>}>{t('debtors.tabEnquiry')}</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="general"><GeneralTab {...fields}/></Tabs.Panel>
      <Tabs.Panel value="settings"><SettingsTab {...fields}/></Tabs.Panel>
      <Tabs.Panel value="discount"><DiscountTab {...fields}/></Tabs.Panel>
      <Tabs.Panel value="vehicles"><fieldset className="ld-related" disabled={readOnly}><VehiclesTab debtorId={debtor.id}/></fieldset></Tabs.Panel>
      <Tabs.Panel value="drivers"><fieldset className="ld-related" disabled={readOnly}><DriversTab debtorId={debtor.id}/></fieldset></Tabs.Panel>
      <Tabs.Panel value="enquiry"><TransactionEnquiryTab debtor={account}/></Tabs.Panel>
    </Tabs>
    {error && <Alert color="red" role="alert">{error}</Alert>}
    <Group justify="flex-end" mt="md">
      <Button variant="default" onClick={close} disabled={busy}>{t('common.close')}</Button>
      {!readOnly && Object.keys(changes).length > 0 &&
        <Button loading={busy} onClick={submit}>{t('debtors.saveChanges')}</Button>}
    </Group>
  </Modal>
}
