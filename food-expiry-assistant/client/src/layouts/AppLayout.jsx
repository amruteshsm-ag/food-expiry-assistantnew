import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ScanLine,
  BellRing,
  Bot,
  ShieldCheck,
  UserCircle,
  ChevronDown,
  LogOut,
  Settings,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/apiClient';
import { APP_NAME, APP_SUBTITLE, EXPIRY_THRESHOLDS_DEFAULT } from '../utils/constants';
import './AppLayout.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/scanner', label: 'Scan Product', icon: ScanLine },
  { to: '/alerts', label: 'Expiry Alerts', icon: BellRing },
  { to: '/assistant', label: 'AI Assistant', icon: Bot },
];

const ROUTE_TITLES = {
  '/dashboard': 'Dashboard',
  '/inventory': 'Inventory',
  '/scanner': 'Scan Product',
  '/alerts': 'Expiry Alerts',
  '/assistant': 'AI Assistant',
};

export default function AppLayout() {
  const { user, logout, setUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [accountMsg, setAccountMsg] = useState('');
  const [accountErr, setAccountErr] = useState('');

  const pageTitle = ROUTE_TITLES[location.pathname] || APP_NAME;

  function openAccountModal() {
    setFullName(user?.full_name || '');
    setNewPassword('');
    setAccountMsg('');
    setAccountErr('');
    setMenuOpen(false);
    setAccountModalOpen(true);
  }

  async function handleSaveAccount(e) {
    e.preventDefault();
    setSaving(true);
    setAccountMsg('');
    setAccountErr('');
    try {
      const payload = { fullName };
      if (newPassword.trim()) payload.newPassword = newPassword;
      const res = await authApi.updateMe(payload);
      setUser(res.data.user);
      setNewPassword('');
      setAccountMsg('Account details updated.');
    } catch (err) {
      setAccountErr(err.message || 'Failed to update account.');
    } finally {
      setSaving(false);
    }
  }

  function handleSignOut() {
    logout();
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

        <nav className="sidebar-nav" aria-label="Main Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `sidebar-link${isActive ? ' active' : ''}`
                }
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {user?.store ? user.store.name : 'Retail Store'}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <h1 className="topbar-title">{pageTitle}</h1>

          <div className="topbar-actions">
            <Link to="/scanner" className="btn btn-primary btn-sm">
              <ScanLine size={14} />
              <span>Scan Product</span>
            </Link>

            <Link to="/assistant" className="btn btn-secondary btn-sm">
              <Bot size={14} />
              <span>Ask AI</span>
            </Link>

            <button
              type="button"
              className="account-menu-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <UserCircle size={16} />
              <span>{user?.full_name || 'Account'}</span>
              <ChevronDown size={13} />
            </button>

            {menuOpen && (
              <div className="account-dropdown">
                <div className="account-dropdown-header">
                  <strong>{user?.full_name}</strong>
                  <div>{user?.store?.name || 'Assigned Store'}</div>
                </div>
                <button
                  type="button"
                  className="account-dropdown-item"
                  onClick={openAccountModal}
                >
                  <Settings size={14} />
                  <span>Profile &amp; Settings</span>
                </button>
                <button
                  type="button"
                  className="account-dropdown-item"
                  onClick={handleSignOut}
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      {accountModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 39, 68, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 50,
          }}
        >
          <div className="panel" style={{ width: '100%', maxWidth: '440px' }}>
            <div className="panel-header">
              <h2 className="panel-title">Account &amp; Store Settings</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAccountModalOpen(false)}
              >
                Close
              </button>
            </div>
            <div className="panel-body">
              <form onSubmit={handleSaveAccount} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {accountErr && <div className="alert alert-danger">{accountErr}</div>}
                {accountMsg && <div className="alert alert-success">{accountMsg}</div>}

                <div className="form-field">
                  <label className="form-label">Store</label>
                  <input
                    className="form-input"
                    value={user?.store ? `${user.store.name} (${user.store.code})` : ''}
                    disabled
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Email</label>
                  <input className="form-input" value={user?.email || ''} disabled />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="acct-name">Your Name</label>
                  <input
                    id="acct-name"
                    className="form-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="acct-pwd">New Password (Optional)</label>
                  <input
                    id="acct-pwd"
                    type="password"
                    className="form-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                  />
                </div>
                <div className="alert alert-info" style={{ fontSize: '12px' }}>
                  <strong>Expiry Rules:</strong> Expired (&lt;0d) · Urgent (0–{EXPIRY_THRESHOLDS_DEFAULT.URGENT_DAYS}d) · Warning (4–{EXPIRY_THRESHOLDS_DEFAULT.WARNING_DAYS}d) · Safe (&gt;{EXPIRY_THRESHOLDS_DEFAULT.WARNING_DAYS}d)
                </div>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
