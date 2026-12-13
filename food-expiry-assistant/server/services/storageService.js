import crypto from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { logger } from '../utils/logger.js';

export const LABEL_BUCKET = 'product-labels';

let bucketChecked = false;

async function ensureLabelBucket() {
  if (!supabaseAdmin || bucketChecked) return;

  const { data: existing, error: getErr } =
    await supabaseAdmin.storage.getBucket(LABEL_BUCKET);

  if (existing && !getErr) {
    bucketChecked = true;
    return;
  }

  const { error: createErr } = await supabaseAdmin.storage.createBucket(LABEL_BUCKET, {
    public: false,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png'],
  });

  if (createErr && !createErr.message?.toLowerCase().includes('already exists')) {
    throw new Error(`Unable to prepare storage bucket: ${createErr.message}`);
  }

  bucketChecked = true;
}

/**
 * Uploads a validated product label image buffer to Supabase Storage.
 * Returns the stored object path or null if storage upload is unavailable.
 */
export async function uploadLabelImage({ buffer, mimeType, storeId, userId }) {
  if (!supabaseAdmin) return null;

  try {
    await ensureLabelBucket();

    const ext = mimeType === 'image/png' ? 'png' : 'jpg';
    const fileId = crypto.randomUUID();
    const folder = storeId || 'unscoped';
    const objectPath = `${folder}/${userId}/${fileId}.${ext}`;

    const { error } = await supabaseAdmin.storage
      .from(LABEL_BUCKET)
      .upload(objectPath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      logger.warn('Supabase Storage upload failed', { message: error.message });
      return null;
    }

    return objectPath;
  } catch (err) {
    logger.warn('Storage bucket preparation/upload skipped', { message: err.message });
    return null;
  }
}

/**
 * Generates a short-lived signed URL for viewing a stored label image.
 */
export async function createLabelSignedUrl(objectPath, expiresInSeconds = 3600) {
  if (!supabaseAdmin || !objectPath) return null;

  const { data, error } = await supabaseAdmin.storage
    .from(LABEL_BUCKET)
    .createSignedUrl(objectPath, expiresInSeconds);

  if (error) return null;
  return data?.signedUrl || null;
}
