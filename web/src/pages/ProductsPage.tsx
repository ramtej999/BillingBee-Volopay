import { FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, Edit2, PackagePlus, Plus, Search, X } from 'lucide-react';
import { Product, formatCurrency, isLowStock } from '@billingbee/shared';
import { api } from '../api/client';

export function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('strip');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('0');
  const [threshold, setThreshold] = useState('10');
  const [saving, setSaving] = useState(false);

  // Restock Modal
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('10');

  const load = async (query = search, onlyLow = lowStockOnly) => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.listProducts({
        search: query || undefined,
        low_stock: onlyLow || undefined,
      });
      setProducts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('', false);
  }, []);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setSku('');
    setCategory('');
    setUnit('strip');
    setPrice('');
    setStock('0');
    setThreshold('10');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku || '');
    setCategory(p.category || '');
    setUnit(p.unit || 'unit');
    setPrice(String(p.price));
    setStock(String(p.stock));
    setThreshold(String(p.low_stock_threshold));
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const payload = {
        name,
        sku: sku || null,
        category: category || null,
        unit: unit || 'unit',
        price: Number(price),
        stock: parseInt(stock, 10),
        low_stock_threshold: parseInt(threshold, 10),
      };
      if (editing) {
        await api.updateProduct(editing.id, payload);
        setSuccess('Product updated successfully.');
      } else {
        await api.createProduct(payload);
        setSuccess('Product added successfully.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (e: FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    try {
      setSaving(true);
      setError(null);
      await api.restockProduct(restockTarget.id, parseInt(restockQty, 10));
      setSuccess(`Added ${restockQty} ${restockTarget.unit} to ${restockTarget.name}.`);
      setRestockTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restock failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm btn-secondary" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}
      {success && (
        <div className="alert alert-success">
          <span>{success}</span>
          <button className="btn btn-sm btn-secondary" onClick={() => setSuccess(null)}>
            Close
          </button>
        </div>
      )}

      <div className="toolbar">
        <form
          className="search-box"
          onSubmit={(e) => {
            e.preventDefault();
            load(search, lowStockOnly);
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <input
            placeholder="Search medicines by name, SKU, or category..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (e.target.value === '') load('', lowStockOnly);
            }}
          />
        </form>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className={`btn ${lowStockOnly ? 'btn-accent' : 'btn-secondary'}`}
            onClick={() => {
              const next = !lowStockOnly;
              setLowStockOnly(next);
              load(search, next);
            }}
          >
            <AlertTriangle size={15} /> Low Stock Only
          </button>
          <button className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading inventory...</div>
        ) : products.length === 0 ? (
          <div className="empty-state">No products found. Add products to your inventory.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category / SKU</th>
                  <th>Unit Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const low = isLowStock(p.stock, p.low_stock_threshold);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div className="muted">Unit: {p.unit}</div>
                      </td>
                      <td>
                        <div>{p.category || 'General'}</div>
                        {p.sku && <div className="muted">SKU: {p.sku}</div>}
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(p.price)}</td>
                      <td style={{ fontWeight: 600 }}>
                        {p.stock} {p.unit}
                      </td>
                      <td>
                        {p.stock === 0 ? (
                          <span className="badge badge-danger">Out of Stock</span>
                        ) : low ? (
                          <span className="badge badge-warning">
                            Low (&le; {p.low_stock_threshold})
                          </span>
                        ) : (
                          <span className="badge badge-success">In Stock</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-sm btn-secondary"
                            onClick={() => {
                              setRestockTarget(p);
                              setRestockQty('10');
                            }}
                          >
                            <PackagePlus size={14} /> Restock
                          </button>
                          <button className="btn btn-sm btn-secondary" onClick={() => openEdit(p)}>
                            <Edit2 size={14} /> Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <h3 className="modal-title">{editing ? 'Edit Product' : 'Add Product'}</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label>Product Name *</label>
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Paracetamol 500mg"
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Category</label>
                  <input
                    className="input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g., Analgesics"
                  />
                </div>
                <div className="field">
                  <label>SKU</label>
                  <input
                    className="input"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Optional SKU"
                  />
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Unit</label>
                  <input
                    className="input"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="strip / bottle / box"
                  />
                </div>
                <div className="field">
                  <label>Price (INR) *</label>
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Stock Quantity *</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    required
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Low-Stock Alert Threshold</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    required
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {restockTarget && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 className="modal-title">Restock {restockTarget.name}</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setRestockTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleRestock} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="muted">
                Current stock: <strong>{restockTarget.stock}</strong> {restockTarget.unit}
              </div>
              <div className="field">
                <label>Quantity to Add *</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRestockTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Updating...' : 'Add Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
