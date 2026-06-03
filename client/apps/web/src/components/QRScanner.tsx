import React, { useEffect, useRef, useState } from "react"
import { useAppStore } from "../store/useAppStore"
import { useSession } from "../hooks/useSession"
import { useTTS } from "../hooks/useTTS"
import jsQR from "jsqr"
import { X, Camera, RefreshCw } from "lucide-react"

export const QRScanner: React.FC = () => {
  const isScannerOpen = useAppStore((state) => state.isScannerOpen)
  const setScannerOpen = useAppStore((state) => state.setScannerOpen)
  const activeSession = useAppStore((state) => state.activeSession)
  const setActiveSession = useAppStore((state) => state.setActiveSession)
  const addMessage = useAppStore((state) => state.addMessage)

  const { checkoutSession, getSession } = useSession()
  const { speak } = useTTS()

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [scanError, setScanError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  const playBeep = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      const ctx = new AudioContextClass()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.type = "sine"
      osc.frequency.setValueAtTime(1200, ctx.currentTime)
      gain.gain.setValueAtTime(0.1, ctx.currentTime)
      osc.start()
      osc.stop(ctx.currentTime + 0.12)
    } catch (e) {
      console.warn("Could not play audio beep:", e)
    }
  }

  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  const startCamera = async () => {
    setScanError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.setAttribute("playsinline", "true") // essential for iOS
        videoRef.current.play()
        
        // Start scanning frames
        animationFrameRef.current = requestAnimationFrame(scanFrame)
      }
    } catch (err: any) {
      console.error("Camera access failed:", err)
      setScanError("Failed to access camera. Please verify camera permissions.")
    }
  }

  const scanFrame = () => {
    if (!videoRef.current || !canvasRef.current || !isScannerOpen || isProcessing) return

    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")

    if (ctx && video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      
      // Draw video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      
      // Extract pixels
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "dontInvert",
      })

      if (code) {
        // QR Code detected!
        playBeep()
        handleCheckout(code.data)
        return // Stop the loop
      }
    }

    animationFrameRef.current = requestAnimationFrame(scanFrame)
  }

  const handleCheckout = async (qrPayload: string) => {
    if (!activeSession) return
    setIsProcessing(true)
    stopCamera()

    try {
      // Call checkout API
      const result = await checkoutSession(activeSession.id, qrPayload)
      
      if (result.status === "success" && result.receipt) {
        // Load updated session state
        const updated = await getSession(activeSession.id)
        
        setActiveSession({
          id: updated.id,
          slug: updated.slug,
          status: updated.status,
          created_at: updated.created_at,
          receipt: result.receipt
        })

        addMessage({
          sender: "system",
          type: "text",
          text: "Order paid successfully."
        })

        addMessage({
          sender: "assistant",
          type: "receipt",
          receipt: result.receipt
        })

        speak("Thank you! Your order is confirmed.", () => {
          setScannerOpen(false)
        })
      }
    } catch (err: any) {
      console.error("Checkout failed:", err)
      addMessage({
        sender: "system",
        type: "text",
        text: `⚠ Checkout failed: ${err.message || err}`
      })
      alert(`Checkout failed: ${err.message || err}`)
      setIsProcessing(false)
      setScannerOpen(false)
    }
  }

  useEffect(() => {
    if (isScannerOpen) {
      startCamera()
    } else {
      stopCamera()
    }
    return () => stopCamera()
  }, [isScannerOpen])

  if (!isScannerOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      {/* Header bar */}
      <div className="flex h-16 items-center justify-between px-6 border-b border-zinc-800 bg-zinc-950 text-white">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-rose-500 animate-pulse" />
          <span className="text-sm font-semibold tracking-wider uppercase">Scan Payment QR Code</span>
        </div>
        <button
          onClick={() => setScannerOpen(false)}
          className="rounded-full p-2 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
          disabled={isProcessing}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main scanner view */}
      <div className="relative flex-1 flex flex-col items-center justify-center">
        {scanError ? (
          <div className="p-6 text-center space-y-4 max-w-xs text-white">
            <p className="text-sm text-zinc-400">{scanError}</p>
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <RefreshCw className="h-4.5 w-4.5" /> Retry camera
            </button>
          </div>
        ) : (
          <div className="relative w-full max-w-sm aspect-square overflow-hidden border-2 border-zinc-800 rounded-2xl bg-zinc-950">
            {isProcessing ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10 text-white space-y-2">
                <RefreshCw className="h-8 w-8 animate-spin text-primary" />
                <span className="text-xs font-medium">Processing payment...</span>
              </div>
            ) : null}

            {/* Hidden canvas for jsQR analysis */}
            <canvas ref={canvasRef} className="hidden" />

            {/* Video stream */}
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              muted
              playsInline
            />

            {/* Scanning square reticle */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-56 h-56 border-2 border-dashed border-rose-500 rounded-xl relative">
                {/* Visual scanning line effect */}
                <div className="absolute left-0 right-0 h-0.5 bg-rose-500/80 animate-bounce shadow-md shadow-rose-500" style={{ animationDuration: "2s" }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer descriptor */}
      <div className="h-20 bg-zinc-950 border-t border-zinc-980 flex items-center justify-center px-6">
        <p className="text-xs text-center text-zinc-500 max-w-xs leading-relaxed">
          Point your camera at a demo QR code (e.g. standard payment barcode or demo reference code) to finalize the transaction.
        </p>
      </div>
    </div>
  )
}
