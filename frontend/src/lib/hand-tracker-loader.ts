import type { HandLandmarker } from '@mediapipe/tasks-vision'
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
const MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const MODEL_LOCAL = '/models/hand_landmarker.task?v=1'
const CACHE = 'signbridge-runtime-v1'

async function download(url: string, timeoutMs = 20000): Promise<Uint8Array> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'force-cache' })
    if (!response.ok) throw new Error(`Tracking asset download failed (${response.status}).`)
    return new Uint8Array(await response.arrayBuffer())
  } finally { clearTimeout(timer) }
}

async function modelBytes(): Promise<Uint8Array> {
  // Cache Storage also works before the service worker controls this page.
  let cache: Cache | undefined
  try {
    cache = await caches.open(CACHE)
    const saved = await cache.match(MODEL_CDN)
    if (saved) return new Uint8Array(await saved.arrayBuffer())
  } catch { /* Browsers may disable persistent cache; memory caching still works. */ }
  const bytes = await download(MODEL_CDN).catch(() => download(MODEL_LOCAL, 60000))
  try { await cache?.put(MODEL_CDN, new Response(bytes.slice().buffer)) } catch { /* Storage quota must not block signing. */ }
  return bytes
}

async function prepareAssets() {
  const [vision, model] = await Promise.all([
    import('@mediapipe/tasks-vision').then(async vision => {
      // Warm the selected WASM binary concurrently with the model, not afterwards.
      let fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN)
      try { await download(fileset.wasmBinaryPath) }
      catch {
        fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm')
        await download(fileset.wasmBinaryPath, 60000)
      }
      return { vision, fileset }
    }),
    modelBytes(),
  ])
  return { ...vision, model }
}
let assets: ReturnType<typeof prepareAssets> | null = null
export function warmHandTrackingAssets() {
  assets ||= prepareAssets().catch(error => { assets = null; throw error })
  return assets
}

export async function createHandTracker(): Promise<HandLandmarker> {
  const { vision, fileset, model } = await warmHandTrackingAssets()
  const options = { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.55 } as const
  const create = (files: typeof fileset, delegate: 'GPU' | 'CPU') => vision.HandLandmarker.createFromOptions(files, {
    ...options, baseOptions: { modelAssetBuffer: model, delegate },
  })
  try { return await create(fileset, 'GPU') }
  catch {
    try { return await create(fileset, 'CPU') }
    catch {
      // CSP, extensions or restricted networks may block CDN scripts even when fetch succeeds.
      const local = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm')
      return create(local, 'GPU').catch(() => create(local, 'CPU'))
    }
  }
}

// These routes have one active camera. Retain its engine briefly across route changes,
// and deduplicate React StrictMode setup so it cannot compile two engines at once.
type TrackerEntry = { ready: Promise<HandLandmarker>; users: number; timer?: ReturnType<typeof setTimeout> }
let retained: TrackerEntry | null = null
export function acquireHandTracker() {
  if (!retained) {
    const entry: TrackerEntry = { ready: createHandTracker(), users: 0 }
    retained = entry
    void entry.ready.catch(() => { if (retained === entry) retained = null })
  }
  const entry = retained
  clearTimeout(entry.timer)
  entry.users += 1
  let released = false
  return { ready: entry.ready, release() {
    if (released) return
    released = true
    entry.users -= 1
    if (entry.users === 0) entry.timer = setTimeout(() => {
      if (entry.users) return
      if (retained === entry) retained = null
      void entry.ready.then(detector => detector.close()).catch(() => {})
    }, 90000)
  } }
}
