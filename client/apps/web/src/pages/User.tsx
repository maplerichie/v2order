import React, { useState, useEffect } from "react"
import { useAppStore } from "../store/useAppStore"
import { useSession } from "../hooks/useSession"
import { Drawer } from "../components/Drawer"
import { ScrollArea } from "../components/ScrollArea"
import { VoiceButton } from "../components/VoiceButton"
import { CheckoutButton } from "../components/CheckoutButton"
import { NewSessionModal } from "../components/NewSessionModal"
import { QRScanner } from "../components/QRScanner"
import { Menu, Plus, ShieldAlert, Sparkles, Terminal } from "lucide-react"

export const User: React.FC = () => {
  const activeSession = useAppStore((state) => state.activeSession)
  const setActiveSession = useAppStore((state) => state.setActiveSession)
  const toggleDrawer = useAppStore((state) => state.toggleDrawer)
  const serverHealthy = useAppStore((state) => state.serverHealthy)
  const resetStore = useAppStore((state) => state.resetStore)
  const setOrderSummary = useAppStore((state) => state.setOrderSummary)
  const setMessages = useAppStore((state) => state.setMessages)

  const { pingServer, getSession, getSessionLogs } = useSession()

  const [isModalOpen, setIsModalOpen] = useState(false)

  const orderSummary = useAppStore((state) => state.orderSummary)
  const hasItems = orderSummary && orderSummary.items && orderSummary.items.length > 0

  useEffect(() => {
    const restoreSession = async () => {
      await pingServer()
      const savedSessionId = localStorage.getItem("v2order_active_session_id")
      if (savedSessionId) {
        try {
          const details = await getSession(savedSessionId)
          if (details) {
            setActiveSession({
              id: details.id,
              slug: details.slug,
              status: details.status,
              created_at: details.created_at,
              receipt: details.receipt ? JSON.parse(details.receipt) : undefined
            })
            setOrderSummary(details.order)

            // Restore chat logs
            const logs = await getSessionLogs(savedSessionId)
            const formattedMessages: any[] = []

            formattedMessages.push({
              id: "sys-load",
              sender: "system",
              type: "text",
              text: `Session ${details.slug} loaded. Status: ${details.status.toUpperCase()}`,
              timestamp: new Date(details.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            })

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

            // Load receipt if ended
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
            return
          }
        } catch (e) {
          console.error("Failed to restore session:", e)
        }
      }
      setIsModalOpen(true)
    }

    restoreSession()
  }, [])

  return (
    <div className="flex h-screen w-full flex-col bg-zinc-50 dark:bg-zinc-950 transition-colors">
      {/* Top Header Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 shadow-sm md:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => toggleDrawer(true)}
            className="rounded-lg p-2 hover:bg-secondary text-foreground hover:text-primary transition-colors"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex flex-col">
            <h1 className="text-sm font-bold tracking-tight text-foreground flex items-center gap-1">
              V2Order Voice Kiosk <Sparkles className="h-3.5 w-3.5 text-primary animate-pulse" />
            </h1>
            {activeSession ? (
              <span className="font-mono text-xs text-muted-foreground truncate max-w-[150px] sm:max-w-none">
                {activeSession.slug}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground italic">No session active</span>
            )}
          </div>
        </div>

        {/* Status badges */}
        <div className="flex items-center gap-2">
          {activeSession && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary/80 px-2.5 py-1 text-xs font-semibold border border-border">
              <span className={`h-1.5 w-1.5 rounded-full ${activeSession.status === "active"
                  ? "bg-emerald-500"
                  : activeSession.status === "ended"
                    ? "bg-zinc-400"
                    : "bg-rose-500"
                }`} />
              <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">
                {activeSession.status}
              </span>
            </div>
          )}
          <a
            href="#/admin"
            className="rounded-lg p-2 hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
            title="Admin Dashboard"
          >
            <Terminal className="h-5 w-5" />
          </a>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-row min-h-0 bg-transparent overflow-hidden">
        {/* Chats Pane */}
        <div className="flex-1 flex flex-col min-h-0 border-r border-border/50">
          <ScrollArea />
        </div>

        {/* Orders Pane (shown only when not empty) */}
        {hasItems && (
          <div className="w-80 border-l border-border bg-card flex flex-col shrink-0 animate-in slide-in-from-right duration-300">
            {/* Orders Header */}
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
                Current Order
              </h3>
              <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold">
                {orderSummary.items.reduce((acc, item) => acc + item.quantity, 0)} Items
              </span>
            </div>

            {/* Orders List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {orderSummary.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center text-xs text-foreground p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-border/50">
                  <div className="flex-1 min-w-0 pr-2">
                    <p className="font-semibold text-foreground truncate">{item.name}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">RM {(item.subtotal / item.quantity).toFixed(2)} each</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-muted-foreground">×{item.quantity}</span>
                    <span className="font-mono font-semibold text-foreground">RM {item.subtotal.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Orders Footer (Total) */}
            <div className="p-4 border-t border-border bg-zinc-50/50 dark:bg-zinc-900/10 space-y-1">
              <div className="flex justify-between items-center text-xs text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-mono">RM {orderSummary.total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center font-bold text-sm pt-1 text-foreground">
                <span>Total</span>
                <span className="font-mono text-primary text-base">RM {orderSummary.total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Action Bar Footer */}
      <footer className="shrink-0 border-t border-border bg-card p-4 shadow-lg flex items-center justify-around gap-4">
        {/* New Session Button */}
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex flex-col items-center justify-center p-3 rounded-xl border border-border bg-card hover:bg-secondary text-foreground hover:scale-105 active:scale-95 transition-all"
        >
          <Plus className="h-6 w-6 text-primary" />
          <span className="text-[10px] font-bold mt-1 uppercase tracking-wider">New Session</span>
        </button>

        {/* Push-to-Talk Recording */}
        <div className="flex-1 max-w-[180px] pb-1">
          <VoiceButton />
        </div>

        {/* Checkout Camera Trigger */}
        <CheckoutButton />
      </footer>

      {/* Overlays / Modal layers */}
      <Drawer />
      <NewSessionModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <QRScanner />
    </div>
  )
}
