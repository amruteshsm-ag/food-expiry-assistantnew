const MONTHS = {
  JAN: 1, JANUARY: 1,
  FEB: 2, FEBRUARY: 2,
  MAR: 3, MARCH: 3,
  APR: 4, APRIL: 4,
  MAY: 5,
  JUN: 6, JUNE: 6,
  JUL: 7, JULY: 7,
  AUG: 8, AUGUST: 8,
  SEP: 9, SEPT: 9, SEPTEMBER: 9,
  OCT: 10, OCTOBER: 10,
  NOV: 11, NOVEMBER: 11,
  DEC: 12, DECEMBER: 12,
};

const EXPIRY_KEYWORD_REGEX =
  /\b(EXP(?:IRY)?|EXPIRES|USE\s*BY|BEST\s*BEFORE|B\.?\s*B\.?|VALID\s*UP\s*TO|DOE)\b/i;
const MFG_KEYWORD_REGEX =
  /\b(MFG|MFD|M\.?\s*F\.?\s*G\.?|PKD|P\.?\s*K\.?\s*D\.?|PACKED|MANUF(?:ACTURED)?|PROD(?:UCTION)?|DOM)\b/i;
const BATCH_REGEX =
  /\b(?:BATCH(?:\s*NO\.?)?|B\.?\s*NO\.?|LOT(?:\s*NO\.?)?)\s*[:.#-]?\s*([A-Z0-9][A-Z0-9/-]{2,20})\b/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function normalizeYear(rawYear) {
  const num = Number.parseInt(rawYear, 10);
  if (rawYear.length === 4) return num;
  return num <= 49 ? 2000 + num : 1900 + num;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toValidIsoDate(year, month, day) {
  if (year < 2000 || year > 2099 || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function classifyRole(prefix) {
  const exp = prefix.match(EXPIRY_KEYWORD_REGEX);
  const mfg = prefix.match(MFG_KEYWORD_REGEX);
  if (exp && mfg) {
    return prefix.lastIndexOf(exp[0]) > prefix.lastIndexOf(mfg[0]) ? 'expiry' : 'mfg';
  }
  if (exp) return 'expiry';
  if (mfg) return 'mfg';
  return 'unknown';
}

function detectProductName(lines, knownProducts = []) {
  const fullLower = lines.join(' ').toLowerCase();

  // 1. Check against store's existing products first
  for (const prod of knownProducts) {
    const pName = (prod.product_name || '').trim();
    if (pName.length >= 3 && fullLower.includes(pName.toLowerCase())) {
      return { productName: pName, matchedProduct: prod };
    }
  }

  // 2. Fallback: pick first clean non-metadata line (letters present, not MFG/EXP/MRP/Batch)
  const skipLineRegex =
    /\b(MFG|MFD|PKD|EXP|EXPIRY|BEST\s*BEFORE|USE\s*BY|BATCH|B\.?\s*NO|LOT|MRP|NET\s*WT|RS\.?|INR)\b/i;

  for (const rawLine of lines) {
    const clean = rawLine.replace(/[^A-Za-z0-9\s&.-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean.length < 3 || clean.length > 60) continue;
    if (skipLineRegex.test(clean)) continue;
    if (!/[A-Za-z]{3,}/.test(clean)) continue;
    return { productName: clean, matchedProduct: null };
  }

  return { productName: '', matchedProduct: null };
}

/**
 * Parses raw Tesseract OCR text to extract possible product name, expiry date,
 * and batch number across common retail label formats.
 */
export function parseOcrProductLabel(rawText = '', ocrConfidence = null, knownProducts = []) {
  const normalizedText = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/[|]/g, ' ');

  if (!normalizedText.trim()) {
    return {
      productName: '',
      matchedProduct: null,
      expiryDate: null,
      batchNumber: null,
      candidates: [],
      isUncertain: true,
      unclearImage: true,
      ocrConfidence,
      warnings: [
        'Image is unclear or no readable text was detected. Please upload a sharper photo or enter details manually.',
      ],
    };
  }

  const lines = normalizedText.split('\n');
  const candidates = [];
  const seen = new Set();

  function addCandidate({ isoDate, rawMatch, roleHint, precision, lineIndex, index }) {
    if (!isoDate) return;
    const key = `${isoDate}|${lineIndex}|${index}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({
      isoDate,
      rawMatch: rawMatch.trim(),
      roleHint,
      precision,
      lineIndex,
      index,
    });
  }

  const monthNames = Object.keys(MONTHS).join('|');
  const isoRegex = /\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/g;
  const dmyTextRegex = new RegExp(`\\b(\\d{1,2})[\\s./-]*(${monthNames})[\\s./,-]*(\\d{2,4})\\b`, 'gi');
  const mdyTextRegex = new RegExp(`\\b(${monthNames})[\\s./-]+(\\d{1,2})(?:st|nd|rd|th)?[\\s,./-]+(\\d{2,4})\\b`, 'gi');
  const dmyNumRegex = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g;
  const monthYearTextRegex = new RegExp(`\\b(${monthNames})[\\s./,-]+(\\d{2,4})\\b`, 'gi');
  const monthYearNumRegex = /\b(0?[1-9]|1[0-2])[./-](20\d{2})\b/g;

  lines.forEach((line, lineIndex) => {
    for (const m of line.matchAll(isoRegex)) {
      const prefix = line.slice(Math.max(0, m.index - 32), m.index);
      addCandidate({
        isoDate: toValidIsoDate(Number(m[1]), Number(m[2]), Number(m[3])),
        rawMatch: m[0],
        roleHint: classifyRole(prefix),
        precision: 'day',
        lineIndex,
        index: m.index,
      });
    }

    for (const m of line.matchAll(dmyTextRegex)) {
      const prefix = line.slice(Math.max(0, m.index - 32), m.index);
      addCandidate({
        isoDate: toValidIsoDate(normalizeYear(m[3]), MONTHS[m[2].toUpperCase()], Number(m[1])),
        rawMatch: m[0],
        roleHint: classifyRole(prefix),
        precision: 'day',
        lineIndex,
        index: m.index,
      });
    }

    for (const m of line.matchAll(mdyTextRegex)) {
      const prefix = line.slice(Math.max(0, m.index - 32), m.index);
      addCandidate({
        isoDate: toValidIsoDate(normalizeYear(m[3]), MONTHS[m[1].toUpperCase()], Number(m[2])),
        rawMatch: m[0],
        roleHint: classifyRole(prefix),
        precision: 'day',
        lineIndex,
        index: m.index,
      });
    }

    for (const m of line.matchAll(dmyNumRegex)) {
      if (m[1].length === 4) continue;
      const p1 = Number(m[1]);
      const p2 = Number(m[2]);
      const year = normalizeYear(m[3]);
      const day = p2 > 12 && p1 <= 12 ? p2 : p1;
      const month = p2 > 12 && p1 <= 12 ? p1 : p2;
      const prefix = line.slice(Math.max(0, m.index - 32), m.index);
      addCandidate({
        isoDate: toValidIsoDate(year, month, day),
        rawMatch: m[0],
        roleHint: classifyRole(prefix),
        precision: 'day',
        lineIndex,
        index: m.index,
      });
    }

    for (const m of line.matchAll(monthYearTextRegex)) {
      const overlap = candidates.some(
        (c) => c.lineIndex === lineIndex && m.index >= c.index && m.index <= c.index + c.rawMatch.length
      );
      if (!overlap) {
        const prefix = line.slice(Math.max(0, m.index - 32), m.index);
        const roleHint = classifyRole(prefix);
        const year = normalizeYear(m[2]);
        const month = MONTHS[m[1].toUpperCase()];
        const day = roleHint === 'mfg' ? 1 : daysInMonth(year, month);
        addCandidate({
          isoDate: toValidIsoDate(year, month, day),
          rawMatch: m[0],
          roleHint,
          precision: 'month',
          lineIndex,
          index: m.index,
        });
      }
    }

    for (const m of line.matchAll(monthYearNumRegex)) {
      const overlap = candidates.some(
        (c) => c.lineIndex === lineIndex && m.index >= c.index && m.index <= c.index + c.rawMatch.length
      );
      if (!overlap) {
        const prefix = line.slice(Math.max(0, m.index - 32), m.index);
        const roleHint = classifyRole(prefix);
        const month = Number(m[1]);
        const year = Number(m[2]);
        const day = roleHint === 'mfg' ? 1 : daysInMonth(year, month);
        addCandidate({
          isoDate: toValidIsoDate(year, month, day),
          rawMatch: m[0],
          roleHint,
          precision: 'month',
          lineIndex,
          index: m.index,
        });
      }
    }
  });

  const explicitExp = candidates.find((c) => c.roleHint === 'expiry');
  let expiryDate = explicitExp?.isoDate || null;
  const warnings = [];

  if (!explicitExp && candidates.length > 0) {
    const sorted = [...candidates].sort((a, b) => a.isoDate.localeCompare(b.isoDate));
    expiryDate = sorted[sorted.length - 1].isoDate;
    warnings.push(
      'Expiry date was inferred without a clear EXP/BEST BEFORE label. Please verify before saving.'
    );
  }

  if (candidates.length === 0) {
    warnings.push(
      'No printed expiry date pattern was found. Please enter the expiry date manually.'
    );
  }

  if (candidates.some((c) => c.precision === 'month' && c.isoDate === expiryDate)) {
    warnings.push('Month/Year label detected — resolved to the last day of that month.');
  }

  const unclearImage = ocrConfidence !== null && ocrConfidence < 50;
  if (unclearImage) {
    warnings.push(
      `Image appears blurry or low-contrast (OCR confidence ${Math.round(ocrConfidence)}%). Verify carefully.`
    );
  }

  const batchMatch = normalizedText.match(BATCH_REGEX);
  const { productName, matchedProduct } = detectProductName(lines, knownProducts);

  const isUncertain =
    !expiryDate || !explicitExp || unclearImage || warnings.length > 0;

  return {
    productName,
    matchedProduct,
    expiryDate,
    batchNumber: batchMatch ? batchMatch[1].toUpperCase() : null,
    candidates,
    isUncertain,
    unclearImage,
    ocrConfidence: ocrConfidence !== null ? Number(ocrConfidence.toFixed(2)) : null,
    warnings,
  };
}
