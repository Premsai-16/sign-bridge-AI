import { supabase } from './supabase'

export async function cloudSavesFor(username: string) {
  if (!supabase || !username.startsWith('supabase:')) return null
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session || `supabase:${data.session.user.id}` !== username) {
    throw new Error('Please sign in again to load your saved preferences.')
  }
  const userId = data.session.user.id
  return {
    async load(): Promise<Record<string, string> | null> {
      const { data: row, error } = await supabase!.from('signbridge_account_saves').select('values').eq('user_id', userId).maybeSingle()
      if (error) throw new Error('Your saved preferences could not be loaded. Please retry; your saved data has not been replaced.')
      return row ? row.values as Record<string, string> : null
    },
    async patch(changes: Record<string, string | null>): Promise<void> {
      const { error } = await supabase!.rpc('signbridge_patch_saves', { changes })
      if (error) throw new Error('Your changes could not be saved. Check your connection and retry.')
    },
  }
}
