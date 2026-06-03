import React, { useEffect, useState } from "react"
import { useAppStore } from "../store/useAppStore"
import { useSession } from "../hooks/useSession"
import { SessionTable } from "../components/admin/SessionTable"
import { ProductTable } from "../components/admin/ProductTable"
import { LogViewer } from "../components/admin/LogViewer"
import { LayoutGrid, FileText, ShoppingCart, DollarSign, ArrowLeft, Key, BarChart3 } from "lucide-react"

export const Admin: React.FC = () => {
  const currentAdminTab = useAppStore((state) => state.currentAdminTab)
  const setCurrentAdminTab = useAppStore((state) => state.setCurrentAdminTab)
  const adminToken = useAppStore((state) => state.adminToken)
  const setAdminToken = useAppStore((state) => state.setAdminToken)

  const { getAdminStats } = useSession()

  const [stats, setStats] = useState<any>({
    sessions_today: 0,
    orders_today: 0,
    revenue_today: 0.0,
    top_products: []
  })

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [selectedSessionSlug, setSelectedSessionSlug] = useState<string | null>(null)
  const [tokenInput, setTokenInput] = useState(adminToken)
  const [showTokenPrompt, setShowTokenPrompt] = useState(false)

  const loadStats = async () => {
    try {
      const data = await getAdminStats()
      setStats(data)
    } catch (e) {
      console.error("Failed to load admin stats:", e)
    }
  }

  useEffect(() => {
    loadStats()
    const statsInterval = setInterval(loadStats, 15000)
    return () => clearInterval(statsInterval)
  }, [adminToken])

  const handleUpdateToken = (e: React.FormEvent) => {
    e.preventDefault()
    setAdminToken(tokenInput)
    setShowTokenPrompt(false)
  }

  return (
    <div className="flex h-screen w-full flex-col bg-zinc-50 dark:bg-zinc-950 overflow-y-auto">
      {/* Top Header */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 md:px-6">
        <div className="flex items-center gap-3">
          <a
            href="#/"
            className="rounded-lg p-2 hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </a>
          <h1 className="text-sm font-bold tracking-tight text-foreground flex items-center gap-2">
            <LayoutGrid className="h-4.5 w-4.5 text-primary" /> Admin Control Panel
          </h1>
        </div>

        {/* Token config */}
        <div className="flex items-center gap-2">
          {showTokenPrompt ? (
            <form onSubmit={handleUpdateToken} className="flex items-center gap-2 bg-secondary/80 p-1 rounded-lg border border-border">
              <input
                type="password"
                placeholder="Admin Token"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="bg-transparent px-2 py-0.5 text-xs focus:outline-none w-28"
              />
              <button type="submit" className="rounded bg-primary text-primary-foreground px-2 py-0.5 text-[10px] font-bold">
                Set
              </button>
            </form>
          ) : (
            <button
              onClick={() => setShowTokenPrompt(true)}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground p-2 rounded-lg hover:bg-secondary transition-colors"
            >
              <Key className="h-4 w-4" /> Auth Code
            </button>
          )}
        </div>
      </header>

      {/* Main Admin Section */}
      <main className="flex-1 p-4 md:p-6 max-w-5xl w-full mx-auto space-y-6 pb-20">
        
        {/* Statistics Cards */}
        <section className="grid gap-4 grid-cols-2 md:grid-cols-4">
          {/* Card 1: Sessions */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 shadow-xs">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Sessions Today</p>
              <h3 className="text-xl font-bold text-foreground mt-0.5">{stats.sessions_today}</h3>
            </div>
          </div>

          {/* Card 2: Orders */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 shadow-xs">
            <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-300">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Orders Placed</p>
              <h3 className="text-xl font-bold text-foreground mt-0.5">{stats.orders_today}</h3>
            </div>
          </div>

          {/* Card 3: Revenue */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 shadow-xs">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Sales Today</p>
              <h3 className="text-xl font-bold text-foreground mt-0.5 font-mono">RM {stats.revenue_today.toFixed(2)}</h3>
            </div>
          </div>

          {/* Card 4: Top product */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 shadow-xs">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="truncate">
              <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Top Seller</p>
              <h3 className="text-sm font-bold text-foreground truncate mt-1">
                {stats.top_products.length > 0 ? (
                  `${stats.top_products[0].name} (×${stats.top_products[0].quantity})`
                ) : (
                  "None"
                )}
              </h3>
            </div>
          </div>
        </section>

        {/* Tab Selection */}
        <div className="flex border-b border-border">
          <button
            onClick={() => setCurrentAdminTab("sessions")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              currentAdminTab === "sessions"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Sessions Audit
          </button>
          <button
            onClick={() => setCurrentAdminTab("products")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              currentAdminTab === "products"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Catalog Manager
          </button>
        </div>

        {/* Tab Content */}
        <section className="bg-transparent">
          {currentAdminTab === "sessions" ? (
            <SessionTable
              onSelectSession={(id, slug) => {
                setSelectedSessionId(id)
                setSelectedSessionSlug(slug)
              }}
            />
          ) : (
            <ProductTable />
          )}
        </section>
      </main>

      {/* Log Audit overlay */}
      <LogViewer
        sessionId={selectedSessionId}
        sessionSlug={selectedSessionSlug}
        onClose={() => {
          setSelectedSessionId(null)
          setSelectedSessionSlug(null)
          loadStats() // refresh stats in case of changes
        }}
      />
    </div>
  )
}
