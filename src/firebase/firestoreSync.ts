import {
  collection,
  deleteField,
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
import { computeLabCountsFromUnits } from '../utils/labDataUtils';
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
import { buildFirestoreErrorInfo, handleFirestoreError, OperationType } from './errors';

export interface RemoteSyncTracker {
  configExists: boolean;
  configHash: string;
  configPayload: Record<string, unknown> | null;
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
    configPayload: null,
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
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function deepStripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined)
      .map((v) => deepStripUndefined(v)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = deepStripUndefined(v);
      }
    });
    return out as T;
  }
  return value;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return deepStripUndefined(obj);
}

// -----------------------------------------------------------------------------
// Schema-synchronized Payload Sanitizers (matches firebase-blueprint.json)
// -----------------------------------------------------------------------------
function sanitizeAppConfig(data: AppData, uid: string): Record<string, unknown> {
  const settings: SchoolSettings = {
    schoolName: clampNonEmpty(
      data.schoolSettings.schoolName,
      DEFAULT_SCHOOL_SETTINGS.schoolName,
      200
    ),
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

function getConfigComparisonShape(payload: Record<string, unknown>): Record<string, unknown> {
  return {
    schoolSettings: payload.schoolSettings,
    labCounts: payload.labCounts,
    labStatuses: payload.labStatuses,
    labNames: payload.labNames,
    categories: payload.categories,
    locations: payload.locations,
    labDeviceTypes: payload.labDeviceTypes,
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
    purchaseDate: unit.purchaseDate ? clampStr(unit.purchaseDate, 40) : undefined,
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
      components: deepStripUndefined(pc.components || {}),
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
      typeof item.purchasePrice === 'number' &&
      Number.isFinite(item.purchasePrice) &&
      item.purchasePrice >= 0
        ? item.purchasePrice
        : undefined,
    location: clampNonEmpty(item.location, 'Gudang', 200),
    condition: item.condition || 'Baik',
    photoDataUrl: safePhoto,
    notes: clampStr(item.notes, 1500),
    archived: typeof item.archived === 'boolean' ? item.archived : undefined,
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
// Diff-based Real-time Sync Writer (Awaits Commit & Updates Tracker Atomically)
// -----------------------------------------------------------------------------
export async function syncAppDataDiffToFirestore(
  prev: AppData,
  next: AppData,
  uid: string,
  tracker: RemoteSyncTracker
): Promise<void> {
  const ops: BatchOp[] = [];
  const safeUid = toSafeId(uid);
  const postCommitMutations: (() => void)[] = [];

  // 1. Singleton app_config/main
  const nextConfigPayload = sanitizeAppConfig(next, safeUid);
  const nextConfigShape = getConfigComparisonShape(nextConfigPayload);
  const nextConfigHash = JSON.stringify(nextConfigShape);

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
    postCommitMutations.push(() => {
      tracker.configExists = true;
      tracker.configHash = nextConfigHash;
      tracker.configPayload = nextConfigShape;
    });
  } else if (nextConfigHash !== tracker.configHash) {
    const changedConfigFields: Record<string, unknown> = {};
    const prevConfigShape = tracker.configPayload || {};
    (Object.keys(nextConfigShape) as (keyof typeof nextConfigShape)[]).forEach((key) => {
      if (JSON.stringify(prevConfigShape[key]) !== JSON.stringify(nextConfigShape[key])) {
        changedConfigFields[key] = nextConfigShape[key];
      }
    });
    ops.push({
      type: 'update',
      ref: doc(db, 'app_config', 'main'),
      data: {
        ...(Object.keys(changedConfigFields).length > 0
          ? changedConfigFields
          : { initialized: true }),
        updatedBy: safeUid,
        updatedAt: serverTimestamp(),
      },
    });
    postCommitMutations.push(() => {
      tracker.configExists = true;
      tracker.configHash = nextConfigHash;
      tracker.configPayload = nextConfigShape;
    });
  }

  // Helper to diff array collections & track post-commit hashes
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

    // Deleted documents (check both prevMap and knownMap so Reset All Data deletes everything)
    const deletedIds = new Set<string>();
    prevMap.forEach((_, docId) => {
      if (!nextMap.has(docId) && knownMap.has(docId)) {
        deletedIds.add(docId);
      }
    });
    knownMap.forEach((_, docId) => {
      if (!nextMap.has(docId)) {
        deletedIds.add(docId);
      }
    });
    deletedIds.forEach((docId) => {
      ops.push({ type: 'delete', ref: doc(db, collectionName, docId) });
      postCommitMutations.push(() => {
        knownMap.delete(docId);
      });
    });

    // Created or Updated documents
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
        postCommitMutations.push(() => {
          knownMap.set(docId, nextHash);
        });
      } else if (nextHash !== prevKnownHash) {
        const prevItem = prevMap.get(docId);
        let prevSanitized: Record<string, unknown> = {};
        if (prevItem) {
          prevSanitized = sanitizer(prevItem, safeUid);
        } else {
          try {
            prevSanitized = JSON.parse(prevKnownHash) as Record<string, unknown>;
          } catch {
            prevSanitized = {};
          }
        }

        const updatePayload = allowedPartialUpdate
          ? allowedPartialUpdate(prevSanitized, sanitized)
          : (() => {
              const out: Record<string, unknown> = { ...sanitized };
              Object.keys(prevSanitized).forEach((k) => {
                if (!(k in sanitized)) {
                  out[k] = deleteField();
                }
              });
              return out;
            })();

        ops.push({
          type: 'update',
          ref: doc(db, collectionName, docId),
          data: {
            ...updatePayload,
            updatedBy: safeUid,
            updatedAt: serverTimestamp(),
          },
        });
        postCommitMutations.push(() => {
          knownMap.set(docId, nextHash);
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

  // 4. School Inventory (preserve createdBy on update and support clearing optional fields)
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
      Object.keys(prevS).forEach((k) => {
        if (k === 'id' || k === 'code' || k === 'createdBy' || k === 'updatedBy') return;
        if (!(k in nextS)) {
          diff[k] = deleteField();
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
  postCommitMutations.forEach((fn) => fn());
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

export interface UnmigratedLocalSummary {
  sessions: number;
  schoolInventory: number;
  labUnits: number;
  inventoryLogs: number;
  inventoryHistory: number;
  quantityChangeLogs: number;
  itemLoans: number;
  labLoans: number;
  total: number;
}

export function computeUnmigratedLocalSummary(
  localData: AppData,
  cloudData: AppData
): UnmigratedLocalSummary {
  const cloudSessionKeys = new Set(Object.keys(cloudData.sessions || {}));
  const cloudSchoolIds = new Set(cloudData.schoolInventory.map((i) => i.id));
  const cloudSchoolCodes = new Set(cloudData.schoolInventory.map((i) => i.code.toLowerCase()));
  const cloudUnitIds = new Set(cloudData.labUnits.map((u) => u.id));
  const cloudUnitCodes = new Set(cloudData.labUnits.map((u) => u.code.toLowerCase()));
  const cloudInvLogIds = new Set(cloudData.inventoryLogs.map((l) => l.id));
  const cloudInvHistIds = new Set(cloudData.inventoryHistory.map((h) => h.id));
  const cloudQtyLogIds = new Set(cloudData.quantityChangeLogs.map((q) => q.id));
  const cloudItemLoanIds = new Set(cloudData.itemLoans.map((l) => l.id));
  const cloudItemLoanNos = new Set(cloudData.itemLoans.map((l) => l.transactionNo.toLowerCase()));
  const cloudLabLoanIds = new Set(cloudData.labLoans.map((l) => l.id));
  const cloudLabLoanNos = new Set(cloudData.labLoans.map((l) => l.bookingNo.toLowerCase()));

  const sessions = Object.keys(localData.sessions || {}).filter(
    (k) => !cloudSessionKeys.has(k)
  ).length;
  const schoolInventory = (localData.schoolInventory || []).filter(
    (i) => !cloudSchoolIds.has(i.id) && !cloudSchoolCodes.has(i.code.toLowerCase())
  ).length;
  const labUnits = (localData.labUnits || []).filter(
    (u) => !cloudUnitIds.has(u.id) && !cloudUnitCodes.has(u.code.toLowerCase())
  ).length;
  const inventoryLogs = (localData.inventoryLogs || []).filter(
    (l) => !cloudInvLogIds.has(l.id)
  ).length;
  const inventoryHistory = (localData.inventoryHistory || []).filter(
    (h) => !cloudInvHistIds.has(h.id)
  ).length;
  const quantityChangeLogs = (localData.quantityChangeLogs || []).filter(
    (q) => !cloudQtyLogIds.has(q.id)
  ).length;
  const itemLoans = (localData.itemLoans || []).filter(
    (l) => !cloudItemLoanIds.has(l.id) && !cloudItemLoanNos.has(l.transactionNo.toLowerCase())
  ).length;
  const labLoans = (localData.labLoans || []).filter(
    (l) => !cloudLabLoanIds.has(l.id) && !cloudLabLoanNos.has(l.bookingNo.toLowerCase())
  ).length;

  return {
    sessions,
    schoolInventory,
    labUnits,
    inventoryLogs,
    inventoryHistory,
    quantityChangeLogs,
    itemLoans,
    labLoans,
    total:
      sessions +
      schoolInventory +
      labUnits +
      inventoryLogs +
      inventoryHistory +
      quantityChangeLogs +
      itemLoans +
      labLoans,
  };
}

export async function mergeLocalDataIntoFirestore(
  localData: AppData,
  cloudData: AppData,
  uid: string,
  tracker: RemoteSyncTracker
): Promise<{ mergedData: AppData; migratedCount: number }> {
  const cloudSchoolIds = new Set(cloudData.schoolInventory.map((i) => i.id));
  const cloudSchoolCodes = new Set(cloudData.schoolInventory.map((i) => i.code.toLowerCase()));
  const cloudUnitIds = new Set(cloudData.labUnits.map((u) => u.id));
  const cloudUnitCodes = new Set(cloudData.labUnits.map((u) => u.code.toLowerCase()));
  const cloudInvLogIds = new Set(cloudData.inventoryLogs.map((l) => l.id));
  const cloudInvHistIds = new Set(cloudData.inventoryHistory.map((h) => h.id));
  const cloudQtyLogIds = new Set(cloudData.quantityChangeLogs.map((q) => q.id));
  const cloudItemLoanIds = new Set(cloudData.itemLoans.map((l) => l.id));
  const cloudItemLoanNos = new Set(cloudData.itemLoans.map((l) => l.transactionNo.toLowerCase()));
  const cloudLabLoanIds = new Set(cloudData.labLoans.map((l) => l.id));
  const cloudLabLoanNos = new Set(cloudData.labLoans.map((l) => l.bookingNo.toLowerCase()));

  let migratedCount = 0;

  const mergedSessions: Record<string, InspectionSession> = { ...cloudData.sessions };
  Object.entries(localData.sessions || {}).forEach(([k, v]) => {
    if (!mergedSessions[k]) {
      mergedSessions[k] = v;
      migratedCount++;
    }
  });

  const addedSchool = (localData.schoolInventory || []).filter(
    (i) => !cloudSchoolIds.has(i.id) && !cloudSchoolCodes.has(i.code.toLowerCase())
  );
  migratedCount += addedSchool.length;

  const addedUnits = (localData.labUnits || []).filter(
    (u) => !cloudUnitIds.has(u.id) && !cloudUnitCodes.has(u.code.toLowerCase())
  );
  migratedCount += addedUnits.length;

  const addedInvLogs = (localData.inventoryLogs || []).filter((l) => !cloudInvLogIds.has(l.id));
  migratedCount += addedInvLogs.length;

  const addedInvHist = (localData.inventoryHistory || []).filter(
    (h) => !cloudInvHistIds.has(h.id)
  );
  migratedCount += addedInvHist.length;

  const addedQtyLogs = (localData.quantityChangeLogs || []).filter(
    (q) => !cloudQtyLogIds.has(q.id)
  );
  migratedCount += addedQtyLogs.length;

  const addedItemLoans = (localData.itemLoans || []).filter(
    (l) => !cloudItemLoanIds.has(l.id) && !cloudItemLoanNos.has(l.transactionNo.toLowerCase())
  );
  migratedCount += addedItemLoans.length;

  const addedLabLoans = (localData.labLoans || []).filter(
    (l) => !cloudLabLoanIds.has(l.id) && !cloudLabLoanNos.has(l.bookingNo.toLowerCase())
  );
  migratedCount += addedLabLoans.length;

  const mergedUnits = [...cloudData.labUnits, ...addedUnits];
  const mergedData: AppData = {
    ...cloudData,
    sessions: mergedSessions,
    labUnits: mergedUnits,
    labCounts:
      addedUnits.length > 0
        ? computeLabCountsFromUnits(mergedUnits, cloudData.labCounts)
        : cloudData.labCounts,
    schoolInventory: [...cloudData.schoolInventory, ...addedSchool],
    inventoryLogs: [...cloudData.inventoryLogs, ...addedInvLogs],
    inventoryHistory: [...cloudData.inventoryHistory, ...addedInvHist],
    quantityChangeLogs: [...cloudData.quantityChangeLogs, ...addedQtyLogs],
    itemLoans: [...cloudData.itemLoans, ...addedItemLoans],
    labLoans: [...cloudData.labLoans, ...addedLabLoans],
    categories: Array.from(new Set([...cloudData.categories, ...(localData.categories || [])])),
    locations: Array.from(new Set([...cloudData.locations, ...(localData.locations || [])])),
    labDeviceTypes: Array.from(
      new Set([...cloudData.labDeviceTypes, ...(localData.labDeviceTypes || [])])
    ),
  };

  if (migratedCount > 0) {
    await syncAppDataDiffToFirestore(cloudData, mergedData, uid, tracker);
  }
  return { mergedData, migratedCount };
}

// -----------------------------------------------------------------------------
// Real-time Firestore Listener Manager
// -----------------------------------------------------------------------------
export interface CloudListenerCallbacks {
  onConfigSnapshot: (configExists: boolean, partial?: Partial<AppData>) => void;
  onLabUnitsSnapshot: (units: LabDeviceUnit[]) => void;
  onSessionsSnapshot: (sessions: Record<string, InspectionSession>) => void;
  onSchoolInventorySnapshot: (items: SchoolInventoryItem[]) => void;
  onInventoryLogsSnapshot: (logs: InventoryLog[]) => void;
  onInventoryHistorySnapshot: (history: InventoryChangeLog[]) => void;
  onQuantityChangeLogsSnapshot: (logs: InventoryQuantityChangeLog[]) => void;
  onItemLoansSnapshot: (loans: ItemLoan[]) => void;
  onLabLoansSnapshot: (loans: LabLoan[]) => void;
  onSyncReady: () => void;
  onListenerError?: (error: unknown, path: string) => void;
}

export function subscribeToCloudDatabase(
  uid: string,
  tracker: RemoteSyncTracker,
  callbacks: CloudListenerCallbacks
): () => void {
  const safeUid = toSafeId(uid);
  let disposed = false;
  let configResolved = false;
  let offlineFallbackActive = false;
  let cachedConfigSnapshot: { exists: boolean; data?: Record<string, unknown> } | null = null;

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
  const checkAndNotifyReady = () => {
    if (disposed || notifiedReady) return;
    if (configResolved && Object.values(loadedFlags).every(Boolean)) {
      notifiedReady = true;
      callbacks.onSyncReady();
    }
  };

  // Buffer collection snapshots arriving before app_config/main resolves from server
  const bufferedFlushes: Partial<
    Record<keyof typeof loadedFlags, { isFromServer: boolean; flush: () => void }>
  > = {};

  const applyOrBuffer = (
    key: keyof typeof loadedFlags,
    hasItems: boolean,
    isFromServer: boolean,
    applyFn: () => void
  ) => {
    if (disposed) return;
    if (!configResolved) {
      bufferedFlushes[key] = {
        isFromServer,
        flush: () => {
          if (tracker.configExists || hasItems) {
            applyFn();
          }
          loadedFlags[key] = isFromServer || offlineFallbackActive;
        },
      };
      return;
    }
    if (tracker.configExists || hasItems) {
      applyFn();
    }
    if (isFromServer || offlineFallbackActive) {
      loadedFlags[key] = true;
    }
    checkAndNotifyReady();
  };

  const handleListenerErr = (
    err: unknown,
    operationType: OperationType,
    path: string
  ) => {
    buildFirestoreErrorInfo(err, operationType, path);
    if (!disposed) {
      callbacks.onListenerError?.(err, path);
    }
  };

  const commitConfig = (exists: boolean, raw?: Record<string, unknown>) => {
    if (exists && raw) {
      const shape: Record<string, unknown> = {
        schoolSettings: raw.schoolSettings as SchoolSettings,
        labCounts: raw.labCounts as Record<LabId, number>,
        labStatuses: raw.labStatuses as Record<LabId, LabAvailabilityStatus>,
        labNames: raw.labNames as Record<LabId, string>,
        categories: Array.isArray(raw.categories)
          ? raw.categories
          : [...DEFAULT_CATEGORIES],
        locations: Array.isArray(raw.locations) ? raw.locations : [...DEFAULT_LOCATIONS],
        labDeviceTypes: Array.isArray(raw.labDeviceTypes)
          ? raw.labDeviceTypes
          : [...DEFAULT_LAB_DEVICE_TYPES],
      };
      tracker.configExists = true;
      tracker.configPayload = shape;
      tracker.configHash = JSON.stringify(shape);
      callbacks.onConfigSnapshot(true, shape as Partial<AppData>);
    } else {
      tracker.configExists = false;
      tracker.configPayload = null;
      tracker.configHash = '';
      callbacks.onConfigSnapshot(false);
    }

    configResolved = true;
    loadedFlags.config = true;
    (Object.keys(bufferedFlushes) as (keyof typeof loadedFlags)[]).forEach((k) => {
      const entry = bufferedFlushes[k];
      if (entry) {
        delete bufferedFlushes[k];
        entry.flush();
      }
    });
    checkAndNotifyReady();
  };

  const unsubs: (() => void)[] = [];
  // Offline fallback: if Firebase server does not respond within 2.8s (offline device),
  // proceed with persistent local cache so app stays usable and reconciles once reconnected.
  const offlineFallbackTimer: ReturnType<typeof setTimeout> = setTimeout(() => {
    if (disposed || notifiedReady) return;
    offlineFallbackActive = true;
    if (!configResolved) {
      if (cachedConfigSnapshot) {
        commitConfig(cachedConfigSnapshot.exists, cachedConfigSnapshot.data);
      } else {
        commitConfig(false);
      }
    }
    (Object.keys(loadedFlags) as (keyof typeof loadedFlags)[]).forEach((k) => {
      loadedFlags[k] = true;
    });
    checkAndNotifyReady();
  }, 2800);

  // 1. app_config/main (includeMetadataChanges guarantees server-fresh confirmation on startup)
  unsubs.push(
    onSnapshot(
      doc(db, 'app_config', 'main'),
      { includeMetadataChanges: true },
      (snap) => {
        if (disposed) return;

        if (snap.metadata.fromCache && !offlineFallbackActive) {
          cachedConfigSnapshot = {
            exists: snap.exists(),
            data: snap.exists() ? snap.data() : undefined,
          };
          return;
        }

        commitConfig(snap.exists(), snap.exists() ? snap.data() : undefined);
      },
      (err) => handleListenerErr(err, OperationType.GET, 'app_config/main')
    )
  );

  // 2. lab_units
  unsubs.push(
    onSnapshot(
      query(collection(db, 'lab_units'), limit(2500)),
      { includeMetadataChanges: true },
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
            ...(raw.purchaseDate ? { purchaseDate: String(raw.purchaseDate) } : {}),
            notes: String(raw.notes || ''),
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeLabUnit(unit, safeUid)));
          return unit;
        });
        tracker.labUnits = nextMap;
        applyOrBuffer('units', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onLabUnitsSnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'lab_units')
    )
  );

  // 3. inspection_sessions
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inspection_sessions'), orderBy('updatedAt', 'desc'), limit(200)),
      { includeMetadataChanges: true },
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
        applyOrBuffer('sessions', snap.docs.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onSessionsSnapshot(sessionsRecord);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'inspection_sessions')
    )
  );

  // 4. school_inventory
  unsubs.push(
    onSnapshot(
      query(collection(db, 'school_inventory'), limit(1500)),
      { includeMetadataChanges: true },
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
            ...(typeof raw.archived === 'boolean' ? { archived: raw.archived } : {}),
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
            createdBy: String(raw.createdBy || ''),
          };
          nextMap.set(d.id, JSON.stringify(sanitizeSchoolItem(item, safeUid)));
          return item;
        });
        tracker.schoolInventory = nextMap;
        applyOrBuffer('school', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onSchoolInventorySnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'school_inventory')
    )
  );

  // 5. inventory_logs
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inventory_logs'), orderBy('createdAt', 'desc'), limit(300)),
      { includeMetadataChanges: true },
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
        applyOrBuffer('invLogs', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onInventoryLogsSnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'inventory_logs')
    )
  );

  // 6. inventory_history
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inventory_history'), orderBy('createdAt', 'desc'), limit(400)),
      { includeMetadataChanges: true },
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
        applyOrBuffer('invHist', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onInventoryHistorySnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'inventory_history')
    )
  );

  // 7. quantity_change_logs
  unsubs.push(
    onSnapshot(
      query(collection(db, 'quantity_change_logs'), orderBy('createdAt', 'desc'), limit(400)),
      { includeMetadataChanges: true },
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
        applyOrBuffer('qtyLogs', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onQuantityChangeLogsSnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'quantity_change_logs')
    )
  );

  // 8. item_loans
  unsubs.push(
    onSnapshot(
      query(collection(db, 'item_loans'), orderBy('createdAt', 'desc'), limit(300)),
      { includeMetadataChanges: true },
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
        applyOrBuffer('itemLoans', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onItemLoansSnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'item_loans')
    )
  );

  // 9. lab_loans
  unsubs.push(
    onSnapshot(
      query(collection(db, 'lab_loans'), orderBy('createdAt', 'desc'), limit(300)),
      { includeMetadataChanges: true },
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
        applyOrBuffer('labLoans', list.length > 0, !snap.metadata.fromCache, () => {
          callbacks.onLabLoansSnapshot(list);
        });
      },
      (err) => handleListenerErr(err, OperationType.LIST, 'lab_loans')
    )
  );

  return () => {
    disposed = true;
    clearTimeout(offlineFallbackTimer);
    unsubs.forEach((u) => u());
  };
}
