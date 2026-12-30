import { uiText } from '@/lib/i18n';
import { useState } from 'react'
import { Button, Group, Modal, Stack, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconLink, IconSettings, IconTrash } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { type useEnrollmentReader, useRegisterReader, useRemoveReader, useTestReader } from '../api/enrollment.hooks'

function ReaderIllustration() {
  return <svg className="te-device" viewBox="0 0 128 92" aria-hidden="true">
    <defs>
      <linearGradient id="te-rim" x2=".6" y2="1">
        <stop stopColor="#979797"/><stop offset=".4" stopColor="#69696c"/><stop offset="1" stopColor="#545457"/>
      </linearGradient>
      <linearGradient id="te-face" x2="1" y2=".35">
        <stop stopColor="#29292b"/><stop offset=".6" stopColor="#434345"/><stop offset="1" stopColor="#303032"/>
      </linearGradient>
    </defs>
    <path fill="#262629" d="M12 67 25 17Q26 5 38 5h66q13 0 12 13l-5 57q-1 12-13 12H24Q9 86 12 67"/>
    <path fill="url(#te-rim)" stroke="#555" d="M12 63 25 15Q27 4 38 4h67q12 0 11 12l-6 52q-1 10-13 10H24Q9 78 12 63"/>
    <path fill="url(#te-face)" stroke="#888" d="M19 62 31 17q1-7 9-7h63q7 0 6 8l-5 45q-1 9-10 9H28q-11 0-9-10"/>
    <g transform="translate(67 37) skewX(-9)" fill="none" stroke="#eee" strokeWidth="1.9" strokeLinecap="round">
      <path d="M-21 -13Q-32 0-21 13M-15-10Q-24 0-15 10M-9-6Q-14 0-9 6M21-13Q32 0 21 13M15-10Q24 0 15 10M9-6Q14 0 9 6"/>
      <ellipse rx="5" ry="3.6"/><path d="M-2 0h4"/>
      <text textAnchor="middle" y="23" stroke="none" fill="white" fontFamily="Arial" fontWeight="700" fontSize="10" letterSpacing="1">RFID</text>
    </g>
    <rect x="52" y="80" width="16" height="2" rx="1" fill="#151517"/>
  </svg>
}

