import { useAppStore } from "../store/useAppStore"

// Compute API base url from current hostname for offline/LAN flexibility
const PROTOCOL = window.location.protocol
const HOSTNAME = window.location.hostname
export const API_BASE = `${PROTOCOL}//${HOSTNAME}:8000`
export const WS_BASE = `ws://${HOSTNAME}:8000`

export const useSession = () => {
  const adminToken = useAppStore((state) => state.adminToken)
  const setServerHealthy = useAppStore((state) => state.setServerHealthy)

  const getHeaders = (isAdmin = false) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }
    if (isAdmin) {
      headers["Authorization"] = `Bearer ${adminToken}`
    }
    return headers
  }

  const pingServer = async (): Promise<boolean> => {
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(2000) })
      const healthy = res.ok
      setServerHealthy(healthy)
      return healthy
    } catch {
      setServerHealthy(false)
      return false
    }
  }

  // --- Session Endpoints ---

  const createSession = async (slug?: string) => {
    const res = await fetch(`${API_BASE}/sessions`, {
      method: "POST",
      headers: getHeaders(),
      body: slug ? JSON.stringify({ slug }) : undefined,
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const getSession = async (id: string) => {
    const res = await fetch(`${API_BASE}/sessions/${id}`)
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const getSessionLogs = async (id: string) => {
    const res = await fetch(`${API_BASE}/sessions/${id}/logs`)
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const endSession = async (id: string) => {
    const res = await fetch(`${API_BASE}/sessions/${id}/end`, {
      method: "PATCH",
      headers: getHeaders(),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const checkoutSession = async (id: string, qrPayload: string) => {
    const res = await fetch(`${API_BASE}/sessions/${id}/checkout`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ qr_payload: qrPayload }),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  // --- Public Product Endpoints ---

  const getAvailableProducts = async () => {
    const res = await fetch(`${API_BASE}/products/available`)
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  // --- Admin Endpoints ---

  const getAdminSessions = async (statusFilter?: string, dateFilter?: string) => {
    let url = `${API_BASE}/admin/sessions`
    const params = new URLSearchParams()
    if (statusFilter) params.append("status_filter", statusFilter)
    if (dateFilter) params.append("date_filter", dateFilter)
    if (params.toString()) url += `?${params.toString()}`

    const res = await fetch(url, { headers: getHeaders(true) })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const getAdminStats = async () => {
    const res = await fetch(`${API_BASE}/admin/stats`, { headers: getHeaders(true) })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const getAllProducts = async () => {
    const res = await fetch(`${API_BASE}/products`, { headers: getHeaders(true) })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const createProduct = async (product: { code: string; name: string; description: string; price: number; available: boolean }) => {
    const res = await fetch(`${API_BASE}/products`, {
      method: "POST",
      headers: getHeaders(true),
      body: JSON.stringify(product),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const updateProduct = async (code: string, product: { name?: string; description?: string; price?: number; available?: boolean }) => {
    const res = await fetch(`${API_BASE}/products/${code}`, {
      method: "PUT",
      headers: getHeaders(true),
      body: JSON.stringify(product),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  const deleteProduct = async (code: string) => {
    const res = await fetch(`${API_BASE}/products/${code}`, {
      method: "DELETE",
      headers: getHeaders(true),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  }

  return {
    pingServer,
    createSession,
    getSession,
    getSessionLogs,
    endSession,
    checkoutSession,
    getAvailableProducts,
    getAdminSessions,
    getAdminStats,
    getAllProducts,
    createProduct,
    updateProduct,
    deleteProduct,
  }
}
