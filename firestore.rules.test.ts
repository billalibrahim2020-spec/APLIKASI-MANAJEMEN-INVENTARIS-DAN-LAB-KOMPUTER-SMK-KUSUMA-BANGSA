/**
 * Security Rule Verification Specification (Phase 0 TDD)
 * Maps each of the Dirty Dozen adversarial payloads to expected PERMISSION_DENIED outcomes.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payloadSummary: Record<string, unknown>;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated List Read',
    collection: 'school_inventory',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { auth: null },
  },
  {
    id: 2,
    name: 'Uninvited Signed-In User Read',
    collection: 'inspection_sessions',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { uid: 'stranger_1', email: 'stranger@example.com', email_verified: true },
  },
  {
    id: 3,
    name: 'Email Spoofing with Unverified Email',
    collection: 'app_config',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { uid: 'spoof_1', email: 'billalibrahim2020@gmail.com', email_verified: false },
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection',
    collection: 'school_inventory',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { id: 'item_x', isAdminOverride: true },
  },
  {
    id: 5,
    name: 'Role Self-Escalation on Staff Claim',
    collection: 'staff_members',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { inviteRole: 'Viewer', claimedRole: 'Admin' },
  },
  {
    id: 6,
    name: 'PII Cross-User Profile Read',
    collection: 'user_profiles',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { callerUid: 'staff_1', targetUid: 'staff_2' },
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    collection: 'lab_units',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { createdAt: '1999-01-01T00:00:00Z' },
  },
  {
    id: 8,
    name: 'Path ID Poisoning',
    collection: 'lab_units',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { docId: 'bad$id!#' },
  },
  {
    id: 9,
    name: 'Payload Size Exhaustion on Notes',
    collection: 'lab_units',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { notesLength: 500000 },
  },
  {
    id: 10,
    name: 'Viewer Write Escalation',
    collection: 'inspection_sessions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { role: 'Viewer', status: 'Selesai' },
  },
  {
    id: 11,
    name: 'Terminal Loan State Mutation',
    collection: 'item_loans',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { fromStatus: 'Sudah Dikembalikan', toStatus: 'Dipinjam' },
  },
  {
    id: 12,
    name: 'Immutable CreatedAt Overwrite',
    collection: 'lab_loans',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { attemptedField: 'createdAt' },
  },
  {
    id: 13,
    name: 'Password Account Spoofing Google Invite',
    collection: 'staff_members',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { signInProvider: 'password', email: 'invited@gmail.com', email_verified: false },
  },
  {
    id: 14,
    name: 'Duplicate Labkom Bootstrap Claim',
    collection: 'admins_meta',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { docId: 'labkom_bootstrap', alreadyExists: true },
  },
  {
    id: 15,
    name: 'Unprivileged List on Staff Accounts',
    collection: 'staff_accounts',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { role: 'Petugas Lab' },
  },
  {
    id: 16,
    name: 'Unauthenticated Read on Saran Pengguna',
    collection: 'saran_pengguna',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { auth: null },
  },
  {
    id: 17,
    name: 'Public Submit Spoofing Resolved Status',
    collection: 'saran_pengguna',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { auth: null, status: 'Selesai Diperbaiki' },
  },
  {
    id: 18,
    name: 'Non-Admin List on Public Catalog',
    collection: 'public_catalog',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { auth: null },
  },
];

