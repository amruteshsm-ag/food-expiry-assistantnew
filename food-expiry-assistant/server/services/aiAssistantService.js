import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiError, assertNonEmptyString } from '../utils/validators.js';
import { annotateBatchesWithFefo } from './expiryClassifier.js';

export const SAMPLE_AI_QUESTIONS = [
  'Which products expire tomorrow?',
  'Which products expire this week?',
  'Show expired products.',
  'Which products need immediate attention?',
  'How many products are at risk?',
  "Give me today's expiry summary.",
];

export function detectQuestionIntent(question = '') {
  const q = String(question).toLowerCase();
  if (/\b(tomorrow|next 1 day|in 1 day)\b/.test(q)) return 'expiring_tomorrow';
  if (/\b(this week|next 7 days|within 7 days|week)\b/.test(q)) return 'expiring_this_week';
  if (/\b(already expired|expired)\b/.test(q)) return 'expired_products';
  if (/\b(immediate|urgent|attention|first|fefo|rotate)\b/.test(q)) return 'immediate_attention';
  if (/\b(how many|at risk|count)\b/.test(q)) return 'at_risk_count';
  return 'today_summary';
}

export function buildStoreSnapshot(batches = [], referenceDateStr) {
  const active = batches.filter(
    (b) => b.status !== 'removed' && b.status !== 'wasted' && Number(b.quantity) > 0
  );
  const annotated = annotateBatchesWithFefo(active, undefined, referenceDateStr);

  const expired = annotated.filter((b) => b.is_expired);
  const expiringTomorrow = annotated.filter(
    (b) => !b.is_expired && b.remaining_days >= 0 && b.remaining_days <= 1
  );
  const expiringThisWeek = annotated.filter(
    (b) => !b.is_expired && b.remaining_days >= 0 && b.remaining_days <= 7
  );
  const urgent = annotated.filter((b) => !b.is_expired && b.priority === 'Urgent');
  const warning = annotated.filter((b) => !b.is_expired && b.priority === 'Warning');
  const safe = annotated.filter((b) => !b.is_expired && b.priority === 'Safe');
  const immediateAttention = [...expired, ...urgent];

  const atRiskProductIds = new Set(
    [...expired, ...urgent, ...warning].map((b) => b.product_id)
  );

  return {
    counts: {
      activeBatches: annotated.length,
      expiredBatches: expired.length,
      urgentBatches: urgent.length,
      warningBatches: warning.length,
      safeBatches: safe.length,
      expiringTomorrowBatches: expiringTomorrow.length,
      expiringThisWeekBatches: expiringThisWeek.length,
      immediateAttentionBatches: immediateAttention.length,
      atRiskProductsCount: atRiskProductIds.size,
    },
    expired,
    expiringTomorrow,
    expiringThisWeek,
    immediateAttention,
  };
}

function formatLine(b) {
  const name = b.product?.product_name || 'Product';
  const qty = `${b.quantity} ${b.quantity_unit || 'pcs'}`;
  const days =
    b.remaining_days < 0
      ? `expired ${Math.abs(b.remaining_days)}d ago`
      : b.remaining_days === 0
        ? 'expires today'
        : b.remaining_days === 1
          ? 'expires tomorrow'
          : `${b.remaining_days}d left`;
  return `- ${name}: ${qty} (Batch ${b.batch_number}, ${b.expiry_date} — ${days})`;
}

