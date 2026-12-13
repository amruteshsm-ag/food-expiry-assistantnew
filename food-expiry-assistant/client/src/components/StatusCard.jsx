import React from 'react';

/**
 * Displays a compact enterprise metric or status summary card.
 */
export default function StatusCard({ label, value, helper, badgeText, badgeTone = 'neutral' }) {
  return (
    <div className="panel" style={{ padding: '16px 18px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
        }}
      >
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
          {label}
        </span>
        {badgeText && <span className={`badge badge-${badgeTone}`}>{badgeText}</span>}
      </div>
      <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '4px' }}>
        {value}
      </div>
      {helper && (
        <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
          {helper}
        </div>
      )}
    </div>
  );
}
