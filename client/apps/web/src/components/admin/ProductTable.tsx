import React, { useEffect, useState } from "react"
import { useSession } from "../../hooks/useSession"
import { Plus, Edit2, ToggleLeft, ToggleRight, Trash2, Check, X } from "lucide-react"

export const ProductTable: React.FC = () => {
  const { getAllProducts, createProduct, updateProduct, deleteProduct } = useSession()

  const [products, setProducts] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  
  // Form states
  const [editingCode, setEditingCode] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [price, setPrice] = useState("")
  const [available, setAvailable] = useState(true)

  const loadProducts = async () => {
    setIsLoading(true)
    try {
      const data = await getAllProducts()
      setProducts(data)
    } catch (e) {
      console.error(e)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadProducts()
  }, [])

  const handleToggleAvailable = async (prod: any) => {
    try {
      await updateProduct(prod.code, { available: !prod.available })
      loadProducts()
    } catch (e: any) {
      alert("Failed to toggle availability: " + e.message)
    }
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code || !name || !price) {
      alert("Please fill all required fields.")
      return
    }

    try {
      if (editingCode) {
        // Update product
        await updateProduct(editingCode, {
          name,
          description,
          price: parseFloat(price),
          available
        })
      } else {
        // Create product
        await createProduct({
          code,
          name,
          description,
          price: parseFloat(price),
          available
        })
      }
      setIsModalOpen(false)
      resetForm()
      loadProducts()
    } catch (err: any) {
      alert("Failed to save product: " + err.message)
    }
  }

  const handleStartEdit = (prod: any) => {
    setEditingCode(prod.code)
    setCode(prod.code)
    setName(prod.name)
    setDescription(prod.description || "")
    setPrice(prod.price.toString())
    setAvailable(prod.available)
    setIsModalOpen(true)
  }

  const handleSoftDelete = async (code: string) => {
    if (!window.confirm(`Are you sure you want to disable product ${code}?`)) return
    try {
      await deleteProduct(code)
      loadProducts()
    } catch (e: any) {
      alert("Failed to disable product: " + e.message)
    }
  }

  const resetForm = () => {
    setEditingCode(null)
    setCode("")
    setName("")
    setDescription("")
    setPrice("")
    setAvailable(true)
  }

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex justify-between items-center">
        <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Catalog Products</h4>
        <button
          onClick={() => {
            resetForm()
            setIsModalOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/95 px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="h-4 w-4" /> Add Product
        </button>
      </div>

      {/* Table grid */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-secondary/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border">
            <tr>
              <th className="p-4">Code</th>
              <th className="p-4">Name</th>
              <th className="p-4">Description</th>
              <th className="p-4 text-right">Price</th>
              <th className="p-4 text-center">Status</th>
              <th className="p-4 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  Loading catalog...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  Catalog is empty. Add a product to get started.
                </td>
              </tr>
            ) : (
              products.map((p) => (
                <tr key={p.code} className="hover:bg-secondary/10 transition-colors">
                  <td className="p-4 font-mono font-bold text-foreground text-xs">{p.code}</td>
                  <td className="p-4 font-semibold text-foreground">{p.name}</td>
                  <td className="p-4 text-xs text-muted-foreground max-w-xs truncate" title={p.description}>
                    {p.description || "—"}
                  </td>
                  <td className="p-4 text-right font-mono font-bold text-foreground">
                    RM {p.price.toFixed(2)}
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => handleToggleAvailable(p)}
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                        p.available
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900"
                          : "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700"
                      }`}
                    >
                      {p.available ? "Active" : "Disabled"}
                    </button>
                  </td>
                  <td className="p-4 text-center space-x-1.5">
                    <button
                      onClick={() => handleStartEdit(p)}
                      className="inline-flex items-center gap-1 rounded-md border border-border hover:bg-secondary/80 px-2 py-1 text-xs font-semibold transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleSoftDelete(p.code)}
                      disabled={!p.available}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-950 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 disabled:opacity-50 px-2 py-1 text-xs font-semibold transition-colors"
                      title="Soft Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Disable
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={() => setIsModalOpen(false)} />
          
          <form
            onSubmit={handleSaveProduct}
            className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-bold text-foreground">
                {editingCode ? `Edit Product: ${editingCode}` : "Add New Product"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-full p-1 hover:bg-secondary text-muted-foreground"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              {/* Product Code */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase">Product Code *</label>
                <input
                  type="text"
                  required
                  disabled={!!editingCode}
                  placeholder="e.g. B-CLASSIC"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))}
                  className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 font-mono"
                />
              </div>

              {/* Product Name */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Classic Beef Burger"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase">Description</label>
                <textarea
                  placeholder="Product description for fuzzy matching..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary h-20 resize-none"
                />
              </div>

              {/* Price */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase">Price (RM) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.00"
                  required
                  placeholder="8.50"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                />
              </div>

              {/* Status Toggle */}
              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Available (Active)</span>
                <button
                  type="button"
                  onClick={() => setAvailable(!available)}
                  className="text-primary hover:text-primary/85 transition-colors"
                >
                  {available ? (
                    <ToggleRight className="h-9 w-9 text-emerald-500" />
                  ) : (
                    <ToggleLeft className="h-9 w-9 text-zinc-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="flex-1 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 px-3 py-2 text-sm font-semibold transition-colors shadow-xs"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
