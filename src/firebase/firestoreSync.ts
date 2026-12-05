import {
  collection,
  doc,
  DocumentReference,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LAB_COUNTS,
  DEFAULT_LAB_DEVICE_TYPES,
  DEFAULT_LAB_NAMES,
  DEFAULT_LAB_STATUSES,
  DEFAULT_LOCATIONS,
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_USER_ACCOUNTS,
} from '../constants';
import {
  AppData,
  InspectionSession,
  InventoryChangeLog,
  InventoryLog,
  InventoryQuantityChangeLog,
  ItemLoan,
  LabAvailabilityStatus,
  LabDeviceUnit,
  LabId,
  LabLoan,
  SchoolInventoryItem,
  SchoolSettings,
} from '../types';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

export interface RemoteSyncTracker {
  configExists: boolean;
  configHash: string;
  labUnits: Map<string, string>;
  sessions: Map<string, string>;
  schoolInventory: Map<string, string>;
  inventoryLogs: Map<string, string>;
  inventoryHistory: Map<string, string>;
  quantityChangeLogs: Map<string, string>;
  itemLoans: Map<string, string>;
  labLoans: Map<string, string>;
}

export function createEmptySyncTracker(): RemoteSyncTracker {
  return {
    configExists: false,
    configHash: '',
    labUnits: new Map(),
    sessions: new Map(),
    schoolInventory: new Map(),
    inventoryLogs: new Map(),
    inventoryHistory: new Map(),
    quantityChangeLogs: new Map(),
    itemLoans: new Map(),
    labLoans: new Map(),
  };
}

function toSafeId(id: string): string {
  const clean = String(id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_');
  return (clean || `doc_${Date.now()}`).slice(0, 128);
}

function clampStr(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val : String(val ?? '');
  return s.slice(0, maxLen);
}

function clampNonEmpty(val: unknown, fallback: string, maxLen: number): string {
  const s = clampStr(val, maxLen).trim();
  return s.length > 0 ? s : fallback.slice(0, maxLen);
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.keys(obj).forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

// -----------------------------------------------------------------------------
// Schema-synchronized Payload Sanitizers (matches firebase-blueprint.json)
// -----------------------------------------------------------------------------
function sanitizeAppConfig(data: AppData, uid: string): Record<string, unknown> {
  const settings: SchoolSettings = {
    schoolName: clampNonEmpty(data.schoolSettings.schoolName, DEFAULT_SCHOOL_SETTINGS.schoolName, 200),
    schoolSubtitle: clampStr(data.schoolSettings.schoolSubtitle, 200),
    principalName: clampStr(data.schoolSettings.principalName, 200),
    principalNip: clampStr(data.schoolSettings.principalNip, 100),
    labHeadName: clampStr(data.schoolSettings.labHeadName, 200),
  };

  const clampCount = (n: unknown, def: number) => {
    const num = Math.round(Number(n));
    return Number.isFinite(num) ? Math.min(Math.max(num, 0), 500) : def;
  };
  const clampStatus = (s: unknown): LabAvailabilityStatus =>
    s === 'Tidak Dapat Digunakan' ? 'Tidak Dapat Digunakan' : 'Tersedia';

  const labCounts: Record<LabId, number> = {
    lab1: clampCount(data.labCounts.lab1, DEFAULT_LAB_COUNTS.lab1),
    lab2: clampCount(data.labCounts.lab2, DEFAULT_LAB_COUNTS.lab2),
    lab3: clampCount(data.labCounts.lab3, DEFAULT_LAB_COUNTS.lab3),
    lab4: clampCount(data.labCounts.lab4, DEFAULT_LAB_COUNTS.lab4),
    lab5: clampCount(data.labCounts.lab5, DEFAULT_LAB_COUNTS.lab5),
  };
  const labStatuses: Record<LabId, LabAvailabilityStatus> = {
    lab1: clampStatus(data.labStatuses.lab1),
    lab2: clampStatus(data.labStatuses.lab2),
    lab3: clampStatus(data.labStatuses.lab3),
    lab4: clampStatus(data.labStatuses.lab4),
    lab5: clampStatus(data.labStatuses.lab5),
  };
  const labNames: Record<LabId, string> = {
    lab1: clampNonEmpty(data.labNames.lab1, DEFAULT_LAB_NAMES.lab1, 200),
    lab2: clampNonEmpty(data.labNames.lab2, DEFAULT_LAB_NAMES.lab2, 200),
    lab3: clampNonEmpty(data.labNames.lab3, DEFAULT_LAB_NAMES.lab3, 200),
    lab4: clampNonEmpty(data.labNames.lab4, DEFAULT_LAB_NAMES.lab4, 200),
    lab5: clampNonEmpty(data.labNames.lab5, DEFAULT_LAB_NAMES.lab5, 200),
  };

  const sanitizeList = (arr: string[], fallback: string[]) => {
    const cleaned = Array.from(
      new Set((arr || []).map((v) => clampStr(v, 200).trim()).filter(Boolean))
    ).slice(0, 100);
    return cleaned.length > 0 ? cleaned : [...fallback];
  };

  return {
    schoolSettings: settings,
    labCounts,
    labStatuses,
    labNames,
    categories: sanitizeList(data.categories, DEFAULT_CATEGORIES),
    locations: sanitizeList(data.locations, DEFAULT_LOCATIONS),
    labDeviceTypes: sanitizeList(data.labDeviceTypes, DEFAULT_LAB_DEVICE_TYPES),
    initialized: true,
    updatedBy: toSafeId(uid),
  };
}

function sanitizeLabUnit(unit: LabDeviceUnit, uid: string): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(unit.id),
    code: clampNonEmpty(unit.code, 'UNIT-001', 100),
    unitNumber: Math.min(Math.max(Math.round(Number(unit.unitNumber) || 0), 0), 10000),
    name: clampNonEmpty(unit.name, 'Perangkat Lab', 200),
    deviceType: clampNonEmpty(unit.deviceType, 'PC', 100),
    labId: unit.labId,
    brand: clampStr(unit.brand, 200),
    model: clampStr(unit.model, 200),
    specs: clampStr(unit.specs, 1500),
    serialNumber: unit.serialNumber ? clampStr(unit.serialNumber, 200) : undefined,
    condition: unit.condition || 'Baik',
    unitStatus: unit.unitStatus || 'Aktif',
    notes: clampStr(unit.notes, 1500),
    updatedBy: toSafeId(uid),
  });
}

