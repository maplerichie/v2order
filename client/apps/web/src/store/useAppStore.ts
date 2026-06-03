import { create } from "zustand"

export interface OrderItem {
  product_code: string
  name: string
  quantity: number
  unit_price: number
  subtotal: number
}

export interface OrderSummary {
  items: OrderItem[]
  total: number
  item_count: number
}

export interface SessionState {
  id: string
  slug: string
  status: string
  created_at: string
  receipt?: any
}

export interface ChatMessage {
  id: string
  sender: "user" | "assistant" | "system"
  type?: "text" | "confirmation" | "receipt"
  text?: string
  order?: OrderSummary
  receipt?: any
  timestamp: string
}

export interface Product {
  code: string
  name: string
  description?: string
  price: number
  available: boolean
}

interface AppState {
  // Session State
  activeSession: SessionState | null
  sessionsList: any[]
  isDrawerOpen: boolean
  
  // Order State
  orderSummary: OrderSummary | null
  
  // Chat / ScrollArea Messages
  messages: ChatMessage[]
  
  // UI & Network States
  connectionStatus: "disconnected" | "connecting" | "connected"
  micStatus: "idle" | "listening" | "processing"
  isScannerOpen: boolean
  currentAdminTab: "sessions" | "products"
  adminToken: string
  serverHealthy: boolean

  // Actions
  setActiveSession: (session: SessionState | null) => void
  setSessionsList: (list: any[]) => void
  toggleDrawer: (isOpen?: boolean) => void
  setScannerOpen: (isOpen: boolean) => void
  setOrderSummary: (summary: OrderSummary | null) => void
  addMessage: (msg: Omit<ChatMessage, "id" | "timestamp">) => void
  clearMessages: () => void
  setMessages: (messages: ChatMessage[]) => void
  setConnectionStatus: (status: "disconnected" | "connecting" | "connected") => void
  setMicStatus: (status: "idle" | "listening" | "processing") => void
  setCurrentAdminTab: (tab: "sessions" | "products") => void
  setAdminToken: (token: string) => void
  setServerHealthy: (healthy: boolean) => void
  resetStore: () => void
}

export const useAppStore = create<AppState>((set) => ({
  activeSession: null,
  sessionsList: [],
  isDrawerOpen: false,
  orderSummary: null,
  messages: [],
  connectionStatus: "disconnected",
  micStatus: "idle",
  isScannerOpen: false,
  currentAdminTab: "sessions",
  adminToken: localStorage.getItem("v2order_admin_token") || "admin123",
  serverHealthy: false,

  setActiveSession: (session) => set({ activeSession: session }),
  setSessionsList: (list) => set({ sessionsList: list }),
  toggleDrawer: (isOpen) => set((state) => ({ isDrawerOpen: isOpen !== undefined ? isOpen : !state.isDrawerOpen })),
  setScannerOpen: (isOpen) => set({ isScannerOpen: isOpen }),
  setOrderSummary: (summary) => set({ orderSummary: summary }),
  addMessage: (msg) => set((state) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const newMsg: ChatMessage = {
      ...msg,
      id: Math.random().toString(36).substring(2, 9),
      timestamp
    }
    return { messages: [...state.messages, newMsg] }
  }),
  clearMessages: () => set({ messages: [] }),
  setMessages: (messages) => set({ messages }),
  setConnectionStatus: (status) => set({ connectionStatus: status }),
  setMicStatus: (status) => set({ micStatus: status }),
  setCurrentAdminTab: (tab) => set({ currentAdminTab: tab }),
  setAdminToken: (token) => {
    localStorage.setItem("v2order_admin_token", token)
    set({ adminToken: token })
  },
  setServerHealthy: (healthy) => set({ serverHealthy: healthy }),
  resetStore: () => {
    localStorage.removeItem("v2order_active_session_id")
    set({
      activeSession: null,
      orderSummary: null,
      messages: [],
      micStatus: "idle",
      isScannerOpen: false
    })
  }
}))
