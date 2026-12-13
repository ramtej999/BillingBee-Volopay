import { FormEvent, useEffect, useState } from 'react';
import { Wallet, X } from 'lucide-react';
import { Customer, Payment, PaymentMethod, formatCurrency } from '@billingbee/shared';
import { api } from '../api/client';

export function PaymentsPage() {
  const [customersWithDues, setCustomersWithDues] = useState<Customer[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Payment modal
  const [payTarget, setPayTarget] = useState<Customer | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dueCusts, payList] = await Promise.all([
        api.listCustomers({ has_due: true }),
        api.listPayments(),
      ]);
      setCustomersWithDues(dueCusts);
      setPayments(payList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dues and payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openPaymentModal = (c: Customer) => {
    setPayTarget(c);
    setAmount(String(c.outstanding_due));
    setMethod('cash');
    setNotes('');
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      setSaving(true);
      setError(null);
      const result = await api.recordPayment({
        customer_id: payTarget.id,
        amount: Number(amount),
        payment_method: method,
        notes: notes || null,
      });
      setSuccess(
        `Recorded payment of ${formatCurrency(result.payment.amount)} for ${result.customer_name}. Remaining due: ${formatCurrency(result.remaining_due)}.`
      );
      setPayTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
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

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Outstanding Customer Dues ({customersWithDues.length})</h3>
        </div>
        {loading ? (
          <div className="empty-state">Loading dues...</div>
        ) : customersWithDues.length === 0 ? (
          <div className="empty-state">All customer balances are cleared!</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Outstanding Due</th>
                  <th>Last Updated</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {customersWithDues.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td>{c.phone}</td>
                    <td style={{ fontWeight: 700, color: 'var(--danger)' }}>
                      {formatCurrency(c.outstanding_due)}
                    </td>
                    <td className="muted">{new Date(c.updated_at).toLocaleString()}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => openPaymentModal(c)}
                      >
                        <Wallet size={14} /> Record Payment
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Payment History ({payments.length})</h3>
        </div>
        {loading ? (
          <div className="empty-state">Loading payments...</div>
        ) : payments.length === 0 ? (
          <div className="empty-state">No payments recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Bill #</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="muted">{new Date(p.created_at).toLocaleString()}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.customer_name}</div>
                      <div className="muted">{p.customer_phone}</div>
                    </td>
                    <td className="muted">{p.bill_number || 'Account Payment'}</td>
                    <td>
                      <span className="badge badge-neutral">{p.payment_method}</span>
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--success)' }}>
                      {formatCurrency(p.amount)}
                    </td>
                    <td className="muted">{p.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {payTarget && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3 className="modal-title">Record Payment — {payTarget.name}</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setPayTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={handleRecordPayment}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div className="muted">
                Current outstanding due: <strong>{formatCurrency(payTarget.outstanding_due)}</strong>
              </div>
              <div className="field">
                <label>Payment Amount (INR) *</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={payTarget.outstanding_due}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Payment Method</label>
                <select
                  className="select"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="field">
                <label>Notes</label>
                <input
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional payment reference"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPayTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