function sanitizeSession(session: InspectionSession, uid: string): Record<string, unknown> {
  const pcs = (session.pcs || []).slice(0, 250).map((pc) =>
    stripUndefined({
      pcNumber: clampNonEmpty(pc.pcNumber, 'PC 01', 40),
      index: Math.round(Number(pc.index) || 1),
      unitId: pc.unitId ? toSafeId(pc.unitId) : undefined,
      inventoryCode: pc.inventoryCode ? clampStr(pc.inventoryCode, 100) : undefined,
      deviceType: pc.deviceType ? clampStr(pc.deviceType, 100) : undefined,
      unitStatus: pc.unitStatus || 'Aktif',
      overallCondition: pc.overallCondition || 'Belum Diperiksa',
      inspected: Boolean(pc.inspected),
      components: pc.components || {},
      note: clampStr(pc.note, 500),
    })
  );

  const extraDevices = (session.extraDevices || []).slice(0, 250).map((ext) => ({
    unitId: toSafeId(ext.unitId),
    inventoryCode: clampNonEmpty(ext.inventoryCode, '-', 100),
    deviceName: clampNonEmpty(ext.deviceName, 'Perangkat', 200),
    deviceType: clampNonEmpty(ext.deviceType, 'Perangkat lainnya', 100),
    unitStatus: ext.unitStatus || 'Aktif',
    condition: ext.condition || 'Belum Diperiksa',
    note: clampStr(ext.note, 500),
  }));

  return {
    sessionKey: toSafeId(session.sessionKey),
    date: clampNonEmpty(session.date, '2026-01-01', 40),
    dayName: clampNonEmpty(session.dayName, 'Senin', 40),
    semester: session.semester === 'Genap' ? 'Genap' : 'Ganjil',
    labId: session.labId,
    labName: clampNonEmpty(session.labName, 'Lab Komputer 1', 200),
    labShortName: clampNonEmpty(session.labShortName, 'Lab Komputer 1', 200),
    pcCount: Math.min(Math.max(Math.round(Number(session.pcCount) || 0), 0), 500),
    officer: clampNonEmpty(session.officer, 'Petugas Labkom', 200),
    generalNotes: clampStr(session.generalNotes, 1500),
    status: session.status || 'Belum Diperiksa',
    pcs,
    extraDevices,
    updatedBy: toSafeId(uid),
  };
}

