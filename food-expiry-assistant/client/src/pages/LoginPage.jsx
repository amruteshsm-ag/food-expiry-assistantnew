import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/apiClient';
import { APP_NAME, APP_SUBTITLE } from '../utils/constants';

export default function LoginPage() {
  const { isAuthenticated, isLoading, login, setupAccount } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [needsSetup, setNeedsSetup] = useState(false);
  const [checking, setChecking] = useState(true);

  const [fullName, setFullName] = useState('');
  const [storeName, setStoreName] = useState('Main Retail Store');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authApi
      .getSetupStatus()
      .then((res) => {
        if (active) setNeedsSetup(Boolean(res.data?.needsInitialSetup));
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to connect to backend.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!isLoading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (needsSetup) {
        await setupAccount({ fullName, storeName, email, password });
      } else {
        await login(email, password);
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        backgroundColor: 'var(--color-bg-page)',
      }}
    >
      <div className="panel" style={{ width: '100%', maxWidth: '410px' }}>
        <div
          style={{
            padding: '20px 22px 16px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--color-navy-900)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={18} />
          </div>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 700 }}>{APP_NAME}</div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {APP_SUBTITLE}
            </div>
          </div>
        </div>

        <div className="panel-body">
          {checking ? (
            <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
              Connecting to store server...
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
              <div>
                <h2 style={{ margin: '0 0 3px', fontSize: '15.5px', fontWeight: 600 }}>
                  {needsSetup ? 'Set Up Your Store Account' : 'Store Sign In'}
                </h2>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {needsSetup
                    ? 'Create your first store manager account to begin tracking inventory.'
                    : 'Sign in with your store email and password.'}
                </p>
              </div>

              {error && <div className="alert alert-danger">{error}</div>}

              {needsSetup && (
                <>
                  <div className="form-field">
                    <label className="form-label" htmlFor="setup-store">Store Name</label>
                    <input
                      id="setup-store"
                      className="form-input"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor="setup-name">Your Name</label>
                    <input
                      id="setup-name"
                      className="form-input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Suresh Patel"
                      required
                    />
                  </div>
                </>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="login-email">Email</label>
                <input
                  id="login-email"
                  type="email"
                  className="form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@store.com"
                  required
                  autoComplete="email"
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter password'}
                  minLength={needsSetup ? 8 : 1}
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
                style={{ width: '100%', padding: '9px 14px', marginTop: '4px' }}
              >
                {submitting
                  ? 'Please wait...'
                  : needsSetup
                    ? 'Create Store Account'
                    : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
