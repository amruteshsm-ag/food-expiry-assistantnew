const MONTHS = {
  JAN: 1,
  JANUARY: 1,
  FEB: 2,
  FEBRUARY: 2,
  MAR: 3,
  MARCH: 3,
  APR: 4,
  APRIL: 4,
  MAY: 5,
  JUN: 6,
  JUNE: 6,
  JUL: 7,
  JULY: 7,
  AUG: 8,
  AUGUST: 8,
  SEP: 9,
  SEPT: 9,
  SEPTEMBER: 9,
  OCT: 10,
  OCTOBER: 10,
  NOV: 11,
  NOVEMBER: 11,
  DEC: 12,
  DECEMBER: 12,
};

const EXPIRY_KEYWORD_REGEX =
  /\b(EXP(?:IRY)?|EXPIRES|USE\s*BY|BEST\s*BEFORE|B\.?\s*B\.?|VALID\s*UP\s*TO|DOE)\b/i;
const MFG_KEYWORD_REGEX =
  /\b(MFG|MFD|M\.?\s*F\.?\s*G\.?|PKD|P\.?\s*K\.?\s*D\.?|PACKED|MANUF(?:ACTURED)?|PROD(?:UCTION)?|DOM)\b/i;
const BATCH_REGEX =
  /\b(?:BATCH(?:\s*NO\.?)?|B\.?\s*NO\.?|LOT(?:\s*NO\.?)?)\s*[:.#-]?\s*([A-Z0-9][A-Z0-9/-]{2,20})\b/i;

function pad2(num) {
  return String(num).padStart(2, '0');
}

function normalizeYear(rawYear) {
  const num = Number.parseInt(rawYear, 10);
  if (rawYear.length === 4) return num;
  if (rawYear.length === 2) {
    return num <= 49 ? 2000 + num : 1900 + num;
  }
  return num;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toValidIsoDate(year, month, day) {
  if (year < 2000 || year > 2099 || month < 1 || month > 12) return null;
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function classifyContextKeyword(prefixText) {
  const expMatch = prefixText.match(EXPIRY_KEYWORD_REGEX);
  const mfgMatch = prefixText.match(MFG_KEYWORD_REGEX);
  if (expMatch && mfgMatch) {
    return prefixText.lastIndexOf(expMatch[0]) > prefixText.lastIndexOf(mfgMatch[0])
      ? 'expiry'
      : 'manufacturing';
  }
  if (expMatch) return 'expiry';
  if (mfgMatch) return 'manufacturing';
  return 'unknown';
}

/**
 * Extracts candidate manufacturing dates, expiry dates, and batch numbers from
 * raw OCR text printed on retail food packaging.
 */
export function parseOcrLabelText(rawText = '', ocrConfidence = null) {
  const text = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/[|]/g, ' ');

  if (!text.trim()) {
    return {
      manufacturingDate: null,
      expiryDate: null,
      batchNumber: null,
      candidates: [],
      isUncertain: true,
      needsConfirmation: true,
      ocrConfidence,
      warnings: ['No readable text was detected. Please upload a clearer image or enter dates manually.'],
    };
  }

  const lines = text.split('\n');
  const candidates = [];
  const seenKey = new Set();

  function addCandidate({ isoDate, rawMatch, format, precision, roleHint, lineIndex, index }) {
    if (!isoDate) return;
    const key = `${isoDate}|${lineIndex}|${index}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    candidates.push({
      isoDate,
      rawMatch: rawMatch.trim(),
      format,
      precision,
      roleHint,
      lineIndex,
      index,
    });
  }

  const monthNamesPattern = Object.keys(MONTHS).join('|');
  const dmyTextMonthRegex = new RegExp(
    `\\b(\\d{1,2})[\\s./-]*(${monthNamesPattern})[\\s./,-]*(\\d{2,4})\\b`,
    'gi'
  );
  const mdyTextMonthRegex = new RegExp(
    `\\b(${monthNamesPattern})[\\s./-]+(\\d{1,2})(?:st|nd|rd|th)?[\\s,./-]+(\\d{2,4})\\b`,
    'gi'
  );
  const isoRegex = /\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/g;
  const dmyNumericRegex = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g;
  const monthYearTextRegex = new RegExp(
    `\\b(${monthNamesPattern})[\\s./,-]+(\\d{2,4})\\b`,
    'gi'
  );
  const monthYearNumRegex = /\b(0?[1-9]|1[0-2])[./-](20\d{2})\b/g;

  lines.forEach((line, lineIndex) => {
    // 1. YYYY-MM-DD / YYYY/MM/DD
    for (const match of line.matchAll(isoRegex)) {
      const year = Number.parseInt(match[1], 10);
      const month = Number.parseInt(match[2], 10);
      const day = Number.parseInt(match[3], 10);
      const prefix = line.slice(Math.max(0, match.index - 32), match.index);
      addCandidate({
        isoDate: toValidIsoDate(year, month, day),
        rawMatch: match[0],
        format: 'YYYY-MM-DD',
        precision: 'day',
        roleHint: classifyContextKeyword(prefix),
        lineIndex,
        index: match.index,
      });
    }

    // 2. DD MMM YYYY / DD-MMM-YY
    for (const match of line.matchAll(dmyTextMonthRegex)) {
      const day = Number.parseInt(match[1], 10);
      const month = MONTHS[match[2].toUpperCase()];
      const year = normalizeYear(match[3]);
      const prefix = line.slice(Math.max(0, match.index - 32), match.index);
      addCandidate({
        isoDate: toValidIsoDate(year, month, day),
        rawMatch: match[0],
        format: 'DD MMM YYYY',
        precision: 'day',
        roleHint: classifyContextKeyword(prefix),
        lineIndex,
        index: match.index,
      });
    }

    // 3. MMM DD YYYY
    for (const match of line.matchAll(mdyTextMonthRegex)) {
      const month = MONTHS[match[1].toUpperCase()];
      const day = Number.parseInt(match[2], 10);
      const year = normalizeYear(match[3]);
      const prefix = line.slice(Math.max(0, match.index - 32), match.index);
      addCandidate({
        isoDate: toValidIsoDate(year, month, day),
        rawMatch: match[0],
        format: 'MMM DD YYYY',
        precision: 'day',
        roleHint: classifyContextKeyword(prefix),
        lineIndex,
        index: match.index,
      });
    }

    // 4. DD/MM/YYYY, DD-MM-YY, DD.MM.YYYY (standard in India / retail)
    for (const match of line.matchAll(dmyNumericRegex)) {
      const p1 = Number.parseInt(match[1], 10);
      const p2 = Number.parseInt(match[2], 10);
      const year = normalizeYear(match[3]);
      // Avoid re-matching YYYY-MM-DD
      if (match[1].length === 4) continue;

      let day = p1;
      let month = p2;
      let format = 'DD/MM/YYYY';
      // If middle value > 12 and first <= 12, interpret as MM/DD/YYYY
      if (p2 > 12 && p1 <= 12) {
        month = p1;
        day = p2;
        format = 'MM/DD/YYYY';
      }

      const prefix = line.slice(Math.max(0, match.index - 32), match.index);
      addCandidate({
        isoDate: toValidIsoDate(year, month, day),
        rawMatch: match[0],
        format,
        precision: 'day',
        roleHint: classifyContextKeyword(prefix),
        lineIndex,
        index: match.index,
      });
    }

    // 5. Month + Year only (e.g. DEC 2026 or 12/2026) when no day-level match covers same position
    for (const match of line.matchAll(monthYearTextRegex)) {
      const month = MONTHS[match[1].toUpperCase()];
      const year = normalizeYear(match[2]);
      const prefix = line.slice(Math.max(0, match.index - 32), match.index);
      const roleHint = classifyContextKeyword(prefix);
      const overlap = candidates.some(
        (c) =>
          c.lineIndex === lineIndex &&
          match.index >= c.index &&
          match.index <= c.index + c.rawMatch.length
      );
      if (!overlap) {
        const day = roleHint === 'manufacturing' ? 1 : daysInMonth(year, month);
        addCandidate({
          isoDate: toValidIsoDate(year, month, day),
          rawMatch: match[0],
          format: 'MMM YYYY',
          precision: 'month',
          roleHint,
          lineIndex,
          index: match.index,
        });
      }
    }

    for (const match of line.matchAll(monthYearNumRegex)) {
      const month = Number.parseInt(match[1], 10);
      const year = Number.parseInt(match[2], 10);
      const prefix = line.slice(Math.max(0, match.index - 32), match.index);
      const roleHint = classifyContextKeyword(prefix);
      const overlap = candidates.some(
        (c) =>
          c.lineIndex === lineIndex &&
          match.index >= c.index &&
          match.index <= c.index + c.rawMatch.length
      );
      if (!overlap) {
        const day = roleHint === 'manufacturing' ? 1 : daysInMonth(year, month);
        addCandidate({
          isoDate: toValidIsoDate(year, month, day),
          rawMatch: match[0],
          format: 'MM/YYYY',
          precision: 'month',
          roleHint,
          lineIndex,
          index: match.index,
        });
      }
    }
  });

  // Extract optional printed batch number
  const batchMatch = text.match(BATCH_REGEX);
  const batchNumber = batchMatch ? batchMatch[1].toUpperCase() : null;

  // Choose manufacturing and expiry dates
  const explicitMfg = candidates.find((c) => c.roleHint === 'manufacturing');
  const explicitExp = candidates.find((c) => c.roleHint === 'expiry');

  let manufacturingDate = explicitMfg?.isoDate || null;
  let expiryDate = explicitExp?.isoDate || null;

  const warnings = [];

  if (!explicitExp && candidates.length > 0) {
    const sorted = [...candidates].sort((a, b) => a.isoDate.localeCompare(b.isoDate));
    if (sorted.length >= 2) {
      if (!manufacturingDate) manufacturingDate = sorted[0].isoDate;
      expiryDate = sorted[sorted.length - 1].isoDate;
      warnings.push(
        'Dates were inferred by chronological order without explicit EXP/MFG labels. Please verify carefully.'
      );
    } else {
      expiryDate = sorted[0].isoDate;
      warnings.push(
        'Only one date was detected without an explicit EXP label. Please confirm whether it is the expiry date.'
      );
    }
  }

  if (candidates.some((c) => c.precision === 'month' && c.isoDate === expiryDate)) {
    warnings.push(
      'Expiry date was printed as Month/Year only and resolved to the end of that month.'
    );
  }

  if (ocrConfidence !== null && ocrConfidence < 65) {
    warnings.push(
      `OCR confidence is low (${Math.round(ocrConfidence)}%). Verify all numbers against the physical label.`
    );
  }

  if (candidates.length === 0) {
    warnings.push(
      'No valid date pattern could be extracted from the image. Enter the expiry date manually below.'
    );
  }

  if (manufacturingDate && expiryDate && expiryDate < manufacturingDate) {
    warnings.push(
      'Extracted expiry date appears earlier than manufacturing date — please correct manually.'
    );
  }

  const isUncertain =
    !expiryDate ||
    !explicitExp ||
    (ocrConfidence !== null && ocrConfidence < 70) ||
    warnings.length > 0;

  return {
    manufacturingDate,
    expiryDate,
    batchNumber,
    candidates,
    isUncertain,
    needsConfirmation: true,
    ocrConfidence: ocrConfidence !== null ? Number(ocrConfidence.toFixed(2)) : null,
    warnings,
  };
}
