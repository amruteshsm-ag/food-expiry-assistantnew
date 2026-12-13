import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/apiClient';
import { ROLE_LABELS } from '../utils/constants';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const payload = { fullName, phone };
      if (newPassword.trim()) {
        payload.newPassword = newPassword;
      }
      const res = await authApi.updateMe(payload);
      setUser(res.data.user);
      setNewPassword('');
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel" style={{ maxWidth: '640px' }}>
      <div className="panel-header">
        <h2 className="panel-title">User Profile & Security</h2>
        <span className="badge badge-neutral">
          {ROLE_LABELS[user?.role] || user?.role}
        </span>
      </div>
      <div className="panel-body">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {error && <div className="alert alert-danger">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Work Email</label>
              <input className="form-input" value={user?.email || ''} disabled />
            </div>
            <div className="form-field">
              <label className="form-label">Assigned Store</label>
              <input
                className="form-input"
                value={
                  user?.store
                    ? `${user.store.code} — ${user.store.name}`
                    : 'All Branches (Super Admin)'
                }
                disabled
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="profile-name">Full Name</label>
              <input
                id="profile-name"
                className="form-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="profile-phone">Phone Number</label>
              <input
                id="profile-phone"
                className="form-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="profile-password">
              New Password (leave blank to keep current password)
            </label>
            <input
              id="profile-password"
              type="password"
              className="form-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              minLength={8}
            />
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving Changes...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