export function EnrollmentReader({ manage, demo, query }: { manage: boolean, demo: boolean, query: ReturnType<typeof useEnrollmentReader> }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const reader = query.data?.reader
  const test = useTestReader()
  const save = useRegisterReader()
  const remove = useRemoveReader()
  const busy = test.isPending || save.isPending || remove.isPending
  const [dialog, setDialog] = useState<'settings' | 'remove' | null>(null)
  const [name, setName] = useState('')
  const [ip, setIp] = useState('')
  const [port, setPort] = useState('8080')
  const fixedAddress = !!reader && !demo
  const settings = t('enrollment.readerSettings', 'Reader Settings')
  const removeTitle = t('enrollment.removeReader')
  const testTitle = t('enrollment.testConnection')
  const addTitle = t('enrollment.registerReader')
  const connected = !query.isError && reader?.connected
  const status = query.isError ? 'Unavailable' : query.isLoading ? 'Checking…' : !reader ?
    t('enrollment.notRegistered') : connected ? t('enrollment.connected') : t('enrollment.disconnected')

  function openSettings() {
    setName(reader?.reader_name || t('enrollment.enrollmentReader'))
    setIp(reader?.ip_address || '')
    setPort(String(reader?.port || 8080))
    setDialog('settings')
  }

  async function act(kind: 'test' | 'remove' | 'save') {
    const endpoint = dialog === 'settings' ? { ip_address: ip.trim(), port: Number(port) }
      : { ip_address: reader?.ip_address || '', port: reader?.port }
    try {
      if (kind === 'test') {
        const result = await test.mutateAsync(endpoint)
        if (!result.success) throw Error(result.error || 'Could not connect to this reader.')
        void query.refetch()
      } else {
        if (kind === 'remove') await remove.mutateAsync()
        else await save.mutateAsync({ ...endpoint, reader_name: name.trim(), device_address: reader?.device_address ?? 0 })
        void client.invalidateQueries({ queryKey: ['enrollment', 'pending'] })
        setDialog(null)
      }
      notifications.show({ color: 'green', message: kind === 'test' ? demo ? uiText('ui.Demo_reader_responded') : uiText('ui.Connection_successful')
        : kind === 'save' ? uiText('ui.Enrollment_reader_saved') : uiText('ui.Enrollment_reader_removed') })
    } catch (error) {
      notifications.show({ color: 'red', message: error instanceof Error ? error.message : uiText('ui.Reader_operation_failed') })
    }
  }

  const endpointValid = (!!ip.trim() || demo) && Number.isInteger(+port) && +port > 0 && +port <= 65535
  return <section className="te-panel te-reader">
    <h2>{t('enrollment.enrollmentReader')}</h2>
    <div className="te-reader-body">
      <div className="te-illustration"><ReaderIllustration/></div>
      <dl>
        <dt>{t('enrollment.readerName')}</dt><dd>{reader?.reader_name || '—'}</dd>
        <dt>{t('enrollment.ipAddress')}</dt><dd>{reader?.ip_address || '—'}</dd>
        <dt>{t('common.status', 'Status')}</dt>
        <dd><span className={'te-badge te-connection ' + (connected ? 'is-green' : 'is-amber')}>{status.toLowerCase()}</span></dd>
      </dl>
      <div className="te-buttons">
        {reader && <>
          <button className="te-button te-outline" disabled={busy} onClick={() => act('test')}>
            <IconLink/>{test.isPending ? uiText('ui.Testing') : testTitle}
          </button>
          <button className="te-button" disabled={busy || !manage} onClick={() => setDialog('remove')}>
            <IconTrash className="te-accent"/>{removeTitle}
          </button>
        </>}
        <button className="te-button" disabled={!manage || busy || !query.isSuccess} onClick={openSettings}>
          <IconSettings/>{reader ? settings : addTitle}
        </button>
        {query.isError && <button className="te-button" onClick={() => query.refetch()}>{uiText('common.retry')}</button>}
      </div>
    </div>
    <Modal opened={!!dialog} centered onClose={() => !busy && setDialog(null)}
      title={dialog === 'remove' ? removeTitle : reader ? settings : addTitle}>
      {dialog === 'remove' ? <Stack>
        <div>{uiText('forecourt.priceScheduler.remove') + ' '}{reader?.reader_name}{' ' + uiText('ui.from_this_station_Existing_tags_will_stay_registered')}</div>
        <Group justify="flex-end">
          <Button variant="default" disabled={busy} onClick={() => setDialog(null)}>{uiText('common.cancel')}</Button>
          <Button color="red" loading={remove.isPending} onClick={() => act('remove')}>{removeTitle}</Button>
        </Group>
      </Stack> : <form onSubmit={e => { e.preventDefault(); if (name.trim() && endpointValid && !busy) void act('save') }}>
        <Stack>
          <TextInput required label={t('enrollment.readerName')} value={name} onChange={e => setName(e.target.value)}/>
          <TextInput required={!demo} label={t('enrollment.ipAddress')} readOnly={fixedAddress} value={ip}
            placeholder={demo ? uiText('ui.Simulated_reader') : t('enrollment.ipAddressPlaceholder')} onChange={e => setIp(e.target.value)}/>
          <TextInput required type="number" min={1} max={65535} label={t('enrollment.port')} readOnly={fixedAddress}
            value={port} onChange={e => setPort(e.target.value)}/>
          {fixedAddress && <small>{uiText('ui.To_change_the_IP_address_or_port_remove_this_reader_and_register')}</small>}
          <Group justify="space-between">
            <Button variant="default" disabled={busy || !endpointValid} onClick={() => act('test')}>{testTitle}</Button>
            <Button color="pink.7" type="submit" disabled={busy || !name.trim() || !endpointValid}>{reader ? uiText('settings.attendantsPanel.saveBtn') : addTitle}</Button>
          </Group>
        </Stack>
      </form>}
    </Modal>
  </section>
}
