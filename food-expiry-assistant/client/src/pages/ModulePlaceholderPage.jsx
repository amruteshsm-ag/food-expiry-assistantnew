import React from 'react';
import { Link } from 'react-router-dom';

export default function ModulePlaceholderPage({ title, phase, description }) {
  return (
    <div className="panel" style={{ maxWidth: '720px' }}>
      <div className="panel-header">
        <h2 className="panel-title">{title}</h2>
        <span className="badge badge-neutral">Scheduled: Phase {phase}</span>
      </div>
      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
          {description}
        </p>
        <div>
          <Link to="/dashboard" className="btn btn-primary">
            Return to System Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
