import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, type FormEvent } from 'react'
import {
  IconBuilding, IconCalendar, IconCheck, IconChevronDown, IconCoins, IconDatabase,
  IconFileDescription, IconId, IconMail, IconMapPin, IconPhone, IconShieldCheck,
  IconUser, IconUserEdit, IconUserPlus, IconX,
} from '@tabler/icons-react'
import { accountDetails } from '../accountHolders'
import { AccountsStore, generateId } from '../storage'
import type { AccountStatus, AccountType, FuelAccount } from '../types'

type Props = {
  account?: FuelAccount
  number: string
  currency: string
  onClose: () => void
  onSaved: (record: FuelAccount) => void
}

export function AccountForm({ account, number, currency, onClose, onSaved }: Props) {
  useUiLanguage();
  const [type, setType] = useState<AccountType>(account?.account_type ?? 'prepaid')
  const [status, setStatus] = useState<AccountStatus>(account?.status ?? 'active')
  const [error, setError] = useState('')
  const HeaderIcon = account ? IconUserEdit : IconUserPlus

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    try {
      const accounts = AccountsStore.list()
      if (account && accounts.find(a => a.id === account.id)?.updated_at !== account.updated_at)
        throw Error('This account has changed. Reopen the account to review its latest details.')
      const details = accountDetails(data, accounts, account)
      const now = new Date().toISOString()
      const record: FuelAccount = {
        ...account, ...details, id: account?.id ?? generateId('acc'),
        created_at: account?.created_at ?? now, updated_at: now,
      }
      if (account) AccountsStore.update(record)
      else AccountsStore.add(record)
      onSaved(record)
    } catch (err) {
      setError(err instanceof Error && err.constructor === Error ? err.message : 'Unable to save this account. Please check device storage.')
      if (err instanceof Error && err.message.includes('number')) form.querySelector<HTMLInputElement>('[name=account_number]')?.focus()
    }
  }

  return <form className="fh-form" aria-labelledby="fh-form-title" onSubmit={submit}
    onInput={() => setError('')} onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
    <header>
      <HeaderIcon aria-hidden="true"/>
      <div>
        <h2 id="fh-form-title">{account ? uiText('pos.accounts.editAccount') : uiText('pos.accounts.newAccount')}</h2>
        <p>{account ? uiText('ui.Update_customer_account_details') : uiText('ui.Create_a_new_customer_account')}</p>
      </div>
      <button type="button" aria-label={uiText('ui.Close_account_form')} onClick={onClose}><IconX/></button>
    </header>
    <div className="fh-fields">
      <section>
        <h3><IconFileDescription/>{uiText('ui.Account_Details')}</h3>
        <label>{uiText('debtors.general.accountNumber') + ' '}<b>*</b>
          <span><input name="account_number" defaultValue={account?.account_number ?? number} required/></span>
        </label>
        <label>{uiText('debtors.general.accountType') + ' '}<b>*</b>
          <span><IconDatabase/><select name="account_type" required value={type} onChange={e => setType(e.target.value as AccountType)}>
            <option value="prepaid">{uiText('pos.accounts.prepaid')}</option><option value="postpaid">{uiText('pos.accounts.postpaid')}</option>
          </select><IconChevronDown/></span>
        </label>
        <label className="fh-wide">{uiText('pos.accounts.accountName') + ' '}<b>*</b>
          <span><IconBuilding/><input name="account_name" placeholder={uiText('ui.e_g_Zambia_Breweries_PLC')} required defaultValue={account?.account_name}/></span>
        </label>
      </section>
      <section>
        <h3><IconUser/>{uiText('ui.Contact_Information')}</h3>
        <label>{uiText('pos.accounts.contactPerson')}<span><IconUser/><input name="contact_person" placeholder={uiText('ui.e_g_John_Mwanza')} defaultValue={account?.contact_person}/></span></label>
        <label>{uiText('settings.attendantsPanel.colPhone')}<span><IconPhone/><input name="phone" type="tel" placeholder="e.g. 0977 123 456" defaultValue={account?.phone}/></span></label>
        <label>{uiText('attendants.email')}<span><IconMail/><input name="email" type="email" placeholder={uiText('ui.e_g_name_company_com')} defaultValue={account?.email}/></span></label>
        <label>TPIN<span><IconId/><input name="tpin" placeholder="e.g. 1234567890" defaultValue={account?.tpin}/></span></label>
      </section>
      <section>
        <h3><IconDatabase/>{uiText('ui.Billing_Limits')}</h3>
        <label className="fh-wide">{uiText('pos.accounts.billingAddress')}<span><IconMapPin/><input name="billing_address" placeholder={uiText('ui.e_g_Plot_123_Lusaka')} defaultValue={account?.billing_address}/></span></label>
        {type === 'prepaid' ?
          <label key="balance">{account ? uiText('ui.Available_Balance') : uiText('debtors.enquiry.openingBalance')} ({currency})
            <span><IconCoins/><input name="current_balance" type="number" min="0" step="0.01" defaultValue={account?.current_balance ?? '0.00'}/></span>
          </label> :
          <label key="credit">{uiText('ui.Credit_Limit')}{currency})
            <span><IconCoins/><input name="credit_limit" type="number" min="0" step="0.01" defaultValue={account?.credit_limit ?? '0.00'}/></span>
          </label>}
        <label>{uiText('pos.accounts.billingCycle')}<span><IconCalendar/><select name="billing_cycle" defaultValue={account?.billing_cycle ?? 'monthly'}>
          <option value="weekly">{uiText('debtors.settingsTab.weekly')}</option><option value="monthly">{uiText('debtors.settingsTab.monthly')}</option>
        </select><IconChevronDown/></span></label>
      </section>
      <section>
        <h3><IconShieldCheck/>{uiText('settings.attendantsPanel.colStatus')}</h3>
        <label>{uiText('debtors.settingsTab.accountStatus')}<span><i className="fh-dot" data-tone={status}/><select name="status" value={status} onChange={e => setStatus(e.target.value as AccountStatus)}>
          <option value="active">{uiText('settings.attendantsPanel.tagActive')}</option><option value="suspended">{uiText('debtors.settingsTab.suspended')}</option><option value="closed">{uiText('forecourt.unitMaster.statusClosed')}</option>
        </select><IconChevronDown/></span></label>
        {type === 'postpaid' && <label>{uiText('pos.accounts.paymentTerms')}<span><IconCalendar/>
          <input name="payment_terms_days" type="number" step="1" min="0" defaultValue={account?.account_type === 'postpaid' ? account.payment_terms_days : 30}/>
        </span></label>}
      </section>
    </div>
    {error && <p className="fh-error" role="alert">{error}</p>}
    <footer>
      <button type="button" onClick={onClose}>{uiText('common.cancel')}</button>
      <button className="fh-primary" type="submit"><IconCheck/>{account ? uiText('settings.attendantsPanel.saveBtn') : uiText('pos.accounts.createAccount')}</button>
    </footer>
  </form>
}
