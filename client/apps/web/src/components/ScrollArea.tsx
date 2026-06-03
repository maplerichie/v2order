import React, { useEffect, useRef } from "react"
import { useAppStore, type ChatMessage } from "../store/useAppStore"
import { ConfirmationBox } from "./ConfirmationBox"
import { AlertCircle, User, MessageSquareCode } from "lucide-react"

export const ScrollArea: React.FC = () => {
  const messages = useAppStore((state) => state.messages)
  const activeSession = useAppStore((state) => state.activeSession)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages.length])

  const renderMessageContent = (msg: ChatMessage) => {
    if (msg.type === "confirmation") {
      return (
        <div className="w-full max-w-sm mt-2">
          <ConfirmationBox />
        </div>
      )
    }

    if (msg.type === "receipt" && msg.receipt) {
      const { slug, timestamp, items, total, payment_ref } = msg.receipt
      const formattedDate = new Date(timestamp).toLocaleDateString([], {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
      const formattedTime = new Date(timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })

      return (
        <div className="my-4 max-w-sm rounded-lg border border-zinc-200 bg-zinc-50 p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="font-mono text-xs leading-5 text-foreground space-y-1">
            <div className="text-center font-bold text-sm tracking-widest border-b border-dashed border-zinc-300 dark:border-zinc-700 pb-2 mb-2">
              V2ORDER RECEIPT
            </div>
            <div className="flex justify-between">
              <span>Session:</span>
              <span className="font-semibold">{slug}</span>
            </div>
            <div className="flex justify-between">
              <span>Date:</span>
              <span>{formattedDate} {formattedTime}</span>
            </div>
            <div className="border-b border-dashed border-zinc-300 dark:border-zinc-700 my-2" />
            <div className="space-y-1">
              {items.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between">
                  <span>{item.name} × {item.quantity}</span>
                  <span>RM {item.subtotal.toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div className="border-b border-dashed border-zinc-300 dark:border-zinc-700 my-2" />
            <div className="flex justify-between font-bold text-sm">
              <span>TOTAL:</span>
              <span>RM {total.toFixed(2)}</span>
            </div>
            <div className="border-b border-dashed border-zinc-300 dark:border-zinc-700 my-2" />
            <div className="flex justify-between">
              <span>Payment:</span>
              <span>{payment_ref}</span>
            </div>
            <div className="flex justify-between font-semibold text-emerald-600 dark:text-emerald-400">
              <span>Status:</span>
              <span>✓ PAID</span>
            </div>
            <div className="text-center font-bold text-xs tracking-wider border-t border-dashed border-zinc-300 dark:border-zinc-700 pt-2 mt-3">
              Thank you!
            </div>
          </div>
        </div>
      )
    }

    return <p className="text-sm font-normal">{msg.text}</p>
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 bg-zinc-50/50 dark:bg-zinc-950/20">
      {/* Session Initial State */}
      {messages.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center p-8 space-y-4">
          <div className="rounded-full bg-primary/10 p-4 text-primary">
            <MessageSquareCode className="h-8 w-8" />
          </div>
          <div>
            <h3 className="text-lg font-bold">
              {activeSession ? `Active Session: ${activeSession.slug}` : "No Active Session"}
            </h3>
            <p className="text-sm text-muted-foreground max-w-xs mt-1">
              {activeSession 
                ? "Tap 'Hold to Speak' and tell me what you'd like to order." 
                : "Create a session using the button below to get started."}
            </p>
          </div>
        </div>
      )}

      {/* Messages rendering */}
      {messages.map((msg) => {
        if (msg.sender === "system") {
          return (
            <div key={msg.id} className="flex justify-center my-2">
              <span className="rounded-full bg-secondary/80 px-3 py-1 text-xs text-muted-foreground font-medium border border-border">
                {msg.text}
              </span>
            </div>
          )
        }

        const isUser = msg.sender === "user"

        return (
          <div
            key={msg.id}
            className={`flex items-start gap-3 max-w-[85%] ${
              isUser ? "ml-auto flex-row-reverse" : "mr-auto"
            }`}
          >
            {/* Avatar */}
            <div className={`flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full border text-xs font-semibold ${
              isUser 
                ? "bg-zinc-800 text-zinc-100 border-zinc-700" 
                : "bg-primary text-primary-foreground border-primary"
            }`}>
              {isUser ? <User className="h-4 w-4" /> : "V2"}
            </div>

            {/* Bubble */}
            <div className="space-y-1">
              <div
                className={`rounded-2xl px-4 py-2.5 shadow-xs border ${
                  isUser
                    ? "bg-zinc-800 text-zinc-50 border-zinc-700 rounded-tr-none"
                    : msg.type === "confirmation" || msg.type === "receipt"
                      ? "bg-transparent border-transparent px-0 py-0 shadow-none"
                      : "bg-card text-card-foreground border-border rounded-tl-none"
                }`}
              >
                {renderMessageContent(msg)}
              </div>
              <div className={`text-[10px] text-muted-foreground px-1 ${isUser ? "text-right" : "text-left"}`}>
                {msg.timestamp}
              </div>
            </div>
          </div>
        )
      })}
      
      <div ref={bottomRef} />
    </div>
  )
}
