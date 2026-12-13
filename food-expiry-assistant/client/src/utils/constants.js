export const APP_NAME = 'Food Expiry Assistant';
export const APP_SUBTITLE = 'Retail Expiry & Inventory Intelligence';

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  STORE_MANAGER: 'store_manager',
  INVENTORY_STAFF: 'inventory_staff',
};

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  store_manager: 'Store Manager',
  inventory_staff: 'Inventory Staff',
};

export const STORE_TYPE_LABELS = {
  supermarket: 'Supermarket',
  hypermarket: 'Hypermarket',
  warehouse: 'Warehouse',
  dark_store: 'Dark Store (Quick-Commerce)',
};

export const PRODUCT_CATEGORIES = [
  'Dairy & Eggs',
  'Bakery',
  'Fresh Produce',
  'Frozen Foods',
  'Beverages',
  'Meat & Seafood',
  'Packaged Snacks',
  'Condiments & Sauces',
  'Grains & Staples',
];

export const STORAGE_TYPE_LABELS = {
  ambient: 'Ambient (Shelf)',
  chilled: 'Chilled (2–8°C)',
  frozen: 'Frozen (-18°C)',
  produce: 'Produce Cold Rack',
};

export const BATCH_STATUS_META = {
  active: { label: 'Active', tone: 'success' },
  near_expiry: { label: 'Near Expiry', tone: 'warning' },
  critical: { label: 'Critical', tone: 'danger' },
  expired: { label: 'Expired', tone: 'danger' },
  depleted: { label: 'Depleted', tone: 'neutral' },
  quarantined: { label: 'Quarantined', tone: 'warning' },
  disposed: { label: 'Disposed', tone: 'neutral' },
};

export const MOVEMENT_TYPE_LABELS = {
  received: 'Stock Received (+)',
  sold: 'Sold / Dispatched (-)',
  adjusted: 'Physical Count Set (=)',
  transferred: 'Transferred Out (-)',
  wastage: 'Recorded Wastage (-)',
  disposed: 'Disposed (-)',
};

export const WASTAGE_REASON_LABELS = {
  expired: 'Expired',
  damaged: 'Damaged Packaging',
  spoiled: 'Spoiled / Quality Issue',
  quality_reject: 'Quality Reject',
};

export const PRIORITY_META = {
  critical: { label: 'Critical', tone: 'danger' },
  high: { label: 'High Priority', tone: 'danger' },
  medium: { label: 'Medium Priority', tone: 'warning' },
  low: { label: 'Low Priority', tone: 'neutral' },
  normal: { label: 'Normal', tone: 'success' },
};

export const ALERT_TYPE_LABELS = {
  expired: 'Expired',
  critical_batch: 'Critical Batch',
  approaching_expiry: 'Approaching Expiry',
  quantity_changed: 'Quantity Changed',
  review_required: 'Review Required',
};

export const ALERT_STATUS_META = {
  open: { label: 'Open', tone: 'danger' },
  acknowledged: { label: 'Acknowledged', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  dismissed: { label: 'Dismissed', tone: 'neutral' },
};

export const EXPIRY_THRESHOLDS_DEFAULT = {
  CRITICAL_MAX_DAYS: 0,
  HIGH_MAX_DAYS: 3,
  MEDIUM_MAX_DAYS: 7,
  LOW_MAX_DAYS: 15,
};

export const IMPLEMENTATION_PHASES = [
  { phase: 1, name: 'Project Setup & Architecture', status: 'Completed' },
  { phase: 2, name: 'Database Design & Supabase Connection', status: 'Completed' },
  { phase: 3, name: 'Authentication & Role Management', status: 'Completed' },
  { phase: 4, name: 'Inventory & Batch Management', status: 'Completed' },
  { phase: 5, name: 'Expiry Calculation & FEFO Prioritisation', status: 'Completed' },
  { phase: 6, name: 'OCR Date Extraction (Tesseract.js)', status: 'Completed' },
  { phase: 7, name: 'Automated Expiry Alerts', status: 'Completed' },
  { phase: 8, name: 'AI Inventory Chat Assistant', status: 'Completed' },
  { phase: 9, name: 'Analytics Dashboard & CSV Reports', status: 'Completed' },
  { phase: 10, name: 'Testing, Security & Deployment', status: 'Completed' },
];
