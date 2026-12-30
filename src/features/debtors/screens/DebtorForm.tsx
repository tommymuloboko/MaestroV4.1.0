import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, type FormEvent } from 'react'
import {
  IconCalendar, IconCheck, IconChevronDown, IconCoins, IconDatabase, IconFileDescription,
  IconMail, IconPhone, IconUser, IconUserEdit, IconUserPlus, IconX,
} from '@tabler/icons-react'
import type { Debtor } from '@/types/debtors'

type Props = {
  account?: Debtor
  number: string
  currency: string
  busy: boolean
  close: () => void
  save: (data: Partial<Debtor>) => Promise<void>
}

export function DebtorForm({ account, number, currency, busy, close, save }: Props) {
  useUiLanguage();
  const [status, setStatus] = useState<Debtor['accountStatus']>(account?.accountStatus ?? 'enabled')
  const [error, setError] = useState('')
  const TitleIcon = account ? IconUserEdit : IconUserPlus
  const contact = account?.contact1

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    try {
      await save({
        id: account?.id,
        accountNumber: field('accountNumber'), companyName: field('companyName'), accountStatus: status,
        contact1: { name: field('name'), cell: field('phone'), telephone: field('phone'), email: field('email'), fax: contact?.fax ?? '' },
        creditLimit: Number(field('creditLimit')),
        statementType: field('cycle') as Debtor['statementType'],
        ...(!account && {openingBalance: Number(field('openingBalance'))}),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save this debtor.')
    }
  }
  return <form aria-labelledby="ld-editor-title" className="fh-form" onSubmit={submit}
    onInput={() => setError('')} onKeyDown={e => { if (e.key === 'Escape' && !busy) close() }}>
    <header>
      <TitleIcon aria-hidden="true"/>
      <div><h2 id="ld-editor-title">{account ? uiText('ui.Edit_Account_Holder') : uiText('debtors.newAccount')}</h2>
        <p>{account ? uiText('ui.Update_this_legacy_debtor_account') : uiText('ui.Create_a_new_legacy_debtor_account')}</p>
      </div>
      <button type="button" aria-label={uiText('ui.Close_account_holder_form')} disabled={busy} onClick={close}><IconX/></button>
    </header>
    <div className="fh-fields">
      <section>
        <h3><IconFileDescription/>{uiText('ui.Account_Details')}</h3>
        <label>{uiText('debtors.general.accountNumber') + ' '}<b>*</b><span>
          <input name="accountNumber" defaultValue={account?.accountNumber ?? number} required/>
        </span></label>
        <label>{uiText('settings.attendantsPanel.colStatus') + ' '}<b>*</b><span>
          <i className="fh-dot" data-tone={status === 'enabled' ? 'active' : 'suspended'}/>
          <select name="status" value={status} onChange={e => setStatus(e.target.value as Debtor['accountStatus'])} required>
            <option value="enabled">{uiText('settings.attendantsPanel.tagActive')}</option><option value="suspended">{uiText('common.inactive')}</option>
            {account?.accountStatus === 'disabled' && <option value="disabled">{uiText('ui.Inactive_closed')}</option>}
          </select><IconChevronDown/>
        </span></label>
        <label className="fh-wide">{uiText('ui.Company_Surname') + ' '}<b>*</b><span>
          <input name="companyName" placeholder={uiText('ui.e_g_Zambia_Breweries_PLC')} defaultValue={account?.companyName} required/>
        </span></label>
      </section>
      <section>
        <h3><IconUser/>{uiText('ui.Contact_Information')}</h3>
        <label>{uiText('pos.accounts.contactPerson')}<span><IconUser/><input name="name" placeholder={uiText('ui.e_g_John_Mwanza')} defaultValue={contact?.name}/></span></label>
        <label>{uiText('settings.attendantsPanel.colPhone')}<span><IconPhone/><input name="phone" type="tel" placeholder="e.g. 0977 123 456" defaultValue={contact?.cell || contact?.telephone}/></span></label>
        <label className="fh-wide">{uiText('attendants.email')}<span><IconMail/><input name="email" type="email" placeholder={uiText('ui.e_g_john_company_com')} defaultValue={contact?.email}/></span></label>
      </section>
      <section>
        <h3><IconDatabase/>{uiText('ui.Account_Settings')}</h3>
        <label>{uiText('ui.Opening_Balance')}{currency})<span><IconCoins/>
          <input type="number" name="openingBalance" min="0" step="0.01" defaultValue={account?.openingBalance ?? '0.00'}
            readOnly={!!account} title={account ? uiText('ui.Opening_balance_is_set_when_creating_the_account') : undefined}/>
        </span></label>
        <label>{uiText('ui.Credit_Limit')}{currency})<span><IconCoins/>
          <input name="creditLimit" type="number" min="0" step="0.01" defaultValue={account?.creditLimit ?? '0.00'}/>
        </span></label>
        <label className="fh-wide">{uiText('pos.accounts.billingCycle')}<span><IconCalendar/>
          <select name="cycle" defaultValue={account?.statementType ?? 'monthly'}>
            <option value="monthly">{uiText('debtors.settingsTab.monthly')}</option><option value="weekly">{uiText('debtors.settingsTab.weekly')}</option><option value="on_request">{uiText('debtors.settingsTab.onRequest')}</option>
          </select><IconChevronDown/>
        </span></label>
      </section>
    </div>
    {error && <p className="fh-error" role="alert">{error}</p>}
    <footer>
      <button type="button" disabled={busy} onClick={close}>{uiText('common.cancel')}</button>
      <button type="submit" className="fh-primary" disabled={busy}><IconCheck/>{busy ? uiText('ui.Saving') : account ? uiText('settings.attendantsPanel.saveBtn') : uiText('ui.Create_Account_Holder')}</button>
    </footer>
  </form>
}
