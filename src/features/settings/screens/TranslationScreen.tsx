import { useState } from 'react'
import { Alert, Badge, Button, FileButton, Group, NativeSelect, Pagination, Paper, Stack, Text, Textarea, TextInput, Title } from '@mantine/core'
import { IconLanguage, IconSearch } from '@tabler/icons-react'
import { useAccess } from '@/features/access/useAccess'
import { LANGUAGE_OPTIONS, overrides, reviewChanges, reviewFile, saveTranslation, uiLabel, uiText, useUiLanguage, type SupportedLanguage } from '@/lib/i18n'
import { catalogs, english, languageCode, validTranslation } from '@/lib/catalog'

const keys=Object.keys(english).sort()
const size=12

function TranslationFiles({code,matches,onDone}:{code:SupportedLanguage,matches:string[],onDone:()=>void}){
  const [review,setReview]=useState<ReturnType<typeof reviewChanges>>()
  const [note,setNote]=useState('')
  const [loading,setLoading]=useState(false)
  function download(){
    const url=URL.createObjectURL(new Blob([reviewFile(code,matches)],{type:'application/json;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=url
    link.download='maestro-'+code+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  async function read(file:File|null){
    if(!file)return
    setLoading(true)
    setNote('')
    try{
      if(file.size>5*1024*1024)throw Error('size')
      const items=reviewChanges(code,await file.text())
      if(items.count)setReview(items)
      else setNote('No changes')
    }catch{setNote('Check the file, language and placeholders.')}
    finally{setLoading(false)}
  }
  return <Group mt="sm" gap="xs">
    <Button size="xs" variant="default" disabled={!matches.length} onClick={download}>{uiLabel('Export')} JSON ({matches.length})</Button>
    <FileButton accept=".json,application/json" onChange={read}>
      {props=><Button size="xs" variant="default" disabled={!!review||loading} {...props}>{uiLabel('Import')} JSON</Button>}
    </FileButton>
    {review&&<>
      <Button size="xs" color="pink" onClick={()=>{
        const saved=review.apply()
        setReview(undefined)
        setNote(saved?'Translation saved.':'Unable to save translation.')
        if(saved)onDone()
      }}>{uiLabel('Apply')} ({review.count})</Button>
      <Button size="xs" variant="subtle" onClick={()=>setReview(undefined)}>{uiLabel('Cancel')}</Button>
    </>}
    {note&&<Text role="status" size="sm">{uiLabel(note)}</Text>}
  </Group>
}

export function TranslationScreen(){
  useUiLanguage();
  const {session,can}=useAccess()
  if(!session.data?.administrator || !can('settings.stations')) return <Alert color="red">{uiText('ui.Administrator_access_required')}</Alert>
  return <TranslationEditor/>
}

function TranslationEditor(){
  const language=useUiLanguage()
  const [code,choose]=useState<SupportedLanguage>(()=>languageCode(language))
  const [search,find]=useState('')
  const [filter,show]=useState('all')
  const [page,go]=useState(1)
  const [key,select]=useState('')
  const [draft,edit]=useState('')
  const [notice,notify]=useState<'saved'|'error'|''>('')
  const local=overrides(code)
  const pack=catalogs[code]
  const matches=keys.filter(k=>(filter==='all'||(filter==='edited'?!!local[k]:!local[k]&&!pack[k]))
    && [english[k],k,local[k],pack[k]].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())))
  const current=Math.min(page,Math.max(1,Math.ceil(matches.length/size)))
  const missing=keys.filter(k=>!local[k]&&!pack[k]).length
  function open(k:string){
    select(k)
    edit(local[k]??pack[k]??'')
    notify('')
  }
  function save(value:string|null){
    if(!saveTranslation(code,key,value)){notify('error');return}
    edit(value?.trim()??pack[key]??'')
    notify('saved')
  }
  return <Stack p="md" gap="md" className="translation-page">
    <Group><IconLanguage size={36} color="var(--mantine-color-pink-7)"/>
      <div><Title order={2}>{uiText('ui.Translation_Management')}</Title>
        <Text size="sm" c="dimmed">{uiText('ui.Changes_apply_to_this_station_on_this_device_Missing_translation')}</Text></div>
    </Group>
    <Paper withBorder p="md" radius="md">
      <Group align="end">
        <NativeSelect label={uiText('term.Target_language')} value={code} onChange={e=>{choose(languageCode(e.target.value));open('');go(1)}}
          data={LANGUAGE_OPTIONS.map(({value,nativeLabel})=>({value,label:nativeLabel}))}/>
        <TextInput flex={1} miw={180} leftSection={<IconSearch size={16}/>} label={uiText('common.search')} value={search}
          onChange={e=>{find(e.target.value);go(1)}}/>
        <NativeSelect label={uiText('settings.attendantsPanel.colStatus')} value={filter} onChange={e=>{show(e.target.value);go(1)}}>
          <option value="all">{uiText('rfidTransactions.all')}</option><option value="missing">{uiText('ui.Missing')}</option><option value="edited">{uiText('ui.Edited')}</option>
        </NativeSelect>
        <Badge color={missing?'orange':'green'} variant="light" size="lg">{missing} / {keys.length} <span>{uiText('ui.Missing')}</span></Badge>
      </Group>
      <TranslationFiles key={code} code={code} matches={matches} onDone={()=>open('')}/>
    </Paper>
    <div className="translation-grid">
      <Paper withBorder radius="md" p="sm">
        {matches.slice((current-1)*size,current*size).map(k=>
          <button className="translation-row" key={k} type="button" onClick={()=>open(k)} aria-pressed={k===key}>
            <span dir="ltr">{english[k]}<small>{k}</small></span>
            <bdi lang={code}>{local[k]??pack[k]??'—'}</bdi>
          </button>)}
        {!matches.length&&<Text p="md">{uiText('ui.No_results')}</Text>}
        <Pagination mt="sm" size="sm" total={Math.ceil(matches.length/size)} value={current} onChange={go}/>
      </Paper>
      <Paper withBorder radius="md" p="md">
        {!key?<Text c="dimmed">{uiText('ui.Select_a_translation_to_edit')}</Text>:<Stack gap="sm">
          <Text size="xs" dir="ltr" c="dimmed">{key}</Text>
          <Text dir="ltr" lang="en" fw={600}>{english[key]}</Text>
          <Textarea label={LANGUAGE_OPTIONS.find(o=>o.value===code)?.nativeLabel} autosize minRows={4}
            value={draft} lang={code} dir={code==='ar'?'rtl':'ltr'} onChange={e=>{edit(e.target.value);notify('')}}
            error={draft&&!validTranslation(english[key],draft)?<span>{uiText('ui.Use_plain_text_and_keep_all_placeholders_unchanged')}</span>:null}/>
          <Group justify="space-between">
            <Button variant="default" disabled={!local[key]} onClick={()=>save(null)}>{uiText('common.reset')}</Button>
            <Button color="pink" disabled={!validTranslation(english[key],draft)} onClick={()=>save(draft)}>{uiText('common.save')}</Button>
          </Group>
          {notice==='saved'&&<Alert color="green">{uiText('ui.Translation_saved')}</Alert>}
          {notice==='error'&&<Alert color="red">{uiText('ui.Unable_to_save_translation')}</Alert>}
        </Stack>}
      </Paper>
    </div>
  </Stack>
}
