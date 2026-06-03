import React from "react"
import { useAppStore } from "../store/useAppStore"
import { Check, Edit2, ShoppingCart } from "lucide-react"

export const ConfirmationBox: React.FC = () => {
  const orderSummary = useAppStore((state) => state.orderSummary)
  const setScannerOpen = useAppStore((state) => state.setScannerOpen)
  const addMessage = useAppStore((state) => state.addMessage)

  if (!orderSummary || orderSummary.items.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-4 shadow-md text-center text-sm text-muted-foreground">
        Order is empty.
      </div>
    )
  }

  const handleConfirm = () => {
    setScannerOpen(true)
  }

  const handleCancel = () => {
    addMessage({
      sender: "system",
      type: "text",
      text: "Voice ordering resumed. How else can I help you?"
    })
  }

  return (
    <div className="rounded-2xl border border-primary/20 bg-card p-5 shadow-lg space-y-4 max-w-sm">
      {/* Title */}
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <ShoppingCart className="h-5 w-5 text-primary" />
        <h4 className="font-bold text-sm tracking-tight text-foreground">Confirm Your Order</h4>
      </div>

      {/* Items list */}
      <div className="space-y-2 text-xs">
        {orderSummary.items.map((item, idx) => (
          <div key={idx} className="flex justify-between items-center text-foreground/90">
            <span className="font-medium truncate pr-2">
              {item.name} <span className="text-muted-foreground font-normal">× {item.quantity}</span>
            </span>
            <span className="font-mono">RM {item.subtotal.toFixed(2)}</span>
          </div>
        ))}
      </div>

      {/* Divider & Total */}
      <div className="border-t border-border pt-3 flex justify-between items-center font-bold text-sm">
        <span>Total Price</span>
        <span className="font-mono text-primary">RM {orderSummary.total.toFixed(2)}</span>
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-2">
        <button
          onClick={handleCancel}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary transition-colors"
        >
          <Edit2 className="h-3.5 w-3.5" /> Keep editing
        </button>
        <button
          onClick={handleConfirm}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-xs font-semibold hover:bg-primary/90 transition-colors shadow-xs"
        >
          <Check className="h-3.5 w-3.5" /> Checkout
        </button>
      </div>
    </div>
  )
}
