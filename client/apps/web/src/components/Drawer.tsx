import React, { useEffect } from "react"
import { useAppStore } from "../store/useAppStore"
import { useSession } from "../hooks/useSession"
import { X, RefreshCw, Layers, Database, Activity } from "lucide-react"

export const Drawer: React.FC = () => {
  const isDrawerOpen = useAppStore((state) => state.isDrawerOpen)
  const toggleDrawer = useAppStore((state) => state.toggleDrawer)
  const activeSession = useAppStore((state) => state.activeSession)
  const setActiveSession = useAppStore((state) => state.setActiveSession)
  const sessionsList = useAppStore((state) => state.sessionsList)
  const setSessionsList = useAppStore((state) => state.setSessionsList)
  const serverHealthy = useAppStore((state) => state.serverHealthy)
  const clearMessages = useAppStore((state) => state.clearMessages)
  const addMessage = useAppStore((state) => state.addMessage)
  const setOrderSummary = useAppStore((state) => state.setOrderSummary)
  const setMessages = useAppStore((state) => state.setMessages)

  const { getAdminSessions, pingServer, getSession, getSessionLogs } = useSession()

  const refreshSessions = async () => {
    try {
      const data = await getAdminSessions()
      setSessionsList(data)
    } catch (e) {
      console.error("Failed to fetch sessions:", e)
    }
  }

  // Poll server health and fetch sessions on load/toggle
  useEffect(() => {
    pingServer()
    const healthInterval = setInterval(pingServer, 10000)
    
    if (isDrawerOpen) {
      refreshSessions()
    }

    return () => clearInterval(healthInterval)
  }, [isDrawerOpen])

  const handleSelectSession = async (session: any) => {
    try {
      const details = await getSession(session.id)
      
      setActiveSession({
        id: details.id,
        slug: details.slug,
        status: details.status,
        created_at: details.created_at,
        receipt: details.receipt ? JSON.parse(details.receipt) : undefined
      })
      localStorage.setItem("v2order_active_session_id", details.id)

      // Load session order items
      setOrderSummary(details.order)

      // Load session chat messages from database logs
      const logs = await getSessionLogs(session.id)
      const formattedMessages: any[] = []

      // 1. Initial load system message
      formattedMessages.push({
        id: "sys-load",
        sender: "system",
        type: "text",
        text: `Session ${details.slug} loaded. Status: ${details.status.toUpperCase()}`,
        timestamp: new Date(details.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      })

      // 2. Map ASR and Agent Replies from logs to ChatMessages
      logs.forEach((log: any) => {
        let payload: any = {}
        try {
          payload = typeof log.payload === "string" ? JSON.parse(log.payload) : log.payload
        } catch {
          return
        }

        const logTime = new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

        if (log.event_type === "asr_result") {
          const text = payload.raw_transcript || ""
          if (text.trim()) {
            formattedMessages.push({
              id: `asr-${log.id}`,
              sender: "user",
              type: "text",
              text,
              timestamp: logTime
            })
          }
        } else if (log.event_type === "agent_reply") {
          const text = payload.reply_text || ""
          if (text.trim()) {
            const requiresConfirmation = text.includes("[CONFIRM_ORDER]")
            const cleanText = text.replace("[CONFIRM_ORDER]", "").trim()
            
            formattedMessages.push({
              id: `reply-${log.id}`,
              sender: "assistant",
              type: requiresConfirmation ? "confirmation" : "text",
              text: cleanText,
              timestamp: logTime
            })
          }
        }
      })

      // 3. Load receipt if ended
      if (details.status === "ended" && details.receipt) {
        formattedMessages.push({
          id: "sys-receipt",
          sender: "assistant",
          type: "receipt",
          receipt: JSON.parse(details.receipt),
          timestamp: new Date(details.ended_at || details.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        })
      }

      setMessages(formattedMessages)
      toggleDrawer(false)
    } catch (err) {
      console.error("Failed to load session details:", err)
      alert("Failed to load session details")
    }
  }

  if (!isDrawerOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-300"
        onClick={() => toggleDrawer(false)}
      />

      {/* Drawer Content */}
      <div className="relative flex w-80 max-w-sm flex-col border-r border-border bg-card p-6 shadow-2xl transition-transform duration-300">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <Layers className="h-6 w-6 text-primary" />
            <div>
              <h2 className="text-lg font-bold tracking-tight">V2Order</h2>
              <p className="text-xs text-muted-foreground">Proof of Concept v0.2</p>
            </div>
          </div>
          <button 
            onClick={() => toggleDrawer(false)}
            className="rounded-full p-1.5 hover:bg-secondary text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sessions list */}
        <div className="flex-1 overflow-y-auto py-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent Sessions</span>
            <button 
              onClick={refreshSessions}
              className="rounded-full p-1 hover:bg-secondary text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          
          <div className="space-y-2">
            {sessionsList.length === 0 ? (
              <p className="text-center py-8 text-sm text-muted-foreground">No sessions found</p>
            ) : (
              sessionsList.slice(0, 10).map((s) => {
                const isActive = activeSession?.id === s.id
                return (
                  <div
                    key={s.id}
                    onClick={() => handleSelectSession(s)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-colors ${
                      isActive 
                        ? "bg-primary text-primary-foreground border-primary" 
                        : "hover:bg-secondary border-border"
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-semibold text-sm truncate">{s.slug}</div>
                      <div className="text-xs opacity-70">
                        {new Date(s.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-1.5">
                      {s.status === "active" && (
                        <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" />
                      )}
                      {s.status === "ended" && (
                        <span className="flex h-2.5 w-2.5 rounded-full bg-zinc-400" />
                      )}
                      {s.status === "error" && (
                        <span className="flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Footer info */}
        <div className="mt-auto border-t border-border pt-4 text-xs space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="flex items-center gap-1.5"><Database className="h-3.5 w-3.5" /> Edge Host</span>
            <span className="font-mono">{window.location.hostname}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground"><Activity className="h-3.5 w-3.5" /> Server Link</span>
            <span className="flex items-center gap-1">
              <span className={`h-2 w-2 rounded-full ${serverHealthy ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              <span className={`font-semibold ${serverHealthy ? 'text-emerald-500' : 'text-rose-500'}`}>
                {serverHealthy ? "Connected" : "Offline"}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
