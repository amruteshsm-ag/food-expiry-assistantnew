import React from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  PlusSquare,
  Layers,
  ScanLine,
  BellRing,
  Bot,
  BarChart3,
  Users,
  Store,
  Settings,
  UserCircle,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { APP_NAME, APP_SUBTITLE, ROLE_LABELS, ROLES } from '../utils/constants';
import './AppLayout.css';

const NAV_SECTIONS = [
  {
    label: 'Operations',
    items: [
      { to: '/dashboard', label: 'Main Dashboard', icon: LayoutDashboard },
      { to: '/inventory', label: 'Inventory Management', icon: Package },
      { to: '/products/new', label: 'Add Product', icon: PlusSquare },
      { to: '/batches', label: 'Batch Management', icon: Layers },
      { to: '/scanner', label: 'OCR Product Scanner', icon: ScanLine },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/alerts', label: 'Expiry Alerts', icon: BellRing },
      {
        to: '/assistant',
        label: 'AI Chat Assistant',
        icon: Bot,
        roles: [ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER, ROLES.INVENTORY_STAFF],
      },
      {
        to: '/reports',
        label: 'Analytics & Reports',
        icon: BarChart3,
        roles: [ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER],
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        to: '/users',
        label: 'User Management',
        icon: Users,
        roles: [ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER],
      },
      { to: '/stores', label: 'Store Management', icon: Store },
      {
        to: '/settings',
        label: 'Settings',
        icon: Settings,
        roles: [ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER],
      },
      { to: '/profile', label: 'My Profile', icon: UserCircle },
    ],
  },
];

const ROUTE_TITLES = {
  '/': 'Main Dashboard',
  '/dashboard': 'Main Dashboard',
  '/inventory': 'Inventory Management',
  '/products/new': 'Add Product',
  '/batches': 'Batch Management',
  '/scanner': 'OCR Product Scanner',
  '/alerts': 'Expiry Alerts',
  '/assistant': 'AI Chat Assistant',
  '/reports': 'Analytics & Reports',
  '/users': 'User Management',
  '/stores': 'Store Management',
  '/settings': 'Settings',
  '/profile': 'My Profile',
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const pageTitle = ROUTE_TITLES[location.pathname] || APP_NAME;

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-brand-mark">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="sidebar-brand-title">{APP_NAME}</div>
            <div className="sidebar-brand-sub">{APP_SUBTITLE}</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary Navigation">
          {NAV_SECTIONS.map((section) => {
            const visibleItems = section.items.filter(
              (item) => !item.roles || (user && item.roles.includes(user.role))
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={section.label}>
                <div className="sidebar-section-label">{section.label}</div>
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `sidebar-link${isActive ? ' active' : ''}`
                      }
                    >
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          Phase 10: Production Ready
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <h1 className="topbar-title">{pageTitle}</h1>
          <div className="topbar-meta">
            <span className="badge badge-neutral">
              {user?.store ? `${user.store.code} · ${user.store.name}` : 'All Stores (HQ)'}
            </span>
            <Link to="/profile" style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
              {user?.full_name}
            </Link>
            <span className="badge badge-success">
              {ROLE_LABELS[user?.role] || user?.role}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
              <LogOut size={13} />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
