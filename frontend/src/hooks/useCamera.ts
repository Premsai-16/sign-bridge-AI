import { accountStorage } from '../lib/account'
import { useCallback, useRef, useState, useEffect } from 'react'

export interface CameraState {
  isActive: boolean
  isLoading: boolean
  error: string | null
  stream: MediaStream | null
}

export function useCamera() {
  const [state, setState] = useState<CameraState>({
    isActive: false,
    isLoading: false,
    error: null,
    stream: null,
  })
  const videoRef = useRef<HTMLVideoElement>(null)
  const requestRef = useRef(0)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    const video = videoRef.current
    const stream = state.stream
    if (!video) return
    video.srcObject = stream
    if (!stream) return
    void video.play().catch(() => {
      if (streamRef.current !== stream) return
      stream.getTracks().forEach(track => { track.onended = null; track.stop() })
      streamRef.current = null
      setState(current => ({
        ...current,
        isActive: false,
        stream: null,
        error: 'The camera opened, but the video preview could not start. Check browser permissions and try again.',
      }))
    })
  }, [state.stream])

  const start = useCallback(async (facingMode: 'user' | 'environment' = 'user'): Promise<boolean> => {
    const request = ++requestRef.current
    streamRef.current?.getTracks().forEach(track => { track.onended = null; track.stop() })
    streamRef.current = null
    setState({ isActive: false, isLoading: true, error: null, stream: null })

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is unavailable. Open this site on localhost or use HTTPS in a supported browser.')
      }

      const quality = accountStorage.getItem('signbridge-camera-quality') || (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches ? '480p' : '720p')
      const dimensions = quality === '1080p' ? [1920, 1080] : quality === '480p' ? [854, 480] : [1280, 720]
      const requestState = { timedOut: false }
      const permission = { timer: undefined as ReturnType<typeof setTimeout> | undefined }
      const pendingStream = navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: dimensions[0] },
          height: { ideal: dimensions[1] },
          facingMode: { ideal: facingMode },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      }).then(stream => {
        if (requestState.timedOut) stream.getTracks().forEach(track => track.stop())
        return stream
      })
      const stream = await Promise.race([pendingStream, new Promise<never>((_, reject) => {
        permission.timer = setTimeout(() => { requestState.timedOut = true; reject(new Error('Camera permission is still pending. Allow camera access in your browser, then try again.')) }, 20000)
      })]).finally(() => clearTimeout(permission.timer))

      if (request !== requestRef.current) { stream.getTracks().forEach(track => track.stop()); return false }
      streamRef.current = stream
      stream.getVideoTracks().forEach(track => { track.onended = () => {
        if (streamRef.current !== stream) return
        streamRef.current = null
        setState({ isActive: false, isLoading: false, stream: null, error: 'Camera disconnected. Reconnect it and start the camera again.' })
      } })

      setState({
        isActive: true,
        isLoading: false,
        error: null,
        stream,
      })
      return true
    } catch (err) {
      if (request !== requestRef.current) return false
      setState({
        isActive: false,
        isLoading: false,
        error: err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings and try again.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No camera was found. Connect a camera and try again.'
            : err instanceof DOMException && (err.name === 'NotReadableError' || err.name === 'AbortError')
              ? 'The camera is busy or could not start. Close other camera apps or tabs, then try again.'
              : err instanceof Error ? err.message : 'Camera access failed. Please try again.',
        stream: null,
      })
      return false
    }
  }, [])

  const stop = useCallback(() => {
    requestRef.current += 1
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setState({
      isActive: false,
      isLoading: false,
      error: null,
      stream: null,
    })
  }, [])

  useEffect(() => {
    return () => {
      stop()
    }
  }, [stop])

  return {
    ...state,
    videoRef,
    start,
    stop,
  }
}
