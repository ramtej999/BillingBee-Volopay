import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  IndianRupee,
  Package,
  Receipt,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react';
import { DashboardSummary, formatCurrency } from '@billingbee/shared';
import { api } from '../api/client';

interface Props {
  onNavigate: (tab: 'dashboard' | 'customers' | 'products' | 'bills' | 'payments' | 'orders') => void;
}

export function DashboardPage({ onNavigate }: Props) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getDashboard();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !summary) {
    return <div className="card empty-state">Loading BillingBee dashboard...</div>;
  }

  return (
    <>
      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm btn-secondary" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {summary && (
        <>
          <div className="toolbar">
            <div className="muted">Live overview synced with NeonDB PostgreSQL</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={load}>
                <RefreshCw size={15} /> Refresh
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => onNavigate('bills')}>
                <Receipt size={15} /> New Bill
              </button>
            </div>
          </div>

          <div className="stats-grid">
            <div className="card stat-card">
              <div className="stat-header">
                <span>Total Sales</span>
                <IndianRupee size={16} />
              </div>
              <div className="stat-value">{formatCurrency(summary.total_sales)}</div>
              <div className="muted">{summary.total_bills} bills generated</div>
            </div>

            <div className="card stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('customers')}>
              <div className="stat-header">
                <span>Total Customers</span>
                <Users size={16} />
              </div>
              <div className="stat-value">{summary.total_customers}</div>
              <div className="muted">Registered shop customers</div>
            </div>

            <div className="card stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('products')}>
              <div className="stat-header">
                <span>Total Products</span>
                <Package size={16} />
              </div>
              <div className="stat-value">{summary.total_products}</div>
              <div className="muted">
                {summary.low_stock_count > 0 ? (
                  <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
                    {summary.low_stock_count} low-stock alerts
                  </span>
                ) : (
                  'All stock levels healthy'
                )}
              </div>
            </div>

            <div className="card stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('payments')}>
              <div className="stat-header">
                <span>Outstanding Dues</span>
                <Wallet size={16} />
              </div>
              <div className="stat-value" style={{ color: summary.outstanding_dues > 0 ? 'var(--danger)' : 'var(--success)' }}>
                {formatCurrency(summary.outstanding_dues)}
              </div>
              <div className="muted">Pending customer credit</div>
            </div>
          </div>

          <div className="two-col">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Recent Bills</h3>
                <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('bills')}>
                  View All
                </button>
              </div>
              {summary.recent_bills.length === 0 ? (
                <div className="empty-state">No bills yet. Create your first bill!</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Bill #</th>
                        <th>Customer</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.recent_bills.map((bill) => (
                        <tr key={bill.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{bill.bill_number}</div>
                            <div className="muted">{new Date(bill.created_at).toLocaleDateString()}</div>
                          </td>
                          <td>
                            <div>{bill.customer_name}</div>
                            <div className="muted">{bill.customer_phone}</div>
                          </td>
                          <td style={{ fontWeight: 600 }}>{formatCurrency(bill.total_amount)}</td>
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
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Low-Stock Alerts</h3>
                <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('products')}>
                  Manage Stock
                </button>
              </div>
              {summary.low_stock_products.length === 0 ? (
                <div className="empty-state">No low-stock products right now.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Stock</th>
                        <th>Threshold</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.low_stock_products.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{p.name}</div>
                            <div className="muted">{p.category || p.unit}</div>
                          </td>
                          <td>
                            <span className={`badge ${p.stock === 0 ? 'badge-danger' : 'badge-warning'}`}>
                              <AlertTriangle size={12} /> {p.stock} {p.unit}
                            </span>
                          </td>
                          <td className="muted">{p.low_stock_threshold}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Recent Payments</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('payments')}>
                All Payments
              </button>
            </div>
            {summary.recent_payments.length === 0 ? (
              <div className="empty-state">No payments recorded yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Customer</th>
                      <th>Method</th>
                      <th>Bill #</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recent_payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="muted">{new Date(pay.created_at).toLocaleString()}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{pay.customer_name}</div>
                          <div className="muted">{pay.customer_phone}</div>
                        </td>
                        <td>
                          <span className="badge badge-neutral">{pay.payment_method}</span>
                        </td>
                        <td className="muted">{pay.bill_number || 'Account Payment'}</td>
                        <td style={{ fontWeight: 600, color: 'var(--success)' }}>
                          {formatCurrency(pay.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
