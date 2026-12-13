import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Eye, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Bill,
  Customer,
  PaymentMethod,
  Product,
  calculateBillPaymentBreakdown,
  calculateBillSubtotal,
  formatCurrency,
} from '@billingbee/shared';
import { api } from '../api/client';

interface BillLineDraft {
  key: string;
  product_id: string;
  quantity: number;
}

export function BillsPage() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create Bill Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState<BillLineDraft[]>([
    { key: String(Date.now()), product_id: '', quantity: 1 },
  ]);
  const [paymentMode, setPaymentMode] = useState<'paid' | 'unpaid' | 'partial'>('paid');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // View Bill Details Modal
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);

  const load = async (query = search, status = statusFilter) => {
    try {
      setLoading(true);
      setError(null);
      const [billsData, custData, prodData] = await Promise.all([
        api.listBills({
          search: query || undefined,
          payment_status: status || undefined,
        }),
        api.listCustomers(),
        api.listProducts(),
      ]);
      setBills(billsData);
      setCustomers(custData);
      setProducts(prodData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bills');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('', '');
  }, []);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId]
  );

  const previewSummary = useMemo(() => {
    try {
      const validLines = lines
        .filter((l) => l.product_id && l.quantity >= 1)
        .map((l) => {
          const p = productMap.get(l.product_id);
          return {
            unit_price: p ? p.price : 0,
            quantity: l.quantity,
          };
        });
      if (validLines.length === 0) return null;
      const subtotal = calculateBillSubtotal(validLines);
      const prevDue = selectedCustomer?.outstanding_due || 0;
      const paidVal =
        paymentMode === 'paid'
          ? subtotal
          : paymentMode === 'unpaid'
          ? 0
          : Number(amountPaid) || 0;
      return calculateBillPaymentBreakdown(subtotal, prevDue, paidVal, paymentMode === 'paid');
    } catch {
      return null;
    }
  }, [lines, productMap, selectedCustomer, paymentMode, amountPaid]);

  const openCreateModal = () => {
    setCustomerId(customers[0]?.id || '');
    setLines([{ key: String(Date.now()), product_id: products[0]?.id || '', quantity: 1 }]);
    setPaymentMode('paid');
    setAmountPaid('');
    setPaymentMethod('cash');
    setNotes('');
    setCreateOpen(true);
  };

  const handleCreateBill = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);

      const items = lines
        .filter((l) => l.product_id)
        .map((l) => ({ product_id: l.product_id, quantity: Number(l.quantity) }));

      if (!customerId) throw new Error('Please select a customer.');
      if (items.length === 0) throw new Error('Please add at least one product.');

      const payload: Parameters<typeof api.createBill>[0] = {
        customer_id: customerId,
        items,
        payment_method: paymentMethod,
        notes: notes || null,
      };

      if (paymentMode === 'paid') {
        payload.mark_as_paid = true;
      } else if (paymentMode === 'unpaid') {
        payload.amount_paid = 0;
      } else {
        payload.amount_paid = Number(amountPaid) || 0;
      }

      const created = await api.createBill(payload);
      setSuccess(`Bill ${created.bill_number} created (${formatCurrency(created.total_amount)}).`);
      setCreateOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bill');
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
            load(search, statusFilter);
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <input
            placeholder="Search bill #, customer name, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (e.target.value === '') load('', statusFilter);
            }}
          />
        </form>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              load(search, e.target.value);
            }}
          >
            <option value="">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="unpaid">Unpaid</option>
          </select>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Create Bill
          </button>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading bills...</div>
        ) : bills.length === 0 ? (
          <div className="empty-state">No bills found. Create your first bill!</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bill #</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{bill.bill_number}</div>
                      <div className="muted">{new Date(bill.created_at).toLocaleString()}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{bill.customer_name}</div>
                      <div className="muted">{bill.customer_phone}</div>
                    </td>
                    <td className="muted">{bill.items?.length || 0} item(s)</td>
                    <td style={{ fontWeight: 600 }}>{formatCurrency(bill.total_amount)}</td>
                    <td>{formatCurrency(bill.amount_paid)}</td>
                    <td style={{ color: bill.balance_due > 0 ? 'var(--danger)' : 'inherit' }}>
                      {formatCurrency(bill.balance_due)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          bill.payment_status === 'paid'
                            ? 'badge-success'
                            : bill.payment_status === 'partial'
                            ? 'badge-warning'
                            : 'badge-danger'
                        }`}
                      >
                        {bill.payment_status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => setSelectedBill(bill)}
                      >
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {createOpen && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <h3 className="modal-title">Create New Bill</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setCreateOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={handleCreateBill}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              <div className="field">
                <label>Customer *</label>
                <select
                  className="select"
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) — Due: {formatCurrency(c.outstanding_due)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8,
                  }}
                >
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Products *
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() =>
                      setLines([
                        ...lines,
                        { key: String(Date.now() + Math.random()), product_id: '', quantity: 1 },
                      ])
                    }
                  >
                    <Plus size={14} /> Add Line
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {lines.map((line) => {
                    const p = productMap.get(line.product_id);
                    return (
                      <div
                        key={line.key}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 90px 100px 36px',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <select
                          className="select"
                          required
                          value={line.product_id}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, product_id: e.target.value } : l
                              )
                            )
                          }
                        >
                          <option value="">Select product...</option>
                          {products.map((prod) => (
                            <option key={prod.id} value={prod.id} disabled={prod.stock === 0}>
                              {prod.name} ({formatCurrency(prod.price)} | Stock: {prod.stock})
                            </option>
                          ))}
                        </select>
                        <input
                          className="input"
                          type="number"
                          min="1"
                          max={p ? p.stock : undefined}
                          required
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key
                                  ? { ...l, quantity: parseInt(e.target.value, 10) || 1 }
                                  : l
                              )
                            )
                          }
                        />
                        <div style={{ fontWeight: 600, textAlign: 'right' }}>
                          {p ? formatCurrency(p.price * line.quantity) : '—'}
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          disabled={lines.length === 1}
                          onClick={() => setLines(lines.filter((l) => l.key !== line.key))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label>Payment Mode</label>
                  <select
                    className="select"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as 'paid' | 'unpaid' | 'partial')}
                  >
                    <option value="paid">Paid in Full</option>
                    <option value="partial">Partial Payment</option>
                    <option value="unpaid">Credit (Unpaid / Add to Due)</option>
                  </select>
                </div>

                {paymentMode === 'partial' && (
                  <div className="field">
                    <label>Amount Paid (INR)</label>
                    <input
                      className="input"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value)}
                    />
                  </div>
                )}

                {paymentMode !== 'unpaid' && (
                  <div className="field">
                    <label>Payment Method</label>
                    <select
                      className="select"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="field">
                <label>Notes</label>
                <input
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional prescription or bill note"
                />
              </div>

              {previewSummary && (
                <div className="card" style={{ background: 'var(--bg)', padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span className="muted">Bill Total (verified on server)</span>
                    <strong>{formatCurrency(previewSummary.total_amount)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span className="muted">Amount Paid Now</span>
                    <strong style={{ color: 'var(--success)' }}>
                      {formatCurrency(previewSummary.amount_paid)}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="muted">Customer New Outstanding Due</span>
                    <strong
                      style={{
                        color:
                          previewSummary.new_customer_due > 0 ? 'var(--danger)' : 'var(--success)',
                      }}
                    >
                      {formatCurrency(previewSummary.new_customer_due)}
                    </strong>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Creating Bill...' : 'Confirm & Save Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedBill && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <h3 className="modal-title">Bill {selectedBill.bill_number}</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setSelectedBill(null)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{selectedBill.customer_name}</div>
                  <div className="muted">{selectedBill.customer_phone}</div>
                  <div className="muted">{new Date(selectedBill.created_at).toLocaleString()}</div>
                </div>
                <span
                  className={`badge ${
                    selectedBill.payment_status === 'paid'
                      ? 'badge-success'
                      : selectedBill.payment_status === 'partial'
                      ? 'badge-warning'
                      : 'badge-danger'
                  }`}
                >
                  {selectedBill.payment_status.toUpperCase()}
                </span>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Qty</th>
                      <th>Unit Price</th>
                      <th>Line Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedBill.items || []).map((item) => (
                      <tr key={item.id}>
                        <td style={{ fontWeight: 600 }}>{item.product_name}</td>
                        <td>{item.quantity}</td>
                        <td>{formatCurrency(item.unit_price)}</td>
                        <td style={{ fontWeight: 600 }}>{formatCurrency(item.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card" style={{ background: 'var(--bg)', padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span>Bill Total</span>
                  <strong>{formatCurrency(selectedBill.total_amount)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span>Amount Paid</span>
                  <strong style={{ color: 'var(--success)' }}>
                    {formatCurrency(selectedBill.amount_paid)}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Balance Due</span>
                  <strong style={{ color: selectedBill.balance_due > 0 ? 'var(--danger)' : 'inherit' }}>
                    {formatCurrency(selectedBill.balance_due)}
                  </strong>
                </div>
              </div>
              {selectedBill.notes && <div className="muted">Notes: {selectedBill.notes}</div>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
