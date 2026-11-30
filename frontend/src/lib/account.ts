import { supabase } from './supabase'
export interface Account { access_token: string; username: string; role: 'user' | 'owner' }
const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export function getAccount(): Account | null { try { return JSON.parse(sessionStorage.getItem('signbridge-account') || 'null') } catch { return null } }
let renewal: Promise<void> | null = null
async function renewAccountSession() {
  if (renewal) return renewal
  const previous = getAccount()
  renewal = (async () => {
    if (!supabase || previous?.role !== 'user') throw new Error('Please sign in again.')
    const {data, error} = await supabase.auth.getSession()
    if (error || !data.session) throw new Error('Your verification has expired. Please sign in again.')
    const response = await fetch(`${base}/api/v1/account/supabase`, {
      method: 'POST', signal: AbortSignal.timeout(65000),
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({access_token:data.session.access_token}),
    })
    const refreshed = await response.json()
    if (!response.ok) throw new Error(typeof refreshed.detail === 'string' ? refreshed.detail : 'Could not restore your account. Retry shortly.')
    if (refreshed.username !== previous.username || refreshed.role !== 'user') throw new Error('Account identity changed. Please sign in again.')
    sessionStorage.setItem('signbridge-account',JSON.stringify(refreshed))
  })().finally(() => { renewal = null })
  return renewal
}
export async function accountRequest(path: string, init: RequestInit = {}) {
  const send = () => {
    const account = getAccount()
    return fetch(`${base}/api/v1/account${path}`, { ...init, signal: init.signal || AbortSignal.timeout(65000), headers: { 'Content-Type': 'application/json', ...(account ? {Authorization: `Bearer ${account.access_token}`} : {}), ...init.headers } })
  }
  let response = await send()
  if (response.status === 401 && getAccount()?.role === 'user' && !['/supabase','/login','/logout'].includes(path)) {
    await renewAccountSession()
    response = await send()
  }
  const data = await response.json().catch(() => null)
  if (!data) throw new Error(response.ok ? 'The server returned an unreadable response. Please retry.' : 'Unable to reach your account. Check the connection and retry.')
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Please check your account details.')
  return data
}
let values: Record<string,string> = {}
let pending: Record<string,string | null> = {}
let timer: ReturnType<typeof setTimeout> | undefined
let saving = false
export let saveStatus = 'Saved to your account'
const report = (message: string) => { saveStatus = message; window.dispatchEvent(new Event('account-save-status')) }
export async function loadAccountSaves() { values = await accountRequest('/saves'); pending = {}; document.documentElement.classList.toggle('dark',values['signbridge-theme'] === 'dark'); document.documentElement.classList.toggle('high-contrast',values['signbridge-high-contrast'] === 'true'); document.documentElement.classList.toggle('large-text',values['signbridge-large-text'] === 'true'); document.documentElement.classList.toggle('reduce-motion',values['signbridge-reduced-motion'] === 'true') }
export async function flushAccountSaves(): Promise<boolean> {
  if (saving) return false
  if (!Object.keys(pending).length) return true
  saving = true
  const changes = pending; pending = {}
  try { await accountRequest('/saves', {method:'PATCH',body:JSON.stringify({values:changes})}); report(Object.keys(pending).length ? 'Saving…' : 'Saved to your account'); return !Object.keys(pending).length }
  catch { pending = {...changes,...pending}; report('Changes not saved. Retry before signing out.'); return false }
  finally { saving = false; if (Object.keys(pending).length) timer = setTimeout(() => void flushAccountSaves(), 5000) }
}
export const accountStorage = {
  getItem(key: string): string | null { return values[key] ?? null },
  setItem(key: string, value: string) { values[key] = value; pending[key] = value; report('Saving…'); clearTimeout(timer); timer = setTimeout(() => void flushAccountSaves(), 500) },
  removeItem(key: string) { delete values[key]; pending[key] = null; report('Saving…'); clearTimeout(timer); timer = setTimeout(() => void flushAccountSaves(), 500) },
}
export async function signOut() {
  if (!await flushAccountSaves()) throw new Error('Wait for your changes to save, then try again.')
  if (supabase) await supabase.auth.signOut()
  await accountRequest('/logout',{method:'POST'})
  sessionStorage.removeItem('signbridge-account'); sessionStorage.removeItem('signbridge-owner-session'); values = {}; pending = {}; clearTimeout(timer)
  window.location.assign('/login')
}

window.addEventListener('online', () => { if (Object.keys(pending).length) void flushAccountSaves() })

window.addEventListener('beforeunload', event => { if(saving || Object.keys(pending).length) { event.preventDefault(); event.returnValue = ''; } })