function sanitizeSchoolItem(item: SchoolInventoryItem, uid: string): Record<string, unknown> {
  const safePhoto =
    item.photoDataUrl && item.photoDataUrl.length <= 200000 ? item.photoDataUrl : undefined;
  return stripUndefined({
    id: toSafeId(item.id),
    code: clampNonEmpty(item.code, 'INV-KB-0001', 100),
    name: clampNonEmpty(item.name, 'Barang Inventaris', 200),
    category: clampNonEmpty(item.category, 'Barang lainnya', 200),
    brand: clampStr(item.brand, 200),
    model: clampStr(item.model, 200),
    serialNumber: item.serialNumber ? clampStr(item.serialNumber, 200) : undefined,
    qty: Math.min(Math.max(Math.round(Number(item.qty) || 0), 0), 1000000),
    unit: clampNonEmpty(item.unit, 'Unit', 60),
    purchaseDate: clampStr(item.purchaseDate, 40),
    fundingSource: clampStr(item.fundingSource, 200),
    purchasePrice:
      typeof item.purchasePrice === 'number' && Number.isFinite(item.purchasePrice) && item.purchasePrice >= 0
        ? item.purchasePrice
        : undefined,
    location: clampNonEmpty(item.location, 'Gudang', 200),
    condition: item.condition || 'Baik',
    photoDataUrl: safePhoto,
    notes: clampStr(item.notes, 1500),
    createdBy: clampNonEmpty(item.createdBy, 'Petugas Labkom', 200),
    updatedBy: toSafeId(uid),
  });
}

function sanitizeInventoryLog(log: InventoryLog, uid: string): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(log.id),
    category: log.category === 'Perangkat Tambahan' ? 'Perangkat Tambahan' : 'Unit PC Baru',
    deviceType: clampNonEmpty(log.deviceType, 'PC', 100),
    labId: log.labId,
    labShortName: clampNonEmpty(log.labShortName, 'Lab Komputer 1', 200),
    qty: Math.max(Math.round(Number(log.qty) || 0), 0),
    startIndex: typeof log.startIndex === 'number' ? Math.round(log.startIndex) : undefined,
    endIndex: typeof log.endIndex === 'number' ? Math.round(log.endIndex) : undefined,
    detailRange: clampStr(log.detailRange, 400),
    date: clampStr(log.date, 40),
    specs: clampStr(log.specs, 1500),
    officer: clampNonEmpty(log.officer, 'Petugas Labkom', 200),
    updatedBy: toSafeId(uid),
  });
}

function sanitizeInventoryHistory(log: InventoryChangeLog, uid: string): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(log.id),
    itemId: toSafeId(log.itemId),
    itemCode: clampNonEmpty(log.itemCode, '-', 100),
    itemName: clampNonEmpty(log.itemName, 'Barang', 200),
    action: log.action,
    previousCondition: log.previousCondition || undefined,
    newCondition: log.newCondition || undefined,
    location: clampStr(log.location, 200),
    officer: clampNonEmpty(log.officer, 'Petugas Labkom', 200),
    notes: clampStr(log.notes, 1500),
    changedAt: clampNonEmpty(log.changedAt, new Date().toISOString(), 60),
    updatedBy: toSafeId(uid),
  });
}

function sanitizeQuantityChangeLog(
  log: InventoryQuantityChangeLog,
  uid: string
): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(log.id),
    targetScope: log.targetScope === 'Inventaris Sekolah' ? 'Inventaris Sekolah' : 'Lab Komputer',
    itemId: toSafeId(log.itemId),
    itemCode: clampNonEmpty(log.itemCode, '-', 100),
    itemName: clampNonEmpty(log.itemName, 'Perangkat', 200),
    transactionType: log.transactionType,
    location: clampNonEmpty(log.location, '-', 200),
    targetLocation: log.targetLocation ? clampStr(log.targetLocation, 200) : undefined,
    previousQty: Math.round(Number(log.previousQty) || 0),
    deltaQty: Math.round(Number(log.deltaQty) || 0),
    finalQty: Math.round(Number(log.finalQty) || 0),
    changeDate: clampStr(log.changeDate, 40),
    reason: clampStr(log.reason, 1500),
    officer: clampNonEmpty(log.officer, 'Petugas Labkom', 200),
    updatedBy: toSafeId(uid),
  });
}

function sanitizeItemLoan(loan: ItemLoan, uid: string): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(loan.id),
    transactionNo: clampNonEmpty(loan.transactionNo, 'PJM-001', 100),
    borrowerName: clampNonEmpty(loan.borrowerName, 'Peminjam', 200),
    borrowerIdNo: loan.borrowerIdNo ? clampStr(loan.borrowerIdNo, 100) : undefined,
    borrowerRole: clampNonEmpty(loan.borrowerRole, 'Guru', 200),
    itemId: toSafeId(loan.itemId),
    itemCode: clampNonEmpty(loan.itemCode, '-', 100),
    itemName: clampNonEmpty(loan.itemName, 'Barang', 200),
    qty: Math.max(Math.round(Number(loan.qty) || 1), 1),
    borrowDate: clampStr(loan.borrowDate, 40),
    plannedReturnDate: clampStr(loan.plannedReturnDate, 40),
    actualReturnDate: loan.actualReturnDate ? clampStr(loan.actualReturnDate, 40) : undefined,
    purpose: clampStr(loan.purpose, 1500),
    conditionBefore: loan.conditionBefore || 'Baik',
    conditionAfter: loan.conditionAfter || undefined,
    damageNote: loan.damageNote ? clampStr(loan.damageNote, 1500) : undefined,
    servedBy: clampNonEmpty(loan.servedBy, 'Petugas Labkom', 200),
    receivedBy: loan.receivedBy ? clampStr(loan.receivedBy, 200) : undefined,
    notes: clampStr(loan.notes, 1500),
    returnNotes: loan.returnNotes ? clampStr(loan.returnNotes, 1500) : undefined,
    status: loan.status || 'Dipinjam',
    updatedBy: toSafeId(uid),
  });
}

