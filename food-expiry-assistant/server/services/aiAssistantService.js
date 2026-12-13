import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiError, assertNonEmptyString } from '../utils/validators.js';
import { logActivity } from './activityLogService.js';
import { runValidatedInventoryTools } from './aiInventoryTools.js';

export const SUGGESTED_AI_PROMPTS = [
  'Which products will expire within the next 7 days?',
  'Which products are already expired?',
  'Which category has the highest near-expiry inventory?',
  'Which batches should be rotated first?',
  'How much stock value is at risk of expiry?',
  'Which products require immediate attention?',
  "Give me a summary of this store's expiry situation.",
  'Compare near-expiry stock between branches.',
];

const DECISION_SUPPORT_DISCLAIMER =
  'Decision support only — verify physical stock and labels before making operational, pricing, or disposal decisions.';

function formatBatchLine(b) {
  const unit = b.product?.unit || 'units';
  const storeCode = b.store?.code ? ` [${b.store.code}]` : '';
  const daysText =
    b.days_remaining < 0
      ? `expired ${Math.abs(b.days_remaining)}d ago`
      : b.days_remaining === 0
        ? 'expires today'
        : `${b.days_remaining}d left`;
  return `- ${b.product?.name || 'Product'} (Batch ${b.batch_number}${storeCode}): ${b.available_quantity} ${unit}, Expiry ${b.expiry_date} (${daysText}), Est. Value ₹${Number(b.stock_value || 0).toFixed(2)}`;
}

/**
 * Deterministic grounded answer generator used when no external LLM API key is
 * configured (or as a resilient fallback if the LLM request fails).
 */
export function buildGroundedFallbackAnswer(question, intel) {
  const sections = [];
  const q = question.toLowerCase();

  if (intel.permissionNote) {
    sections.push(`Permission Notice: ${intel.permissionNote}`);
  }

  const hasAnyStock =
    intel.summary.total_sellable_batches > 0 || intel.summary.expired_batches_count > 0;

  if (!hasAnyStock) {
    sections.push(
      'No active or expired inventory batches were found in your store scope. Add products and batches first so the assistant can analyse your stock.'
    );
    return sections.join('\n\n');
  }

  if (intel.toolsUsed.includes('expired_stock') || q.includes('expired')) {
    if (intel.expiredBatches.length === 0) {
      sections.push('Expired Stock: There are currently 0 expired batches with remaining quantity.');
    } else {
      const lines = intel.expiredBatches.slice(0, 10).map(formatBatchLine);
      sections.push(
        `Expired Stock (Do Not Sell — ${intel.summary.expired_batches_count} batches, ${intel.summary.expired_units} units, Value ₹${intel.summary.expired_value.toFixed(2)}):\n${lines.join('\n')}`
      );
    }
  }

  if (intel.toolsUsed.includes('expiring_within_days')) {
    if (intel.expiringWithinDays.length === 0) {
      sections.push(
        `Expiring Within ${intel.horizonDays} Days: No sellable batches are scheduled to expire in the next ${intel.horizonDays} days.`
      );
    } else {
      const lines = intel.expiringWithinDays.slice(0, 12).map(formatBatchLine);
      sections.push(
        `Expiring Within ${intel.horizonDays} Days (${intel.summary.expiring_within_horizon_batches} batches, ${intel.summary.expiring_within_horizon_units} units, Value ₹${intel.summary.expiring_within_horizon_value.toFixed(2)}):\n${lines.join('\n')}`
      );
    }
  }

  if (intel.toolsUsed.includes('category_risk')) {
    if (intel.categoryBreakdown.length === 0) {
      sections.push(
        `Category Risk Breakdown (${intel.horizonDays}d): No categories have near-expiry stock within ${intel.horizonDays} days.`
      );
    } else {
      const top = intel.categoryBreakdown[0];
      const catLines = intel.categoryBreakdown
        .slice(0, 6)
        .map(
          (c) =>
            `- ${c.category}: ${c.near_expiry_units} units across ${c.near_expiry_batches} batches (₹${c.near_expiry_value.toFixed(2)})`
        );
      sections.push(
        `Category Near-Expiry Risk (Highest: ${top.category} with ${top.near_expiry_units} units):\n${catLines.join('\n')}`
      );
    }
  }

  if (intel.toolsUsed.includes('fefo_priority')) {
    if (intel.rotateFirstBatches.length === 0) {
      sections.push('FEFO Rotation: No active sellable batches require rotation.');
    } else {
      const fefoLines = intel.rotateFirstBatches.slice(0, 10).map(formatBatchLine);
      sections.push(
        `Rotate First (FEFO #1 Batches per Product):\n${fefoLines.join('\n')}`
      );
    }
  }

  if (intel.toolsUsed.includes('branch_comparison')) {
    if (intel.branchComparison.length === 0) {
      sections.push('Branch Comparison: No branch inventory records found.');
    } else {
      const branchLines = intel.branchComparison.map(
        (br) =>
          `- ${br.store_code} (${br.store_name}): ${br.near_expiry_units} near-expiry units (₹${br.near_expiry_value.toFixed(2)}), ${br.expired_units} expired units (₹${br.expired_value.toFixed(2)}), ${br.sellable_units} total sellable units`
      );
      sections.push(`Branch Comparison (${intel.horizonDays}d window):\n${branchLines.join('\n')}`);
    }
  }

  if (intel.toolsUsed.includes('store_summary')) {
    sections.push(
      `Store Expiry Summary:\n- Total Sellable Stock: ${intel.summary.total_sellable_units} units across ${intel.summary.total_sellable_batches} batches\n- Near-Expiry Stock Value at Risk (Rule Threshold): ₹${intel.summary.near_expiry_value.toFixed(2)}\n- Expired Stock (Unsellable): ${intel.summary.expired_units} units (₹${intel.summary.expired_value.toFixed(2)})\n- Open / Acknowledged Alerts: ${intel.openAlertsCount}`
    );
  }

  return sections.join('\n\n');
}

