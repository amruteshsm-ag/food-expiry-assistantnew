import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { aiApi } from '../services/apiClient';

const DEFAULT_QUESTIONS = [
  'Which products expire tomorrow?',
  'Which products expire this week?',
  'Show expired products.',
  'Which products need immediate attention?',
  'How many products are at risk?',
  "Give me today's expiry summary.",
];

export default function AiAssistantPage() {
  const [status, setStatus] = useState(null);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask any question about expiring or expired stock in your store. Answers are retrieved directly from your live Supabase inventory.',
      snapshot: null,
    },
  ]);

  useEffect(() => {
    aiApi
      .getStatus()
      .then((res) => setStatus(res.data))
      .catch(() => {});
  }, []);

  async function submitQuestion(text) {
    const clean = text.trim();
    if (!clean || sending) return;

    setError('');
    setSending(true);
    setQuestion('');

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: clean },
    ]);

    try {
      const res = await aiApi.ask(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.data.answer,
          snapshot: res.data.snapshot,
          mode: res.data.mode,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Unable to get answer.');
    } finally {
      setSending(false);
    }
  }

  const quickQuestions = status?.sampleQuestions || DEFAULT_QUESTIONS;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Ask Store Inventory Assistant</h2>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              Powered by verified store database queries — never invents quantities or dates.
            </div>
          </div>
          <span className="badge badge-neutral">
            {status?.llmConfigured ? `LLM (${status.model})` : 'Live Store Data'}
          </span>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={sending}
                onClick={() => submitQuestion(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <div
            style={{
              backgroundColor: 'var(--color-bg-subtle)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-sm)',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              minHeight: '320px',
              maxHeight: '460px',
              overflowY: 'auto',
            }}
          >
            {messages.map((m) => {
              const isUser = m.role === 'user';
              const isExpanded = expandedId === m.id;
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    maxWidth: '88%',
                    backgroundColor: isUser ? 'var(--color-navy-900)' : '#ffffff',
                    color: isUser ? '#ffffff' : 'var(--color-text-primary)',
                    border: isUser ? 'none' : '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 13px',
                  }}
                >
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: '13px', lineHeight: 1.55 }}>
                    {m.text}
                  </div>

                  {m.snapshot && (
                    <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px solid var(--color-border)' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '2px 8px', fontSize: '11px' }}
                        onClick={() => setExpandedId(isExpanded ? null : m.id)}
                      >
                        {isExpanded ? 'Hide Store Data' : 'View Store Data Used'}
                      </button>

                      {isExpanded && (
                        <pre
                          style={{
                            margin: '6px 0 0',
                            padding: '8px',
                            backgroundColor: 'var(--color-bg-subtle)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '11px',
                            maxHeight: '180px',
                            overflow: 'auto',
                          }}
                        >
                          {JSON.stringify(m.snapshot, null, 2)}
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
                  backgroundColor: '#ffffff',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '9px 13px',
                  fontSize: '13px',
                  color: 'var(--color-text-secondary)',
                }}
              >
                Checking store inventory...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(question);
            }}
            style={{ display: 'flex', gap: '8px' }}
          >
            <input
              type="text"
              className="form-input"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask e.g. Which products expire tomorrow?"
              maxLength={500}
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
