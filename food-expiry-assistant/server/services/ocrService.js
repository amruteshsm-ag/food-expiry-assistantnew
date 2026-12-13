import Tesseract from 'tesseract.js';
import { ApiError } from '../utils/validators.js';
import { logger } from '../utils/logger.js';
import { logActivity } from './activityLogService.js';
import { createBatch } from './batchService.js';
import { parseOcrLabelText } from './ocrDateParser.js';
import { createLabelSignedUrl, uploadLabelImage } from './storageService.js';

/**
 * Runs Tesseract OCR on an uploaded product label image buffer, uploads the
 * image to Supabase Storage, and extracts candidate manufacturing/expiry dates.
 */
export async function scanProductLabel(actor, file) {
  const labelImagePath = await uploadLabelImage({
    buffer: file.buffer,
    mimeType: file.mimetype,
    storeId: actor.store_id,
    userId: actor.id,
  });

  const labelPreviewUrl = await createLabelSignedUrl(labelImagePath);

  let rawText = '';
  let confidence = null;
  let ocrFailed = false;
  let ocrFailureReason = null;

  try {
    const result = await Tesseract.recognize(file.buffer, 'eng', {
      logger: () => {},
    });
    rawText = result?.data?.text || '';
    confidence =
      typeof result?.data?.confidence === 'number'
        ? result.data.confidence
        : null;
  } catch (err) {
    ocrFailed = true;
    ocrFailureReason =
      'OCR engine could not process this image cleanly. Please enter or verify the dates manually.';
    logger.warn('Tesseract OCR failed', { message: err.message });
  }

  const parsed = parseOcrLabelText(rawText, confidence);
  if (ocrFailed && ocrFailureReason) {
    parsed.warnings = [ocrFailureReason, ...(parsed.warnings || [])];
  }

  await logActivity({
    storeId: actor.store_id,
    userId: actor.id,
    action: 'OCR_LABEL_SCANNED',
    entityType: 'product_label',
    details: {
      ocrFailed,
      ocrConfidence: parsed.ocrConfidence,
      extractedExpiry: parsed.expiryDate,
      extractedMfg: parsed.manufacturingDate,
      labelImagePath,
    },
  });

  return {
    ...parsed,
    ocrFailed,
    rawText: rawText.trim(),
    labelImagePath,
    labelPreviewUrl,
  };
}

/**
 * Saves an OCR-extracted batch ONLY after explicit staff confirmation.
 */
export async function saveVerifiedOcrBatch(reqDb, actor, payload) {
  if (payload.confirmed !== true) {
    throw new ApiError(
      400,
      'CONFIRMATION_REQUIRED',
      'Uncertain or extracted OCR dates cannot be saved without explicit staff confirmation.'
    );
  }

  return createBatch(reqDb, actor, {
    ...payload,
    is_date_verified: true,
  });
}
