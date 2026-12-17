/**
 * Phase 0 Adversarial Security Rules Test Specification (Dirty Dozen)
 * Documents the 12 mandatory PERMISSION_DENIED payloads targeting Firestore Rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Email Spoofing',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: { uid: 'userA', email: 'spoof@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-Tenant Profile Read (PII Leak)',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Collection Enumeration Scraping on Users',
    operation: 'list',
    path: '/users',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / Privilege Field Injection (isAdmin)',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { isAdmin: true, role: 'superuser' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on Subcollection Create',
    operation: 'create',
    path: '/users/userA/days/2026-12-03',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userB', date: '2026-12-03', water: 500, foods: [], takenSupplements: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable Ownership / CreatedAt Tampering',
    operation: 'update',
    path: '/users/userA/weightLogs/log_1',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userB', weight: 70 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/users/userA/days/2026-12-03',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      date: '2026-12-03',
      water: 200,
      foods: [],
      takenSupplements: [],
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Path Variable Poisoning (Invalid Date ID)',
    operation: 'create',
    path: '/users/userA/days/invalid_date_key',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', date: 'invalid_date_key', water: 0, foods: [], takenSupplements: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Denial-of-Wallet Oversized Note Bomb',
    operation: 'create',
    path: '/users/userA/weightLogs/log_bomb',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      date: '2026-12-03',
      weight: 72,
      note: 'x'.repeat(20000),
      sortOrder: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded Array Exhaustion on Day Foods',
    operation: 'create',
    path: '/users/userA/days/2026-12-03',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      date: '2026-12-03',
      water: 0,
      takenSupplements: [],
      foods: Array.from({ length: 150 }, (_, i) => ({ id: `f_${i}`, name: 'Spam' })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Type / Range Poisoning',
    operation: 'update',
    path: '/users/userA/days/2026-12-03',
    auth: { uid: 'userA', email_verified: true },
    payload: { water: -999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned Subcollection Write Without Parent User',
    operation: 'create',
    path: '/users/userA/customFoods/food_orphan',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', id: 'food_orphan', name: 'Orphan Food' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Body Measurement Range Poisoning',
    operation: 'create',
    path: '/users/userA/bodyMeasurements/meas_bad',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', id: 'meas_bad', date: '2026-12-03', waistCm: 999, note: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Shopping Item Shadow Field / Invalid Category',
    operation: 'create',
    path: '/users/userA/shoppingItems/shop_bad',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      id: 'shop_bad',
      name: 'Frango',
      quantityHint: '1 kg',
      category: 'admin_hack',
      checked: false,
      source: 'manual',
    },
    expected: 'PERMISSION_DENIED',
  },
];
