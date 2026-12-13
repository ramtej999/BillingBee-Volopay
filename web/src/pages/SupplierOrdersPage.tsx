import { FormEvent, useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { SupplierOrder, SupplierOrderStatus } from '@billingbee/shared';
import { api } from '../api/client';

export function SupplierOrdersPage() {
  const [orders, setOrders] = useState<SupplierOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ key: '1', product_name: '', quantity: 10 }]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.listSupplierOrders();
      setOrders(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load supplier orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      await api.createSupplierOrder({
        supplier_name: supplierName,
        supplier_phone: supplierPhone,
        notes: notes || null,
        items: items.map((i) => ({ product_name: i.product_name, quantity: Number(i.quantity) })),
      });
      setSuccess('Supplier order created.');
      setModalOpen(false);
      setSupplierName('');
      setSupplierPhone('');
      setNotes('');
      setItems([{ key: String(Date.now()), product_name: '', quantity: 10 }]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create supplier order');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: SupplierOrderStatus) => {
    try {
      setError(null);
      await api.updateSupplierOrderStatus(id, status);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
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
        <div className="muted">Restock purchase orders for medical distributors & suppliers</div>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={16} /> New Supplier Order
        </button>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading supplier orders...</div>
        ) : orders.length === 0 ? (
          <div className="empty-state">No supplier orders yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>Items</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="muted">{new Date(order.created_at).toLocaleString()}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{order.supplier_name}</div>
                      <div className="muted">{order.supplier_phone}</div>
                    </td>
                    <td>
                      {(order.items || []).map((it) => (
                        <div key={it.id}>
                          {it.product_name} × <strong>{it.quantity}</strong>
                        </div>
                      ))}
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ width: 'auto', padding: '6px 10px' }}
                        value={order.status}
                        onChange={(e) =>
                          handleStatusChange(order.id, e.target.value as SupplierOrderStatus)
                        }
                      >
                        <option value="pending">Pending</option>
                        <option value="ordered">Ordered</option>
                        <option value="received">Received</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <h3 className="modal-title">Create Supplier Order</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-grid">
                <div className="field">
                  <label>Supplier Name *</label>
                  <input
                    className="input"
                    required
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g., MedPlus Distributors"
                  />
                </div>
                <div className="field">
                  <label>Supplier Phone *</label>
                  <input
                    className="input"
                    required
                    value={supplierPhone}
                    onChange={(e) => setSupplierPhone(e.target.value)}
                    placeholder="10-digit phone"
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Order Items *
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() =>
                      setItems([...items, { key: String(Date.now()), product_name: '', quantity: 10 }])
                    }
                  >
                    <Plus size={14} /> Add Item
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {items.map((item) => (
                    <div
                      key={item.key}
                      style={{ display: 'grid', gridTemplateColumns: '1fr 100px 36px', gap: 8 }}
                    >
                      <input
                        className="input"
                        required
                        placeholder="Medicine / item name"
                        value={item.product_name}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((i) =>
                              i.key === item.key ? { ...i, product_name: e.target.value } : i
                            )
                          )
                        }
                      />
                      <input
                        className="input"
                        type="number"
                        min="1"
                        required
                        value={item.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((i) =>
                              i.key === item.key
                                ? { ...i, quantity: parseInt(e.target.value, 10) || 1 }
                                : i
                            )
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={items.length === 1}
                        onClick={() => setItems(items.filter((i) => i.key !== item.key))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Notes</label>
                <input
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional delivery instructions"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