export function formatGroundedAnswer(intent, snapshot) {
  if (snapshot.counts.activeBatches === 0) {
    return 'There are currently no active inventory batches recorded for your store.';
  }

  if (intent === 'expiring_tomorrow') {
    if (snapshot.expiringTomorrow.length === 0) {
      return 'No products are expiring today or tomorrow.';
    }
    return `Expiring Today / Tomorrow (${snapshot.expiringTomorrow.length} batches):\n${snapshot.expiringTomorrow.slice(0, 12).map(formatLine).join('\n')}`;
  }

  if (intent === 'expiring_this_week') {
    if (snapshot.expiringThisWeek.length === 0) {
      return 'No sellable products are expiring within the next 7 days.';
    }
    return `Expiring Within 7 Days (${snapshot.expiringThisWeek.length} batches):\n${snapshot.expiringThisWeek.slice(0, 15).map(formatLine).join('\n')}`;
  }

  if (intent === 'expired_products') {
    if (snapshot.expired.length === 0) {
      return 'Good news — there are 0 expired batches on hand.';
    }
    return `Expired Products — Do Not Sell (${snapshot.expired.length} batches):\n${snapshot.expired.slice(0, 15).map(formatLine).join('\n')}`;
  }

  if (intent === 'immediate_attention') {
    if (snapshot.immediateAttention.length === 0) {
      return 'No batches need immediate attention (0 expired and 0 urgent).';
    }
    return `Immediate Attention Needed (${snapshot.immediateAttention.length} batches):\n${snapshot.immediateAttention.slice(0, 15).map(formatLine).join('\n')}`;
  }

  if (intent === 'at_risk_count') {
    const c = snapshot.counts;
    return [
      `At-Risk Summary: ${c.atRiskProductsCount} distinct products (${c.expiredBatches + c.urgentBatches + c.warningBatches} batches) need attention:`,
      `- Expired (remove now): ${c.expiredBatches} batches`,
      `- Urgent (0–3 days): ${c.urgentBatches} batches`,
      `- Warning (4–7 days): ${c.warningBatches} batches`,
      `- Safe (>7 days): ${c.safeBatches} batches`,
    ].join('\n');
  }

  // today_summary
  const c = snapshot.counts;
  const lines = [
    `Today's Store Expiry Summary:`,
    `- Expired (remove from shelf): ${c.expiredBatches} batches`,
    `- Urgent (0–3 days): ${c.urgentBatches} batches`,
    `- Warning (4–7 days): ${c.warningBatches} batches`,
    `- Safe (>7 days): ${c.safeBatches} batches`,
  ];
  if (snapshot.immediateAttention.length > 0) {
    lines.push('\nTop Items to Handle First (FEFO):');
    lines.push(...snapshot.immediateAttention.slice(0, 5).map(formatLine));
  }
  return lines.join('\n');
}

async function callLlm(question, snapshot) {
  const simplify = (b) => ({
    product: b.product?.product_name,
    quantity: `${b.quantity} ${b.quantity_unit || 'pcs'}`,
    batch: b.batch_number,
    expiry_date: b.expiry_date,
    remaining_days: b.remaining_days,
    priority: b.priority,
  });

  const context = {
    counts: snapshot.counts,
    expired: snapshot.expired.slice(0, 12).map(simplify),
    expiring_tomorrow: snapshot.expiringTomorrow.slice(0, 12).map(simplify),
    expiring_this_week: snapshot.expiringThisWeek.slice(0, 12).map(simplify),
    immediate_attention: snapshot.immediateAttention.slice(0, 12).map(simplify),
  };

  const response = await fetch(`${env.llm.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.llm.apiKey}`,
    },
    body: JSON.stringify({
      model: env.llm.model,
      temperature: 0.1,
      max_tokens: 450,
      messages: [
        {
          role: 'system',
          content:
            'You are a helpful retail store expiry assistant. Answer ONLY using the verified inventory JSON provided. Keep answers short, clear, and practical for supermarket staff. Never invent products, quantities, units, or dates.',
        },
        {
          role: 'user',
          content: `Verified Store Inventory:\n${JSON.stringify(context)}\n\nQuestion: ${question}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error(`LLM API returned ${response.status}`);
  }
  const json = await response.json();
  const content = json?.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('Empty LLM response');
  return content;
}

export function getAiStatus() {
  return {
    llmConfigured: env.llm.isConfigured,
    model: env.llm.isConfigured ? env.llm.model : 'verified-store-analytics',
    sampleQuestions: SAMPLE_AI_QUESTIONS,
  };
}

export async function answerStoreQuestion(reqDb, user, questionRaw) {
  const question = assertNonEmptyString(questionRaw, 'Question');
  if (question.length > 500) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Question must be 500 characters or less.');
  }

  const { data: batches, error } = await reqDb
    .from('product_batches')
    .select(
      `
      id,
      product_id,
      batch_number,
      quantity,
      quantity_unit,
      expiry_date,
      received_date,
      status,
      product:products (
        id,
        product_name,
        category
      )
    `
    )
    .eq('store_id', user.store_id)
    .order('expiry_date', { ascending: true });

  if (error) {
    throw new ApiError(500, 'AI_INVENTORY_FETCH_FAILED', error.message);
  }

  const intent = detectQuestionIntent(question);
  const snapshot = buildStoreSnapshot(batches || []);

  let answer = '';
  let mode = 'verified_store_data';

  if (env.llm.isConfigured) {
    try {
      answer = await callLlm(question, snapshot);
      mode = 'llm';
    } catch (err) {
      logger.warn('External LLM unavailable, using verified store answer', {
        message: err.message,
      });
      answer = formatGroundedAnswer(intent, snapshot);
    }
  } else {
    answer = formatGroundedAnswer(intent, snapshot);
  }

  return {
    answer,
    mode,
    intent,
    snapshot: {
      counts: snapshot.counts,
      items:
        intent === 'expired_products'
          ? snapshot.expired
          : intent === 'expiring_tomorrow'
            ? snapshot.expiringTomorrow
            : intent === 'expiring_this_week'
              ? snapshot.expiringThisWeek
              : snapshot.immediateAttention,
    },
  };
}
