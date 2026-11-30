/** AbortController-based deadlines also work on browsers without AbortSignal.timeout. */
export async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 25000): Promise<Response> {
  const controller = new AbortController()
  const forwardAbort = () => controller.abort()
  if (init.signal?.aborted) controller.abort()
  else init.signal?.addEventListener('abort', forwardAbort, {once: true})
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try { return await fetch(input, {...init, signal: controller.signal}) }
  finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', forwardAbort)
  }
}
