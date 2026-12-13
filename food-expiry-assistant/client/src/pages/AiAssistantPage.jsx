import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { aiApi, storesApi } from '../services/apiClient';
import { ROLES } from '../utils/constants';

export default function AiAssistantPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [status, setStatus] = useState(null);
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState('');
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me about near-expiry stock, expired batches, FEFO rotation order, category exposure, or branch comparisons. Every answer is retrieved from your live Supabase inventory within your store permissions.',
      meta: null,
    },
  ]);

  const [expandedDataId, setExpandedDataId] = useState(null);

  useEffect(() => {
    aiApi
      .getStatus()
      .then((res) => setStatus(res.data))
      .catch(() => {});

    if (isSuperAdmin) {
      storesApi
        .list({ includeInactive: false })
        .then((res) => setStores(res.data.stores || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError('');
    setSending(true);
    setQuestion('');

    const userMsgId = `u-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', text: trimmed },
    ]);

    try {
      const res = await aiApi.ask(trimmed, storeId || undefined);
      const data = res.data;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          meta: {
            mode: data.mode,
            model: data.model,
            toolsUsed: data.toolsUsed,
            llmWarning: data.llmWarning,
            disclaimer: data.disclaimer,
            dataSnapshot: data.dataSnapshot,
          },
        },
      ]);
    } catch (err) {
      setError(err.message || 'Failed to get response from AI assistant.');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitQuestion(question);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="alert alert-info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <span>
          <strong>Decision Support Only:</strong> Queries execute through validated backend inventory tools with strict store-level permissions—never unrestricted SQL.
        </span>
        <span className={`badge ${status?.llmConfigured ? 'badge-success' : 'badge-neutral'}`}>
          {status?.llmConfigured
            ? `LLM Active (${status.model})`
            : 'Verified Analytics Mode'}
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 300px) 1fr',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {/* Left: Scope & Suggested Prompts */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Scope &amp; Sample Queries</h2>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {isSuperAdmin ? (
              <div className="form-field">
                <label className="form-label">Store Scope</label>
                <select
                  className="form-select"
                  value={storeId}
                  onChange={(e) => setStoreId(e.target.value)}
                >
                  <option value="">All Branches</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="form-field">
                <label className="form-label">Store Scope</label>
                <input
                  className="form-input"
                  value={
                    user?.store
                      ? `${user.store.code} — ${user.store.name}`
                      : 'Assigned Store'
                  }
                  disabled
                />
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span className="form-label">Suggested Questions</span>
              {(status?.suggestedPrompts || []).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'normal', padding: '7px 10px' }}
                  disabled={sending}
                  onClick={() => submitQuestion(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Chat Thread & Input */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', minHeight: '540px' }}>
          <div className="panel-header">
            <h2 className="panel-title">Inventory Intelligence Chat</h2>
            <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              Grounded in Supabase PostgreSQL
            </span>
          </div>

          <div
            style={{
              flex: 1,
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              overflowY: 'auto',
              maxHeight: '520px',
              backgroundColor: 'var(--color-bg-subtle)',
            }}
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isExpanded = expandedDataId === msg.id;

              return (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    maxWidth: '88%',
                    backgroundColor: isUser ? 'var(--color-navy-900)' : 'var(--color-bg-surface)',
                    color: isUser ? '#ffffff' : 'var(--color-text-primary)',
                    border: isUser ? 'none' : '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '12px 14px',
                  }}
                >
                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontSize: '13px',
                      lineHeight: 1.55,
                    }}
                  >
                    {msg.text}
                  </div>

                  {msg.meta && (
                    <div
                      style={{
                        marginTop: '10px',
                        paddingTop: '8px',
                        borderTop: '1px solid var(--color-border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      {msg.meta.llmWarning && (
                        <div style={{ fontSize: '11px', color: 'var(--color-amber-700)' }}>
                          {msg.meta.llmWarning}
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                          Tools: {msg.meta.toolsUsed?.join(', ')} · {msg.meta.disclaimer}
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setExpandedDataId(isExpanded ? null : msg.id)
                          }
                        >
                          {isExpanded ? 'Hide Verified Records' : 'View Verified Records'}
                        </button>
                      </div>

                      {isExpanded && msg.meta.dataSnapshot && (
                        <pre
                          style={{
                            margin: '4px 0 0',
                            padding: '10px',
                            backgroundColor: 'var(--color-bg-subtle)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '11px',
                            maxHeight: '220px',
                            overflow: 'auto',
                          }}
                        >
                          {JSON.stringify(msg.meta.dataSnapshot, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: 'var(--color-bg-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 14px',
                  fontSize: '13px',
                  color: 'var(--color-text-secondary)',
                }}
              >
                Retrieving verified inventory data and analysing...
              </div>
            )}
          </div>

          <form
            onSubmit={handleFormSubmit}
            style={{
              display: 'flex',
              gap: '10px',
              padding: '14px 18px',
              borderTop: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-bg-surface)',
            }}
          >
            <input
              type="text"
              className="form-input"
              placeholder="Ask about expiring products, FEFO batches, stock value at risk..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={1000}
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={sending || !question.trim()}
            >
              <Send size={14} />
              <span>Ask</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
