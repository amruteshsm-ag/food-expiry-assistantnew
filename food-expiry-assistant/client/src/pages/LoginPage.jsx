import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/apiClient';
import { APP_NAME, APP_SUBTITLE } from '../utils/constants';

export default function LoginPage() {
  const { isAuthenticated, isLoading, login, bootstrapAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authApi
      .getSetupStatus()
      .then((res) => {
        if (active) {
          setNeedsSetup(Boolean(res.data?.needsInitialSetup));
        }
      })
      .catch((err) => {
        if (active) {
          setNeedsSetup(false);
          setError(err.message || 'Unable to verify backend setup status.');
        }
      })
      .finally(() => {
        if (active) setCheckingSetup(false);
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
        await bootstrapAdmin({ fullName, email, password, phone });
      } else {
        await login(email, password);
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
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
        padding: '24px',
        backgroundColor: 'var(--color-bg-page)',
      }}
    >
      <div className="panel" style={{ width: '100%', maxWidth: '430px' }}>
        <div
          style={{
            padding: '22px 24px 18px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--color-navy-900)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={20} />
          </div>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              {APP_NAME}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {APP_SUBTITLE}
            </div>
          </div>
        </div>

        <div className="panel-body">
          {checkingSetup ? (
            <div style={{ color: 'var(--color-text-secondary)', fontSize: '13px' }}>
              Checking system initialization status...
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: '16px', fontWeight: 600 }}>
                  {needsSetup ? 'Initial Super Admin Setup' : 'Enterprise Staff Sign In'}
                </h2>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {needsSetup
                    ? 'No accounts exist yet. Create the primary Super Admin account to manage stores and staff.'
                    : 'Sign in with your assigned retail credentials.'}
                </p>
              </div>

              {error && <div className="alert alert-danger">{error}</div>}

              {needsSetup && (
                <div className="form-field">
                  <label className="form-label" htmlFor="fullName">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    className="form-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Kumar"
                    required
                  />
                </div>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="email">
                  Work Email
                </label>
                <input
                  id="email"
                  type="email"
                  className="form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@retailchain.com"
                  required
                  autoComplete="email"
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter your password'}
                  required
                  minLength={needsSetup ? 8 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                />
              </div>

              {needsSetup && (
                <div className="form-field">
                  <label className="form-label" htmlFor="phone">
                    Phone Number (Optional)
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    className="form-input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
                style={{ width: '100%', padding: '9px 14px', marginTop: '4px' }}
              >
                {submitting
                  ? needsSetup
                    ? 'Creating Super Admin...'
                    : 'Signing In...'
                  : needsSetup
                    ? 'Create Super Admin & Continue'
                    : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
