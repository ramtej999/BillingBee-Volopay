import { FormEvent, useEffect, useState } from 'react';
import { Edit2, Eye, Plus, Search, X } from 'lucide-react';
import { Customer, CustomerDetails, formatCurrency } from '@billingbee/shared';
import { api } from '../api/client';

export function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);

  // Details modal
  const [details, setDetails] = useState<CustomerDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const load = async (query = search) => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.listCustomers({ search: query || undefined });
      setCustomers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('');
  }, []);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email || '');
    setAddress(c.address || '');
    setModalOpen(true);
  };

  const openDetails = async (c: Customer) => {
    try {
      setDetailsLoading(true);
      setError(null);
      const data = await api.getCustomerDetails(c.id);
      setDetails(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer details');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      if (editing) {
        await api.updateCustomer(editing.id, {
          name,
          phone,
          email: email || null,
          address: address || null,
        });
        setSuccess('Customer updated successfully.');
      } else {
        await api.createCustomer({
          name,
          phone,
          email: email || null,
          address: address || null,
        });
        setSuccess('Customer added successfully.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer');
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
            load(search);
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <input
            placeholder="Search by name, phone, or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (e.target.value === '') load('');
            }}
          />
        </form>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => load(search)}>
            Search
          </button>
          <button className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Customer
          </button>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading customers...</div>
        ) : customers.length === 0 ? (
          <div className="empty-state">No customers found. Add a customer to get started.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email / Address</th>
                  <th>Outstanding Due</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td>{c.phone}</td>
                    <td>
                      <div>{c.email || '—'}</div>
                      {c.address && <div className="muted">{c.address}</div>}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          c.outstanding_due > 0 ? 'badge-danger' : 'badge-success'
                        }`}
                      >
                        {formatCurrency(c.outstanding_due)}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-sm btn-secondary" onClick={() => openDetails(c)}>
                          <Eye size={14} /> Details
                        </button>
                        <button className="btn btn-sm btn-secondary" onClick={() => openEdit(c)}>
                          <Edit2 size={14} /> Edit
                        </button>
                      </div>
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
              <h3 className="modal-title">{editing ? 'Edit Customer' : 'Add Customer'}</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label>Customer Name *</label>
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Aarav Sharma"
                />
              </div>
              <div className="field">
                <label>Phone Number (10-15 digits) *</label>
                <input
                  className="input"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g., 9876543210"
                />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="optional@email.com"
                />
              </div>
              <div className="field">
                <label>Address</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Optional street / city"
                />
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
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {(details || detailsLoading) && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 720 }}>
            <div className="modal-header">
              <h3 className="modal-title">
                {details ? `${details.customer.name} — History & Dues` : 'Loading details...'}
              </h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setDetails(null)}>
                <X size={16} />
              </button>
            </div>
            {detailsLoading || !details ? (
              <div className="empty-state">Loading customer history...</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="card" style={{ background: 'var(--bg)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{details.customer.name}</div>
                      <div className="muted">Phone: {details.customer.phone}</div>
                      {details.customer.email && <div className="muted">Email: {details.customer.email}</div>}
                      {details.customer.address && <div className="muted">Address: {details.customer.address}</div>}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="muted">Outstanding Due</div>
                      <div
                        style={{
                          fontSize: '1.35rem',
                          fontWeight: 700,
                          color: details.customer.outstanding_due > 0 ? 'var(--danger)' : 'var(--success)',
                        }}
                      >
                        {formatCurrency(details.customer.outstanding_due)}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 style={{ margin: '0 0 8px' }}>Bills ({details.bills.length})</h4>
                  {details.bills.length === 0 ? (
                    <div className="muted">No bills for this customer.</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Bill #</th>
                            <th>Date</th>
                            <th>Total</th>
                            <th>Paid</th>
                            <th>Due</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {details.bills.map((b) => (
                            <tr key={b.id}>
                              <td style={{ fontWeight: 600 }}>{b.bill_number}</td>
                              <td className="muted">{new Date(b.created_at).toLocaleDateString()}</td>
                              <td>{formatCurrency(b.total_amount)}</td>
                              <td>{formatCurrency(b.amount_paid)}</td>
                              <td>{formatCurrency(b.balance_due)}</td>
                              <td>
                                <span
                                  className={`badge ${
                                    b.payment_status === 'paid'
                                      ? 'badge-success'
                                      : b.payment_status === 'partial'
                                      ? 'badge-warning'
                                      : 'badge-danger'
                                  }`}
                                >
                                  {b.payment_status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 style={{ margin: '0 0 8px' }}>Payments ({details.payments.length})</h4>
                  {details.payments.length === 0 ? (
                    <div className="muted">No payments recorded.</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Amount</th>
                            <th>Method</th>
                            <th>Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {details.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="muted">{new Date(p.created_at).toLocaleString()}</td>
                              <td style={{ fontWeight: 600, color: 'var(--success)' }}>
                                {formatCurrency(p.amount)}
                              </td>
                              <td>{p.payment_method}</td>
                              <td className="muted">{p.notes || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
