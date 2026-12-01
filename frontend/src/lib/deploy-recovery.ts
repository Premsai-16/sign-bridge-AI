/** Reload once for a stale page chunk, but never loop or discard in-progress edits. */
export function recoverDeployment(
  event: Event,
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  reload: () => void,
  hasUnsavedEdits: boolean,
  online: boolean,
  now = Date.now(),
): boolean {
  if (!online || hasUnsavedEdits) return false
  try {
    const previous = Number(storage.getItem('signbridge-deploy-reload'))
    if (previous && now - previous < 60_000) return false
    storage.setItem('signbridge-deploy-reload', String(now))
  } catch { return false }
  event.preventDefault()
  reload()
  return true
}
