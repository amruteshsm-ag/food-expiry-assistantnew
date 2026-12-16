/**
 * Custom operational HTTP error with status code and machine-readable code.
 */
export class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const VALID_QUANTITY_UNITS = [
  'kg',
  'g',
  'L',
  'ml',
  'pcs',
  'packets',
  'boxes',
  'bottles',
  'dozens',
];

export const VALID_ROLES = ['super_admin', 'store_manager', 'inventory_staff'];
export const VALID_STORE_TYPES = ['supermarket', 'hypermarket', 'warehouse', 'dark_store'];
export const VALID_STORAGE_TYPES = ['ambient', 'chilled', 'frozen', 'produce'];
export const VALID_BATCH_STATUSES = [
  'active',
  'near_expiry',
  'critical',
  'expired',
  'depleted',
  'quarantined',
  'disposed',
];
export const VALID_MOVEMENT_TYPES = [
  'received',
  'sold',
  'adjusted',
  'transferred',
  'wastage',
  'disposed',
];
export const VALID_WASTAGE_REASONS = [
  'expired',
  'damaged',
  'spoiled',
  'quality_reject',
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_REGEX.test(value.trim());
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_REGEX.test(value.trim())) {
    return false;
  }
  const date = new Date(`${value.trim()}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value.trim();
}

export function assertNonEmptyString(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
  }
  return value.trim();
}

export function parseNonNegativeNumber(value, fieldName) {
  const num = Number(value);
  if (value === '' || value === null || value === undefined || Number.isNaN(num) || num < 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be a non-negative number.`
    );
  }
  return num;
}

export function parseNonNegativeInteger(value, fieldName) {
  const num = Number(value);
  if (
    value === '' ||
    value === null ||
    value === undefined ||
    !Number.isInteger(num) ||
    num < 0
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be a non-negative whole number.`
    );
  }
  return num;
}

export function parsePositiveInteger(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be a positive whole number.`
    );
  }
  return num;
}

export function parsePositiveNumber(value, fieldName) {
  const num = Number(value);
  if (
    value === '' ||
    value === null ||
    value === undefined ||
    !Number.isFinite(num) ||
    num <= 0
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be greater than 0.`
    );
  }
  return Math.round(num * 100) / 100;
}

export function assertValidQuantityUnit(value) {
  if (typeof value !== 'string' || !VALID_QUANTITY_UNITS.includes(value.trim())) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `Unit of Measurement must be one of: ${VALID_QUANTITY_UNITS.join(', ')}.`
    );
  }
  return value.trim();
}

export function parsePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page || '1', 10) || 1);
  const rawLimit = Number.parseInt(query.limit || '20', 10) || 20;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
}
