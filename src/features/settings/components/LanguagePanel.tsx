import { uiText } from '@/lib/i18n';
import {useState} from 'react'
import {Alert, Button, SimpleGrid, Stack, Text} from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import {LANGUAGE_OPTIONS,setProfileLanguage,useUiLanguage} from '@/lib/i18n'

export function LanguagePanel(){
  const language=useUiLanguage()
  const [failed,setFailed]=useState(false)
  return <Stack gap="sm">
    <Text size="sm">{uiText('ui.Your_language_is_saved_with_your_profile_on_this_device_All_lang')}</Text>
    <SimpleGrid cols={{base:1,xs:2,md:3}} spacing="xs">
      {LANGUAGE_OPTIONS.map(({value,nativeLabel})=>
        <Button key={value} data-lang={value} lang={value} aria-pressed={value===language}
          justify="space-between" variant={value===language?'filled':'default'}
          rightSection={language===value?<IconCheck size={16}/>:null}
          onClick={()=>setFailed(!setProfileLanguage(value))}><bdi>{nativeLabel}</bdi></Button>)}
    </SimpleGrid>
    {failed&&<Alert color="red">{uiText('ui.Unable_to_save_language_on_this_device')}</Alert>}
  </Stack>
}
