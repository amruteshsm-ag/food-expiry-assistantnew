export const APP_NAME = 'Food Expiry Assistant';
export const APP_SUBTITLE = 'Retail Expiry Tracker';

export const PRODUCT_CATEGORIES = [
  'Dairy',
  'Bakery',
  'Fresh Produce',
  'Beverages',
  'Frozen',
  'Packaged Foods',
  'Snacks',
  'Condiments',
  'Staples',
];

export const QUANTITY_UNITS = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'g', label: 'Gram (g)' },
  { value: 'L', label: 'Litre (L)' },
  { value: 'ml', label: 'Millilitre (ml)' },
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'packets', label: 'Packets' },
  { value: 'boxes', label: 'Boxes' },
  { value: 'bottles', label: 'Bottles' },
  { value: 'dozens', label: 'Dozens' },
];

export const EXPIRY_THRESHOLDS_DEFAULT = {
  URGENT_DAYS: 3,
  WARNING_DAYS: 7,
};

export const IMPLEMENTATION_PHASES = [
  { phase: 1, name: 'Project Setup & Database Connection', status: 'Completed' },
  { phase: 2, name: 'Authentication & Simple Dashboard', status: 'Completed' },
  { phase: 3, name: 'Inventory Management & Quick Product Entry', status: 'Completed' },
  { phase: 4, name: 'Product Batch Management & Expiry Calculations', status: 'Completed' },
  { phase: 5, name: 'OCR Product Scanning (Tesseract.js)', status: 'Completed' },
  { phase: 6, name: 'Expiry Alerts & FEFO Prioritisation', status: 'Completed' },
  { phase: 7, name: 'Simple AI Chat Assistant', status: 'Completed' },
  { phase: 8, name: 'Testing & Final Integration', status: 'Completed' },
];