function sanitizeLabLoan(booking: LabLoan, uid: string): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(booking.id),
    bookingNo: clampNonEmpty(booking.bookingNo, 'PJM-LAB-001', 100),
    borrowerName: clampNonEmpty(booking.borrowerName, 'Peminjam', 200),
    borrowerIdNo: booking.borrowerIdNo ? clampStr(booking.borrowerIdNo, 100) : undefined,
    borrowerRole: clampNonEmpty(booking.borrowerRole, 'Guru', 200),
    labId: booking.labId,
    labName: clampNonEmpty(booking.labName, 'Lab Komputer 1', 200),
    useDate: clampStr(booking.useDate, 40),
    startTime: clampStr(booking.startTime, 20),
    endTime: clampStr(booking.endTime, 20),
    participantCount: Math.max(Math.round(Number(booking.participantCount) || 0), 0),
    subjectOrActivity: clampNonEmpty(booking.subjectOrActivity, 'Praktikum', 200),
    purpose: clampStr(booking.purpose, 1500),
    approvedBy: clampNonEmpty(booking.approvedBy, 'Petugas Labkom', 200),
    notes: clampStr(booking.notes, 1500),
    status: booking.status || 'Sudah Dipesan',
    updatedBy: toSafeId(uid),
  });
}

// -----------------------------------------------------------------------------
// Batch Commit Helper
// -----------------------------------------------------------------------------
type BatchOp =
  | { type: 'set'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'update'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'delete'; ref: DocumentReference };

async function commitBatchOps(ops: BatchOp[]): Promise<void> {
  if (ops.length === 0) return;
  const CHUNK_SIZE = 420;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      if (op.type === 'set') batch.set(op.ref, op.data);
      else if (op.type === 'update') batch.update(op.ref, op.data);
      else batch.delete(op.ref);
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, chunk[0]?.ref.path || 'batch');
    }
  }
}