function buildCompactContextForLlm(intel) {
  const simplifyBatch = (b) => ({
    product: b.product?.name,
    sku: b.product?.sku,
    category: b.product?.category,
    store: b.store?.code,
    batch_number: b.batch_number,
    quantity: b.available_quantity,
    unit: b.product?.unit,
    expiry_date: b.expiry_date,
    days_remaining: b.days_remaining,
    priority: b.priority,
    stock_value_inr: b.stock_value,
  });

  return {
    scope: intel.scope,
    horizon_days: intel.horizonDays,
    permission_note: intel.permissionNote,
    open_alerts_count: intel.openAlertsCount,
    summary: intel.summary,
    expiring_within_horizon: intel.expiringWithinDays.slice(0, 15).map(simplifyBatch),
    expired_batches: intel.expiredBatches.slice(0, 15).map(simplifyBatch),
    rotate_first_batches: intel.rotateFirstBatches.slice(0, 15).map(simplifyBatch),
    category_breakdown: intel.categoryBreakdown,
    branch_comparison: intel.branchComparison,
  };
}

async function callExternalLlm(question, contextPayload) {
  const systemPrompt = [
    'You are the Food Expiry Assistant AI for an enterprise retail inventory team.',
    'Answer the user question ONLY using the verified database JSON provided below.',
    'Rules:',
    '1. Never invent stock quantities, batch numbers, dates, or financial values.',
    '2. If a list is empty or data is unavailable, explicitly say so.',
    '3. Include relevant product names, batch numbers, quantities, expiry dates, and INR values when available.',
    '4. Never treat expired stock as sellable.',
    '5. Keep the response concise, factual, and formatted cleanly in plain text or short bullets.',
  ].join('\n');

  const response = await fetch(`${env.llm.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.llm.apiKey}`,
    },
    body: JSON.stringify({
      model: env.llm.model,
      temperature: 0.1,
      max_tokens: 700,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Verified Inventory Data:\n${JSON.stringify(contextPayload)}\n\nQuestion: ${question}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`LLM API returned ${response.status}: ${errText.slice(0, 160)}`);
  }

  const json = await response.json();
  const content = json?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('LLM API returned an empty response.');
  }
  return content;
}

export function getAiStatus() {
  return {
    llmConfigured: env.llm.isConfigured,
    model: env.llm.isConfigured ? env.llm.model : 'verified-analytics-engine',
    suggestedPrompts: SUGGESTED_AI_PROMPTS,
    disclaimer: DECISION_SUPPORT_DISCLAIMER,
  };
}

export async function answerInventoryQuestion(reqDb, actor, { question, storeId }) {
  const cleanQuestion = assertNonEmptyString(question, 'Question');
  if (cleanQuestion.length > 1000) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Question must be 1000 characters or less.');
  }

  const intel = await runValidatedInventoryTools(reqDb, actor, {
    question: cleanQuestion,
    storeId,
  });

  let answer = '';
  let mode = 'verified_analytics';
  let llmWarning = null;

  if (env.llm.isConfigured) {
    try {
      const compactContext = buildCompactContextForLlm(intel);
      answer = await callExternalLlm(cleanQuestion, compactContext);
      mode = 'llm';
    } catch (err) {
      logger.warn('External LLM call failed, using grounded analytics fallback', {
        message: err.message,
      });
      llmWarning = 'External LLM API unavailable; answered using verified backend analytics.';
      answer = buildGroundedFallbackAnswer(cleanQuestion, intel);
    }
  } else {
    answer = buildGroundedFallbackAnswer(cleanQuestion, intel);
  }

  await logActivity({
    storeId: storeId || actor.store_id,
    userId: actor.id,
    action: 'AI_ASSISTANT_QUERY',
    entityType: 'ai_chat',
    details: {
      mode,
      toolsUsed: intel.toolsUsed,
      horizonDays: intel.horizonDays,
    },
  });

  return {
    answer,
    mode,
    model: mode === 'llm' ? env.llm.model : 'verified-analytics-engine',
    llmWarning,
    toolsUsed: intel.toolsUsed,
    horizonDays: intel.horizonDays,
    disclaimer: DECISION_SUPPORT_DISCLAIMER,
    dataSnapshot: {
      summary: intel.summary,
      openAlertsCount: intel.openAlertsCount,
      expiringWithinDays: intel.expiringWithinDays.slice(0, 10),
      expiredBatches: intel.expiredBatches.slice(0, 10),
      rotateFirstBatches: intel.rotateFirstBatches.slice(0, 10),
      categoryBreakdown: intel.categoryBreakdown,
      branchComparison: intel.branchComparison,
    },
  };
}
