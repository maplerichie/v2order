import React, { useEffect, useState } from "react"
import { useSession } from "../../hooks/useSession"
import { X, Calendar, MessageSquare, Code, CheckSquare, Trash, ShoppingBag, CreditCard, Activity } from "lucide-react"

interface LogViewerProps {
  sessionId: string | null
  sessionSlug: string | null
  onClose: () => void
}

export const LogViewer: React.FC<LogViewerProps> = ({ sessionId, sessionSlug, onClose }) => {
  const { getSessionLogs } = useSession()
  const [logs, setLogs] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (sessionId) {
      setIsLoading(true)
      getSessionLogs(sessionId)
        .then(setLogs)
        .catch(console.error)
        .finally(() => setIsLoading(false))
    } else {
      setLogs([])
    }
  }, [sessionId])

  if (!sessionId) return null

  const getEventBadge = (type: string) => {
    const base = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
    let classes = ""
    let label = type.replace("_", " ")
    switch (type) {
      case "session_started":
        classes = `${base} bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300`
        break
      case "asr_result":
        classes = `${base} bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300`
        break
      case "agent_reply":
        classes = `${base} bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300`
        break
      case "tool_call":
        classes = `${base} bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300`
        break
      case "checkout_success":
        classes = `${base} bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300`
        break
      case "session_ended":
        classes = `${base} bg-zinc-100 text-zinc-800 dark:bg-zinc-950 dark:text-zinc-300`
        break
      default:
        classes = `${base} bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300`
    }
    return <span className={classes}>{label}</span>
  }

  const renderPayload = (type: string, payload: any) => {
    switch (type) {
      case "session_started":
        return <p className="text-xs text-muted-foreground">Session initiated with slug: <strong>{payload.slug}</strong></p>
      
      case "asr_result":
        return (
          <div className="space-y-1 text-xs">
            <p className="text-foreground italic">"{(payload.raw_transcript || "").trim()}"</p>
            <p className="text-[10px] text-muted-foreground flex gap-3">
              <span>Language: <strong>{(payload.language_detected || "").toUpperCase()}</strong></span>
              <span>Confidence: <strong>{((payload.confidence || 0) * 100).toFixed(0)}%</strong></span>
            </p>
          </div>
        )
      
      case "agent_reply":
        return <p className="text-xs text-purple-600 dark:text-purple-400"><strong>Assistant:</strong> {payload.reply_text}</p>
      
      case "tool_call":
        return (
          <div className="space-y-1.5 text-xs bg-secondary/50 p-2 rounded-lg border border-border">
            <div className="flex items-center gap-1 font-bold text-foreground">
              <Code className="h-3.5 w-3.5" /> {payload.tool}
            </div>
            <div className="text-[10px] space-y-1">
              <div>
                <span className="text-muted-foreground">Args: </span>
                <code className="bg-secondary px-1 rounded-sm font-mono text-foreground">{JSON.stringify(payload.args)}</code>
              </div>
              <div>
                <span className="text-muted-foreground">Result: </span>
                <code className="bg-secondary px-1 rounded-sm font-mono text-foreground">{JSON.stringify(payload.result)}</code>
              </div>
            </div>
          </div>
        )
      
      case "checkout_success":
        return (
          <div className="text-xs text-emerald-600 dark:text-emerald-400 space-y-1">
            <p className="font-semibold flex items-center gap-1"><CreditCard className="h-3.5 w-3.5" /> Checkout Paid</p>
            <p className="text-[10px] text-muted-foreground flex gap-3">
              <span>Ref: <strong>{payload.qr_payload}</strong></span>
              <span>Total: <strong>RM {payload.total?.toFixed(2)}</strong></span>
            </p>
          </div>
        )

      case "session_ended":
        return <p className="text-xs text-muted-foreground">Session terminated. Reason: <strong>{payload.reason}</strong></p>
      
      default:
        return <pre className="text-[10px] bg-secondary p-2 rounded font-mono overflow-x-auto">{JSON.stringify(payload, null, 2)}</pre>
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={onClose} />

      {/* Panel */}
      <div className="relative flex w-full max-w-md flex-col border-l border-border bg-card p-6 shadow-2xl transition-transform duration-300">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold tracking-tight">Audit Session Logs</h3>
            <p className="font-mono text-xs text-muted-foreground truncate">{sessionSlug}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-secondary text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Logs Timeline */}
        <div className="flex-1 overflow-y-auto py-6 space-y-6">
          {isLoading ? (
            <p className="text-center text-sm text-muted-foreground py-10">Loading audit history...</p>
          ) : logs.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-10">No events logged for this session</p>
          ) : (
            <div className="relative border-l border-border ml-2.5 pl-5 space-y-6">
              {logs.map((log) => (
                <div key={log.id} className="relative">
                  {/* Timeline point */}
                  <span className="absolute -left-[27.5px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-border border border-card ring-4 ring-card" />
                  
                  {/* Event details */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {getEventBadge(log.event_type)}
                        {log.payload?.duration_ms !== undefined && (
                          <span className="text-[9px] bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-sm font-mono border border-border">
                            {log.payload.duration_ms}ms
                          </span>
                        )}
                        {log.payload?.tts_duration_ms !== undefined && log.payload.tts_duration_ms > 0 && (
                          <span className="text-[9px] bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-sm font-mono border border-border">
                            TTS: {log.payload.tts_duration_ms}ms
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(log.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="pl-1">
                      {renderPayload(log.event_type, log.payload)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