// -----------------------------------------------------------------------------
// Diff-based Real-time Sync Writer (Prevents Quota Waste & Unnecessary Writes)
// -----------------------------------------------------------------------------
export async function syncAppDataDiffToFirestore(
  prev: AppData,
  next: AppData,
  uid: string,
  tracker: RemoteSyncTracker
): Promise<void> {
  const ops: BatchOp[] = [];
  const safeUid = toSafeId(uid);

  // 1. Singleton app_config/main
  const nextConfigPayload = sanitizeAppConfig(next, safeUid);
  const nextConfigHash = JSON.stringify({
    schoolSettings: nextConfigPayload.schoolSettings,
    labCounts: nextConfigPayload.labCounts,
    labStatuses: nextConfigPayload.labStatuses,
    labNames: nextConfigPayload.labNames,
    categories: nextConfigPayload.categories,
    locations: nextConfigPayload.locations,
    labDeviceTypes: nextConfigPayload.labDeviceTypes,
  });

  if (!tracker.configExists) {
    ops.push({
      type: 'set',
      ref: doc(db, 'app_config', 'main'),
      data: {
        ...nextConfigPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  } else if (nextConfigHash !== tracker.configHash) {
    ops.push({
      type: 'update',
      ref: doc(db, 'app_config', 'main'),
      data: {
        ...nextConfigPayload,
        updatedAt: serverTimestamp(),
      },
    });
  }

  // Helper to diff array collections
  const diffArrayCollection = <T>(
    collectionName: string,
    prevArr: T[],
    nextArr: T[],
    getId: (x: T) => string,
    sanitizer: (x: T, uid: string) => Record<string, unknown>,
    knownMap: Map<string, string>,
    allowedPartialUpdate?: (
      prevSanitized: Record<string, unknown>,
      nextSanitized: Record<string, unknown>
    ) => Record<string, unknown>
  ) => {
    const prevMap = new Map<string, T>();
    prevArr.forEach((item) => prevMap.set(toSafeId(getId(item)), item));
    const nextMap = new Map<string, T>();
    nextArr.forEach((item) => nextMap.set(toSafeId(getId(item)), item));

    // Deleted
    prevMap.forEach((_, docId) => {
      if (!nextMap.has(docId) && knownMap.has(docId)) {
        ops.push({ type: 'delete', ref: doc(db, collectionName, docId) });
      }
    });

    // Created or Updated
    nextMap.forEach((item, docId) => {
      const sanitized = sanitizer(item, safeUid);
      const nextHash = JSON.stringify(sanitized);
      const prevKnownHash = knownMap.get(docId);

      if (prevKnownHash === undefined) {
        ops.push({
          type: 'set',
          ref: doc(db, collectionName, docId),
          data: {
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      } else if (nextHash !== prevKnownHash) {
        const prevItem = prevMap.get(docId);
        const prevSanitized = prevItem ? sanitizer(prevItem, safeUid) : {};
        const updatePayload = allowedPartialUpdate
          ? allowedPartialUpdate(prevSanitized, sanitized)
          : sanitized;

        ops.push({
          type: 'update',
          ref: doc(db, collectionName, docId),
          data: {
            ...updatePayload,
            updatedBy: safeUid,
            updatedAt: serverTimestamp(),
          },
        });
      }
    });
  };

  // 2. Lab Units
  diffArrayCollection(
    'lab_units',
    prev.labUnits,
    next.labUnits,
    (u) => u.id,
    sanitizeLabUnit,
    tracker.labUnits
  );

  // 3. Inspection Sessions (Record<string, InspectionSession>)
  diffArrayCollection(
    'inspection_sessions',
    Object.values(prev.sessions),
    Object.values(next.sessions),
    (s) => s.sessionKey,
    sanitizeSession,
    tracker.sessions
  );

  // 4. School Inventory (preserve createdBy on update!)
  diffArrayCollection(
    'school_inventory',
    prev.schoolInventory,
    next.schoolInventory,
    (i) => i.id,
    sanitizeSchoolItem,
    tracker.schoolInventory,
    (prevS, nextS) => {
      const diff: Record<string, unknown> = {};
      Object.keys(nextS).forEach((k) => {
        if (k === 'id' || k === 'code' || k === 'createdBy') return;
        if (JSON.stringify(prevS[k]) !== JSON.stringify(nextS[k])) {
          diff[k] = nextS[k];
        }
      });
      return Object.keys(diff).length > 0 ? diff : { notes: nextS.notes };
    }
  );

  // 5. Inventory Logs
  diffArrayCollection(
    'inventory_logs',
    prev.inventoryLogs,
    next.inventoryLogs,
    (l) => l.id,
    sanitizeInventoryLog,
    tracker.inventoryLogs
  );

  // 6. Inventory History
  diffArrayCollection(
    'inventory_history',
    prev.inventoryHistory,
    next.inventoryHistory,
    (h) => h.id,
    sanitizeInventoryHistory,
    tracker.inventoryHistory
  );

  // 7. Quantity Change Logs
  diffArrayCollection(
    'quantity_change_logs',
    prev.quantityChangeLogs,
    next.quantityChangeLogs,
    (q) => q.id,
    sanitizeQuantityChangeLog,
    tracker.quantityChangeLogs
  );

  // 8. Item Loans (strict affectedKeys delta for Operator role)
  diffArrayCollection(
    'item_loans',
    prev.itemLoans,
    next.itemLoans,
    (l) => l.id,
    sanitizeItemLoan,
    tracker.itemLoans,
    (prevS, nextS) => {
      const diff: Record<string, unknown> = {};
      Object.keys(nextS).forEach((k) => {
        if (k === 'id' || k === 'transactionNo' || k === 'itemId') return;
        if (JSON.stringify(prevS[k]) !== JSON.stringify(nextS[k])) {
          diff[k] = nextS[k];
        }
      });
      return Object.keys(diff).length > 0 ? diff : { status: nextS.status };
    }
  );

  // 9. Lab Loans (strict affectedKeys delta for Operator role)
  diffArrayCollection(
    'lab_loans',
    prev.labLoans,
    next.labLoans,
    (b) => b.id,
    sanitizeLabLoan,
    tracker.labLoans,
    (prevS, nextS) => {
      const diff: Record<string, unknown> = {};
      Object.keys(nextS).forEach((k) => {
        if (k === 'id' || k === 'bookingNo') return;
        if (JSON.stringify(prevS[k]) !== JSON.stringify(nextS[k])) {
          diff[k] = nextS[k];
        }
      });
      return Object.keys(diff).length > 0 ? diff : { status: nextS.status };
    }
  );

  await commitBatchOps(ops);
}

export async function uploadFullDatabaseToFirestore(
  data: AppData,
  uid: string,
  tracker: RemoteSyncTracker
): Promise<void> {
  const emptyPrev: AppData = {
    sessions: {},
    labCounts: { ...DEFAULT_LAB_COUNTS },
    labStatuses: { ...DEFAULT_LAB_STATUSES },
    labNames: { ...DEFAULT_LAB_NAMES },
    labUnits: [],
    inventoryLogs: [],
    schoolInventory: [],
    inventoryHistory: [],
    quantityChangeLogs: [],
    categories: [],
    locations: [],
    labDeviceTypes: [],
    itemLoans: [],
    labLoans: [],
    schoolSettings: { ...DEFAULT_SCHOOL_SETTINGS },
    userAccounts: [...DEFAULT_USER_ACCOUNTS],
  };
  await syncAppDataDiffToFirestore(emptyPrev, data, uid, tracker);
}

// -----------------------------------------------------------------------------
// Real-time Firestore Listener Manager
// -----------------------------------------------------------------------------
export interface CloudListenerCallbacks {
  onConfigSnapshot: (
    configExists: boolean,
    partial?: Partial<AppData>
  ) => void;
  onLabUnitsSnapshot: (units: LabDeviceUnit[]) => void;
  onSessionsSnapshot: (sessions: Record<string, InspectionSession>) => void;
  onSchoolInventorySnapshot: (items: SchoolInventoryItem[]) => void;
  onInventoryLogsSnapshot: (logs: InventoryLog[]) => void;
  onInventoryHistorySnapshot: (history: InventoryChangeLog[]) => void;
  onQuantityChangeLogsSnapshot: (logs: InventoryQuantityChangeLog[]) => void;
  onItemLoansSnapshot: (loans: ItemLoan[]) => void;
  onLabLoansSnapshot: (loans: LabLoan[]) => void;
  onSyncReady: () => void;
}

export function subscribeToCloudDatabase(
  uid: string,
  tracker: RemoteSyncTracker,
  callbacks: CloudListenerCallbacks
): () => void {
  const safeUid = toSafeId(uid);
  const loadedFlags = {
    config: false,
    units: false,
    sessions: false,
    school: false,
    invLogs: false,
    invHist: false,
    qtyLogs: false,
    itemLoans: false,
    labLoans: false,
  };
  let notifiedReady = false;
  const markLoaded = (key: keyof typeof loadedFlags) => {
    loadedFlags[key] = true;
    if (!notifiedReady && Object.values(loadedFlags).every(Boolean)) {
      notifiedReady = true;
      callbacks.onSyncReady();
    }
  };

  const unsubs: (() => void)[] = [];

  // 1. app_config/main
  unsubs.push(
    onSnapshot(
      doc(db, 'app_config', 'main'),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data();
          tracker.configExists = true;
          tracker.configHash = JSON.stringify({
            schoolSettings: raw.schoolSettings,
            labCounts: raw.labCounts,
            labStatuses: raw.labStatuses,
            labNames: raw.labNames,
            categories: raw.categories,
            locations: raw.locations,
            labDeviceTypes: raw.labDeviceTypes,
          });
          callbacks.onConfigSnapshot(true, {
            schoolSettings: raw.schoolSettings as SchoolSettings,
            labCounts: raw.labCounts as Record<LabId, number>,
            labStatuses: raw.labStatuses as Record<LabId, LabAvailabilityStatus>,
            labNames: raw.labNames as Record<LabId, string>,
            categories: Array.isArray(raw.categories) ? raw.categories : [...DEFAULT_CATEGORIES],
            locations: Array.isArray(raw.locations) ? raw.locations : [...DEFAULT_LOCATIONS],
            labDeviceTypes: Array.isArray(raw.labDeviceTypes)
              ? raw.labDeviceTypes
              : [...DEFAULT_LAB_DEVICE_TYPES],
          });
        } else {
          tracker.configExists = false;
          tracker.configHash = '';
          callbacks.onConfigSnapshot(false);
        }
        markLoaded('config');
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'app_config/main')
    )
  );

  // 2. lab_units
  unsubs.push(
    onSnapshot(
      query(collection(db, 'lab_units'), limit(500)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: LabDeviceUnit[] = snap.docs.map((d) => {
          const raw = d.data();
          const unit: LabDeviceUnit = {
            id: d.id,
            code: String(raw.code || ''),
            unitNumber: Number(raw.unitNumber || 0),
            name: String(raw.name || ''),
            deviceType: String(raw.deviceType || 'PC'),
            labId: raw.labId as LabId,
            brand: String(raw.brand || ''),
            model: String(raw.model || ''),
            specs: String(raw.specs || ''),
            ...(raw.serialNumber ? { serialNumber: String(raw.serialNumber) } : {}),
            condition: raw.condition,
            unitStatus: raw.unitStatus || 'Aktif',
            notes: String(raw.notes || ''),
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeLabUnit(unit, safeUid)));
          return unit;
        });
        tracker.labUnits = nextMap;
        callbacks.onLabUnitsSnapshot(list);
        markLoaded('units');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'lab_units')
    )
  );

  // 3. inspection_sessions
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inspection_sessions'), orderBy('updatedAt', 'desc'), limit(200)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const sessionsRecord: Record<string, InspectionSession> = {};
        snap.docs.forEach((d) => {
          const raw = d.data();
          const sess: InspectionSession = {
            sessionKey: d.id,
            date: String(raw.date || ''),
            dayName: String(raw.dayName || ''),
            semester: raw.semester === 'Genap' ? 'Genap' : 'Ganjil',
            labId: raw.labId as LabId,
            labName: String(raw.labName || ''),
            labShortName: String(raw.labShortName || ''),
            pcCount: Number(raw.pcCount || 0),
            officer: String(raw.officer || ''),
            generalNotes: String(raw.generalNotes || ''),
            status: raw.status,
            updatedAt: toIsoString(raw.updatedAt),
            pcs: Array.isArray(raw.pcs) ? raw.pcs : [],
            extraDevices: Array.isArray(raw.extraDevices) ? raw.extraDevices : [],
          };
          nextMap.set(d.id, JSON.stringify(sanitizeSession(sess, safeUid)));
          sessionsRecord[sess.sessionKey] = sess;
        });
        tracker.sessions = nextMap;
        callbacks.onSessionsSnapshot(sessionsRecord);
        markLoaded('sessions');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inspection_sessions')
    )
  );

  // 4. school_inventory
  unsubs.push(
    onSnapshot(
      query(collection(db, 'school_inventory'), limit(500)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: SchoolInventoryItem[] = snap.docs.map((d) => {
          const raw = d.data();
          const item: SchoolInventoryItem = {
            id: d.id,
            code: String(raw.code || ''),
            name: String(raw.name || ''),
            category: String(raw.category || ''),
            brand: String(raw.brand || ''),
            model: String(raw.model || ''),
            ...(raw.serialNumber ? { serialNumber: String(raw.serialNumber) } : {}),
            qty: Number(raw.qty || 0),
            unit: String(raw.unit || 'Unit'),
            purchaseDate: String(raw.purchaseDate || ''),
            fundingSource: String(raw.fundingSource || ''),
            ...(typeof raw.purchasePrice === 'number' ? { purchasePrice: raw.purchasePrice } : {}),
            location: String(raw.location || ''),
            condition: raw.condition,
            ...(raw.photoDataUrl ? { photoDataUrl: String(raw.photoDataUrl) } : {}),
            notes: String(raw.notes || ''),
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
            createdBy: String(raw.createdBy || ''),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeSchoolItem(item, safeUid)));
          return item;
        });
        tracker.schoolInventory = nextMap;
        callbacks.onSchoolInventorySnapshot(list);
        markLoaded('school');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'school_inventory')
    )
  );

  // 5. inventory_logs
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inventory_logs'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: InventoryLog[] = snap.docs.map((d) => {
          const raw = d.data();
          const log: InventoryLog = {
            id: d.id,
            category: raw.category,
            deviceType: String(raw.deviceType || ''),
            labId: raw.labId as LabId,
            labShortName: String(raw.labShortName || ''),
            qty: Number(raw.qty || 0),
            ...(typeof raw.startIndex === 'number' ? { startIndex: raw.startIndex } : {}),
            ...(typeof raw.endIndex === 'number' ? { endIndex: raw.endIndex } : {}),
            detailRange: String(raw.detailRange || ''),
            date: String(raw.date || ''),
            specs: String(raw.specs || ''),
            officer: String(raw.officer || ''),
            createdAt: toIsoString(raw.createdAt),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeInventoryLog(log, safeUid)));
          return log;
        });
        tracker.inventoryLogs = nextMap;
        callbacks.onInventoryLogsSnapshot(list);
        markLoaded('invLogs');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inventory_logs')
    )
  );

  // 6. inventory_history
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inventory_history'), orderBy('createdAt', 'desc'), limit(400)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: InventoryChangeLog[] = snap.docs.map((d) => {
          const raw = d.data();
          const log: InventoryChangeLog = {
            id: d.id,
            itemId: String(raw.itemId || ''),
            itemCode: String(raw.itemCode || ''),
            itemName: String(raw.itemName || ''),
            action: raw.action,
            ...(raw.previousCondition ? { previousCondition: raw.previousCondition } : {}),
            ...(raw.newCondition ? { newCondition: raw.newCondition } : {}),
            location: String(raw.location || ''),
            officer: String(raw.officer || ''),
            notes: String(raw.notes || ''),
            changedAt: String(raw.changedAt || toIsoString(raw.createdAt)),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeInventoryHistory(log, safeUid)));
          return log;
        });
        tracker.inventoryHistory = nextMap;
        callbacks.onInventoryHistorySnapshot(list);
        markLoaded('invHist');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inventory_history')
    )
  );

  // 7. quantity_change_logs
  unsubs.push(
    onSnapshot(
      query(collection(db, 'quantity_change_logs'), orderBy('createdAt', 'desc'), limit(400)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: InventoryQuantityChangeLog[] = snap.docs.map((d) => {
          const raw = d.data();
          const log: InventoryQuantityChangeLog = {
            id: d.id,
            targetScope: raw.targetScope,
            itemId: String(raw.itemId || ''),
            itemCode: String(raw.itemCode || ''),
            itemName: String(raw.itemName || ''),
            transactionType: raw.transactionType,
            location: String(raw.location || ''),
            ...(raw.targetLocation ? { targetLocation: String(raw.targetLocation) } : {}),
            previousQty: Number(raw.previousQty || 0),
            deltaQty: Number(raw.deltaQty || 0),
            finalQty: Number(raw.finalQty || 0),
            changeDate: String(raw.changeDate || ''),
            reason: String(raw.reason || ''),
            officer: String(raw.officer || ''),
            createdAt: toIsoString(raw.createdAt),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeQuantityChangeLog(log, safeUid)));
          return log;
        });
        tracker.quantityChangeLogs = nextMap;
        callbacks.onQuantityChangeLogsSnapshot(list);
        markLoaded('qtyLogs');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'quantity_change_logs')
    )
  );

  // 8. item_loans
  unsubs.push(
    onSnapshot(
      query(collection(db, 'item_loans'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: ItemLoan[] = snap.docs.map((d) => {
          const raw = d.data();
          const loan: ItemLoan = {
            id: d.id,
            transactionNo: String(raw.transactionNo || ''),
            borrowerName: String(raw.borrowerName || ''),
            ...(raw.borrowerIdNo ? { borrowerIdNo: String(raw.borrowerIdNo) } : {}),
            borrowerRole: String(raw.borrowerRole || ''),
            itemId: String(raw.itemId || ''),
            itemCode: String(raw.itemCode || ''),
            itemName: String(raw.itemName || ''),
            qty: Number(raw.qty || 1),
            borrowDate: String(raw.borrowDate || ''),
            plannedReturnDate: String(raw.plannedReturnDate || ''),
            ...(raw.actualReturnDate ? { actualReturnDate: String(raw.actualReturnDate) } : {}),
            purpose: String(raw.purpose || ''),
            conditionBefore: raw.conditionBefore,
            ...(raw.conditionAfter ? { conditionAfter: raw.conditionAfter } : {}),
            ...(raw.damageNote ? { damageNote: String(raw.damageNote) } : {}),
            servedBy: String(raw.servedBy || ''),
            ...(raw.receivedBy ? { receivedBy: String(raw.receivedBy) } : {}),
            notes: String(raw.notes || ''),
            ...(raw.returnNotes ? { returnNotes: String(raw.returnNotes) } : {}),
            status: raw.status,
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeItemLoan(loan, safeUid)));
          return loan;
        });
        tracker.itemLoans = nextMap;
        callbacks.onItemLoansSnapshot(list);
        markLoaded('itemLoans');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'item_loans')
    )
  );

  // 9. lab_loans
  unsubs.push(
    onSnapshot(
      query(collection(db, 'lab_loans'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        const nextMap = new Map<string, string>();
        const list: LabLoan[] = snap.docs.map((d) => {
          const raw = d.data();
          const booking: LabLoan = {
            id: d.id,
            bookingNo: String(raw.bookingNo || ''),
            borrowerName: String(raw.borrowerName || ''),
            ...(raw.borrowerIdNo ? { borrowerIdNo: String(raw.borrowerIdNo) } : {}),
            borrowerRole: String(raw.borrowerRole || ''),
            labId: raw.labId as LabId,
            labName: String(raw.labName || ''),
            useDate: String(raw.useDate || ''),
            startTime: String(raw.startTime || ''),
            endTime: String(raw.endTime || ''),
            participantCount: Number(raw.participantCount || 0),
            subjectOrActivity: String(raw.subjectOrActivity || ''),
            purpose: String(raw.purpose || ''),
            approvedBy: String(raw.approvedBy || ''),
            notes: String(raw.notes || ''),
            status: raw.status,
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeLabLoan(booking, safeUid)));
          return booking;
        });
        tracker.labLoans = nextMap;
        callbacks.onLabLoansSnapshot(list);
        markLoaded('labLoans');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'lab_loans')
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}
