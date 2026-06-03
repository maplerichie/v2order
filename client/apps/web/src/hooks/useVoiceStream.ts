import { useRef, useState, useEffect } from "react"
import { useAppStore } from "../store/useAppStore"
import { WS_BASE } from "./useSession"
import { useTTS } from "./useTTS"

const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
  const binaryString = window.atob(base64)
  const len = binaryString.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes.buffer
}

const playBase64Audio = async (base64Data: string, onEnd?: () => void) => {
  try {
    const arrayBuffer = base64ToArrayBuffer(base64Data)
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
    const audioCtx = new AudioContextClass()
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer)
    const source = audioCtx.createBufferSource()
    source.buffer = audioBuffer
    source.connect(audioCtx.destination)
    if (onEnd) {
      source.onended = () => {
        onEnd()
        audioCtx.close()
      }
      source.onerror = () => {
        onEnd()
        audioCtx.close()
      }
    }
    source.start(0)
  } catch (e) {
    console.error("Failed to play audio:", e)
    if (onEnd) onEnd()
  }
}


export const useVoiceStream = () => {
  const activeSession = useAppStore((state) => state.activeSession)
  const setMicStatus = useAppStore((state) => state.setMicStatus)
  const addMessage = useAppStore((state) => state.addMessage)
  const setOrderSummary = useAppStore((state) => state.setOrderSummary)

  const { speak } = useTTS()

  const socketRef = useRef<WebSocket | null>(null)
  const wsSessionIdRef = useRef<string | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const [volLevel, setVolLevel] = useState(0)

  // Close socket on session change or unmount to avoid streaming to a stale session
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.close()
        socketRef.current = null
        wsSessionIdRef.current = null
      }
    }
  }, [activeSession?.id])

  const connectWebSocket = (sessionId: string): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (
        socketRef.current &&
        socketRef.current.readyState === WebSocket.OPEN &&
        wsSessionIdRef.current === sessionId
      ) {
        resolve(socketRef.current)
        return
      }

      if (socketRef.current) {
        socketRef.current.close()
        socketRef.current = null
      }

      wsSessionIdRef.current = sessionId

      const wsUrl = `${WS_BASE}/ws/voice/${sessionId}`
      const ws = new WebSocket(wsUrl)
      socketRef.current = ws

      ws.onopen = () => {
        resolve(ws)
      }

      ws.onerror = (err) => {
        reject(err)
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          
          if (data.type === "agent_reply" || data.type === "confirmation_required") {
            // Add user message to log if transcript is not empty
            if (data.transcript) {
              addMessage({
                sender: "user",
                text: data.transcript,
                type: "text"
              })
            }

            // Update order summary state
            if (data.order_summary) {
              setOrderSummary(data.order_summary)
            }

            if (data.type === "confirmation_required") {
              // Add confirmation box message to feed
              addMessage({
                sender: "assistant",
                type: "confirmation",
                text: data.reply_text,
                order: data.order_summary
              })
            } else {
              // Standard assistant response
              addMessage({
                sender: "assistant",
                type: "text",
                text: data.reply_text
              })
            }

            // Play response using local neural Piper TTS or fallback to browser TTS
            if (data.audio_base64) {
              playBase64Audio(data.audio_base64, () => {
                setMicStatus("idle")
              })
            } else {
              speak(data.reply_text, () => {
                setMicStatus("idle")
              })
            }

          } else if (data.type === "error") {
            addMessage({
              sender: "system",
              type: "text",
              text: `⚠ ${data.reply_text}`
            })
            setMicStatus("idle")
          }
        } catch (e) {
          console.error("Error processing websocket message:", e)
          setMicStatus("idle")
        }
      }

      ws.onclose = () => {
        socketRef.current = null
      }
    })
  }

  const startRecording = async () => {
    if (!activeSession) {
      alert("No active session! Start a session first.")
      return
    }

    try {
      setMicStatus("listening")
      
      // Ensure WebSocket connection is open
      const socket = await connectWebSocket(activeSession.id)

      // Request microphone permissions
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      mediaStreamRef.current = stream

      // Create AudioContext at 16kHz for Whisper
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      const audioContext = new AudioContextClass({ sampleRate: 16000 })
      audioContextRef.current = audioContext

      const source = audioContext.createMediaStreamSource(stream)

      // 4096 samples buffer, 1 input channel, 1 output channel
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      scriptProcessorRef.current = processor

      source.connect(processor)
      processor.connect(audioContext.destination)

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0)
        
        // 1. Convert float32 [-1.0, 1.0] to 16-bit signed PCM Int16
        const pcmData = new Int16Array(inputData.length)
        let maxVal = 0
        let sum = 0

        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]))
          const pcmVal = s < 0 ? s * 0x8000 : s * 0x7fff
          pcmData[i] = pcmVal
          
          const absVal = Math.abs(pcmVal)
          if (absVal > maxVal) {
            maxVal = absVal
          }
          sum += s * s
        }

        // Calculate visual waveform height/RMS
        const rms = Math.sqrt(sum / inputData.length)
        const displayVol = Math.min(100, Math.round(rms * 400))
        setVolLevel(displayVol)

        // 2. Amplitude Check gate (only stream above threshold (~200))
        if (maxVal >= 200 && socket.readyState === WebSocket.OPEN) {
          socket.send(pcmData.buffer)
        }
      }

    } catch (err) {
      console.error("Failed to start voice stream:", err)
      addMessage({
        sender: "system",
        type: "text",
        text: "⚠ Microphone access denied or connection failed."
      })
      setMicStatus("idle")
    }
  }

  const stopRecording = () => {
    // 1. Stop mic streams
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }

    // 2. Disconnect ScriptProcessor
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect()
      scriptProcessorRef.current = null
    }

    // 3. Close AudioContext
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }

    setVolLevel(0)

    // 4. Send "END" frame to WebSocket to trigger Whisper transcribing
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      setMicStatus("processing")
      socketRef.current.send("END")
    } else {
      setMicStatus("idle")
    }
  }

  return {
    startRecording,
    stopRecording,
    volLevel,
  }
}
