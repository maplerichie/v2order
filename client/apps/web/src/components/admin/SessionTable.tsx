import React, { useEffect, useState } from "react"
import { useSession } from "../../hooks/useSession"
import { Search, Eye, Filter } from "lucide-react"

interface SessionTableProps {
  onSelectSession: (id: string, slug: string) => void
}

export const SessionTable: React.FC<SessionTableProps> = ({ onSelectSession }) => {
  const { getAdminSessions } = useSession()

  const [sessions, setSessions] = useState<any[]>([])
  const [statusFilter, setStatusFilter] = useState<string>("")
  const [dateFilter, setDateFilter] = useState<string>("")
  const [isLoading, setIsLoading] = useState(false)

  const loadSessions = async () => {
    setIsLoading(true)
    try {
      const data = await getAdminSessions(statusFilter || undefined, dateFilter || undefined)
      setSessions(data)
    } catch (e) {
      console.error(e)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadSessions()
  }, [statusFilter, dateFilter])

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-secondary/20 p-4 rounded-xl border border-border">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
          <Filter className="h-4 w-4" /> Filters
        </div>
        
        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All Statuses</option>
          <option value="active">🟢 Active</option>
          <option value="ended">⚫ Ended</option>
          <option value="error">🔴 Error</option>
        </select>

        {/* Date Filter */}
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
        />

        <button
          onClick={loadSessions}
          className="ml-auto rounded-lg bg-secondary hover:bg-secondary/80 px-3 py-1.5 text-xs font-semibold border border-border"
        >
          Refresh
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-secondary/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border">
            <tr>
              <th className="p-4">Status</th>
              <th className="p-4">Slug</th>
              <th className="p-4">Created At</th>
              <th className="p-4 text-center">Items</th>
              <th className="p-4 text-right">Total</th>
              <th className="p-4 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  Loading sessions...
                </td>
              </tr>
            ) : sessions.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  No sessions found matching filters.
                </td>
              </tr>
            ) : (
              sessions.map((s) => (
                <tr key={s.id} className="hover:bg-secondary/10 transition-colors">
                  <td className="p-4">
                    <span className="flex items-center gap-1.5">
                      {s.status === "active" && (
                        <>
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Active</span>
                        </>
                      )}
                      {s.status === "ended" && (
                        <>
                          <span className="h-2 w-2 rounded-full bg-zinc-400" />
                          <span className="text-xs font-medium text-zinc-500">Ended</span>
                        </>
                      )}
                      {s.status === "error" && (
                        <>
                          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                          <span className="text-xs font-medium text-rose-600 dark:text-rose-400">Error</span>
                        </>
                      )}
                    </span>
                  </td>
                  <td className="p-4 font-semibold text-foreground font-mono">{s.slug}</td>
                  <td className="p-4 text-xs text-muted-foreground">
                    {new Date(s.created_at).toLocaleString()}
                  </td>
                  <td className="p-4 text-center font-medium">{s.item_count}</td>
                  <td className="p-4 text-right font-bold text-foreground font-mono">
                    RM {s.total.toFixed(2)}
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => onSelectSession(s.id, s.slug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border hover:bg-secondary/80 px-2.5 py-1 text-xs font-semibold transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5" /> View logs
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
