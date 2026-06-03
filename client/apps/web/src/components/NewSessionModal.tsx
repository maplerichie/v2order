import React, { useState } from "react"
import { useAppStore } from "../store/useAppStore"
import { useSession } from "../hooks/useSession"
import { PlusCircle, HelpCircle, Shuffle, Sparkles } from "lucide-react"

interface NewSessionModalProps {
  isOpen: boolean
  onClose: () => void
}

export const NewSessionModal: React.FC<NewSessionModalProps> = ({ isOpen, onClose }) => {
  const activeSession = useAppStore((state) => state.activeSession)
  const setActiveSession = useAppStore((state) => state.setActiveSession)
  const setOrderSummary = useAppStore((state) => state.setOrderSummary)
  const clearMessages = useAppStore((state) => state.clearMessages)
  const addMessage = useAppStore((state) => state.addMessage)

  const { createSession } = useSession()

  const [customSlug, setCustomSlug] = useState("")
  const [showWarning, setShowWarning] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen) return null

  // Generate words client-side for immediate placeholder
  const mockWords = ["lime", "mango", "torch", "bacon", "cheese", "spicy", "fresh", "chilled", "crispy"]
  const getClientPlaceholder = () => {
    const parts = [
      mockWords[Math.floor(Math.random() * mockWords.length)],
      mockWords[Math.floor(Math.random() * mockWords.length)],
      mockWords[Math.floor(Math.random() * mockWords.length)],
    ]
    return parts.join("-")
  }

  const handleStartFlow = () => {
    if (activeSession && activeSession.status === "active") {
      setShowWarning(true)
    } else {
      executeStart()
    }
  }

  const executeStart = async () => {
    setIsSubmitting(true)
    try {
      const data = await createSession(customSlug.trim() || undefined)
      
      setActiveSession({
        id: data.id,
        slug: data.slug,
        status: data.status,
        created_at: data.created_at
      })
      localStorage.setItem("v2order_active_session_id", data.id)

      // Reset store state
      setOrderSummary(null)
      clearMessages()

      addMessage({
        sender: "system",
        type: "text",
        text: "Session started. How can I help you today?"
      })

      setCustomSlug("")
      setShowWarning(false)
      onClose()
    } catch (err: any) {
      console.error(err)
      alert(err.message || "Failed to create session.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={onClose} />

      {/* Modal Card */}
      <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
        
        {showWarning ? (
          // Warning state: Active session exists
          <div className="space-y-4">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="rounded-full bg-amber-100 dark:bg-amber-950 p-3 text-amber-600 dark:text-amber-400">
                <HelpCircle className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold">Active Session Exists</h3>
              <p className="text-sm text-muted-foreground">
                You have an ongoing order under session <span className="font-semibold text-foreground">"{activeSession?.slug}"</span>. Starting a new session will close this order.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowWarning(false)}
                className="flex-1 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary transition-colors"
              >
                Go back
              </button>
              <button
                onClick={executeStart}
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-amber-600 text-white px-3 py-2 text-sm font-semibold hover:bg-amber-500 transition-colors shadow-xs"
              >
                Confirm
              </button>
            </div>
          </div>
        ) : (
          // Standard state: Create slug
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Sparkles className="h-5 w-5 text-primary animate-pulse" />
              <h3 className="text-base font-bold">Create Ordering Session</h3>
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase">Session Name / Slug</label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder="Auto-generated if empty"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary pr-10"
                />
                <button
                  type="button"
                  onClick={() => setCustomSlug(getClientPlaceholder())}
                  className="absolute right-2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/80"
                  title="Randomize"
                >
                  <Shuffle className="h-4 w-4" />
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Lowercase letters, numbers, and dashes only.
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={onClose}
                className="flex-1 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleStartFlow}
                disabled={isSubmitting}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-sm font-semibold hover:bg-primary/90 transition-colors shadow-xs"
              >
                <PlusCircle className="h-4 w-4" /> Create
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
