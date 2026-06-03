import React from "react"
import { useAppStore } from "../store/useAppStore"
import { QrCode } from "lucide-react"

export const CheckoutButton: React.FC = () => {
  const activeSession = useAppStore((state) => state.activeSession)
  const orderSummary = useAppStore((state) => state.orderSummary)
  const setScannerOpen = useAppStore((state) => state.setScannerOpen)

  const isSessionActive = activeSession?.status === "active"
  const hasItems = orderSummary && orderSummary.items.length > 0
  const isDisabled = !isSessionActive || !hasItems

  return (
    <button
      onClick={() => setScannerOpen(true)}
      disabled={isDisabled}
      className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all ${
        isDisabled
          ? "bg-secondary text-muted-foreground border-border cursor-not-allowed"
          : "bg-card border-border hover:bg-secondary text-foreground hover:scale-105 active:scale-95"
      }`}
    >
      <QrCode className="h-6 w-6" />
      <span className="text-[10px] font-bold mt-1 uppercase tracking-wider">Checkout</span>
    </button>
  )
}
