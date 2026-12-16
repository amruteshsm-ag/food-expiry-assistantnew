import Tesseract from 'tesseract.js';
import { logger } from '../utils/logger.js';
import { ApiError } from '../utils/validators.js';
import { quickAddEntry } from './inventoryService.js';
import { parseOcrProductLabel } from './ocrParser.js';

export async function scanProductLabel(reqDb, user, file) {
  const { data: knownProducts } = await reqDb
    .from('products')
    .select('id, product_name, category, brand, barcode')
    .eq('store_id', user.store_id)
    .limit(200);

  let rawText = '';
  let confidence = null;
  let ocrFailed = false;

  try {
    const result = await Tesseract.recognize(file.buffer, 'eng', {
      logger: () => {},
    });
    rawText = result?.data?.text || '';
    confidence =
      typeof result?.data?.confidence === 'number' ? result.data.confidence : null;
  } catch (err) {
    ocrFailed = true;
    logger.warn('Tesseract OCR failed', { message: err.message });
  }

  const parsed = parseOcrProductLabel(rawText, confidence, knownProducts || []);
  if (ocrFailed) {
    parsed.unclearImage = true;
    parsed.isUncertain = true;
    parsed.warnings = [
      'OCR engine could not read the image clearly. Please enter the product and expiry date manually.',
    ];
  }

  return {
    ...parsed,
    ocrFailed,
    rawText: rawText.trim(),
  };
}

export async function confirmAndSaveOcrProduct(reqDb, user, payload) {
  if (payload.confirmed !== true) {
    throw new ApiError(
      400,
      'CONFIRMATION_REQUIRED',
      'Uncertain OCR expiry dates cannot be saved without confirmation.'
    );
  }

  return quickAddEntry(reqDb, user, payload);
}
