import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Sun,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersPage } from './pages/CustomersPage';
import { ProductsPage } from './pages/ProductsPage';
import { BillsPage } from './pages/BillsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { SupplierOrdersPage } from './pages/SupplierOrdersPage';

type Tab = 'dashboard' | 'customers' | 'products' | 'bills' | 'payments' | 'orders';

const NAV_ITEMS: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'bills', label: 'Sales & Bills', icon: Receipt },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'products', label: 'Products & Stock', icon: Package },
  { id: 'payments', label: 'Payments & Dues', icon: Wallet },
  { id: 'orders', label: 'Supplier Orders', icon: Truck },
];

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('billingbee_sidebar_collapsed') === 'true';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('billingbee_theme') as 'light' | 'dark') || 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('billingbee_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('billingbee_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const currentTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';

  const selectTab = (tab: Tab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''} ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="brand">
          <img src="/branding-logo.jpg" alt="BillingBee" className="brand-logo" />
          <div className="brand-text">
            <div className="brand-title">BillingBee</div>
            <div className="brand-subtitle">Medical Shop Suite</div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <button
            className="mobile-menu-btn"
            style={{ marginLeft: 'auto' }}
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => selectTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                aria-label={item.label}
              >
                <Icon size={18} />
                <span className="nav-label">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="muted sidebar-footer" style={{ fontSize: '0.75rem', padding: '0 8px' }}>
          Shared NeonDB Cloud • MCP Connected
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu-btn" onClick={() => setSidebarOpen(true)}>
              <Menu size={18} />
            </button>
            <h1 className="page-title">{currentTitle}</h1>
          </div>
          <div className="topbar-actions">
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              title="Toggle light/dark theme"
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </header>

        <main className="content">
          {activeTab === 'dashboard' && <DashboardPage onNavigate={selectTab} />}
          {activeTab === 'customers' && <CustomersPage />}
          {activeTab === 'products' && <ProductsPage />}
          {activeTab === 'bills' && <BillsPage />}
          {activeTab === 'payments' && <PaymentsPage />}
          {activeTab === 'orders' && <SupplierOrdersPage />}
        </main>
      </div>
    </div>
  );
}
export default App;
