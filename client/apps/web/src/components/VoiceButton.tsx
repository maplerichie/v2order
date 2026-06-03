import React, { useRef } from "react"
import { useAppStore } from "../store/useAppStore"
import { useVoiceStream } from "../hooks/useVoiceStream"
import { Mic, Loader2 } from "lucide-react"

export const VoiceButton: React.FC = () => {
  const activeSession = useAppStore((state) => state.activeSession)
  const micStatus = useAppStore((state) => state.micStatus)
  const { startRecording, stopRecording, volLevel } = useVoiceStream()

  const buttonRef = useRef<HTMLButtonElement | null>(null)

  const isSessionActive = activeSession?.status === "active"
  const isDisabled = !isSessionActive || micStatus === "processing"

  const handleStart = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    if (isDisabled) return
    startRecording()
  }

  const handleEnd = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    if (isDisabled || micStatus !== "listening") return
    stopRecording()
  }

  return (
    <div className="flex flex-col items-center justify-center space-y-2">
      {/* Waveform indicator */}
      <div className="h-6 flex items-end justify-center gap-0.5 w-32">
        {micStatus === "listening" ? (
          Array.from({ length: 9 }).map((_, i) => {
            // Distribute volume variation across bars
            const factor = Math.sin((i / 8) * Math.PI)
            const height = Math.max(4, Math.round(volLevel * factor * 0.2))
            return (
              <span
                key={i}
                className="w-1.5 bg-rose-500 rounded-full transition-all duration-75"
                style={{ height: `${height}px` }}
              />
            )
          })
        ) : micStatus === "processing" ? (
          <span className="text-xs text-muted-foreground animate-pulse">Transcribing...</span>
        ) : null}
      </div>

      {/* Mic Button */}
      <button
        ref={buttonRef}
        onMouseDown={handleStart}
        onMouseUp={handleEnd}
        onMouseLeave={handleEnd}
        onTouchStart={handleStart}
        onTouchEnd={handleEnd}
        disabled={isDisabled}
        className={`relative flex h-16 w-16 items-center justify-center rounded-full shadow-lg border transition-all duration-300 ${
          isDisabled
            ? "bg-secondary text-muted-foreground border-border cursor-not-allowed"
            : micStatus === "listening"
              ? "bg-rose-500 text-white border-rose-600 scale-105 shadow-rose-500/20"
              : "bg-primary text-primary-foreground border-primary hover:scale-105 hover:shadow-primary/20"
        }`}
      >
        {/* Pulsing ring */}
        {micStatus === "listening" && (
          <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/30 opacity-75 pointer-events-none" />
        )}

        {micStatus === "processing" ? (
          <Loader2 className="h-7 w-7 animate-spin" />
        ) : (
          <Mic className="h-7 w-7" />
        )}
      </button>

      <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground select-none">
        {micStatus === "listening"
          ? "Release to send"
          : micStatus === "processing"
            ? "Processing..."
            : isSessionActive
              ? "Hold to Speak"
              : "Session Ended"}
      </span>
    </div>
  )
}
