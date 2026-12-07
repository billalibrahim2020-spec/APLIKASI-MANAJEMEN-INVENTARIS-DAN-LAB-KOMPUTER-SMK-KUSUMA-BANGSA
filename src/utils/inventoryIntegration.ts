import { DEFAULT_LAB_NAMES } from '../constants';
import {
  AppData,
  AssetCondition,
  InspectionSession,
  InventoryChangeLog,
  LabConfig,
  LabDeviceUnit,
  LabId,
  SchoolInventoryItem,
  UnifiedSchoolInventoryItem,
} from '../types';
import { getTodayISO } from './dateUtils';
import { resolvePCCheckCondition } from './labDataUtils';

export function isLabUnitArchived(unit: LabDeviceUnit): boolean {
  return (unit.unitStatus || 'Aktif') !== 'Aktif';
}

export function mapLabIdToLocationName(labId: LabId, labs?: LabConfig[]): string {
  const found = labs?.find((l) => l.id === labId);
  return found?.shortName || found?.name || DEFAULT_LAB_NAMES[labId] || 'Lab Komputer';
}

export function mapLocationNameToLabId(locationName: string, labs?: LabConfig[]): LabId | null {
  const norm = locationName.trim().toLowerCase();
  if (!norm) return null;

  if (labs) {
    const matched = labs.find(
      (l) => l.shortName.trim().toLowerCase() === norm || l.name.trim().toLowerCase() === norm
    );
    if (matched) return matched.id;
  }

  for (const [id, name] of Object.entries(DEFAULT_LAB_NAMES) as [LabId, string][]) {
    if (name.toLowerCase() === norm) return id;
  }

  const numMatch = norm.match(/^lab(?:\s+komputer)?\s*([1-5])$/);
  if (numMatch) {
    return `lab${numMatch[1]}` as LabId;
  }

  return null;
}

export function mapLabDeviceTypeToCategory(
  deviceType: string,
  availableCategories?: string[]
): string {
  const clean = (deviceType || '').trim();
  const lower = clean.toLowerCase();

  const directMap: Record<string, string> = {
    pc: 'Komputer PC',
    cpu: 'Komputer PC',
    monitor: 'Monitor',
    keyboard: 'Keyboard',
    mouse: 'Mouse',
    webcam: 'Webcam',
    ups: 'UPS',
    printer: 'Printer',
    proyektor: 'Proyektor',
    speaker: 'Speaker',
    laptop: 'Laptop',
    scanner: 'Scanner',
    pointer: 'Pointer',
    headset: 'Perangkat elektronik lainnya',
    'kabel power pc': 'Perangkat elektronik lainnya',
    'kabel power monitor': 'Perangkat elektronik lainnya',
    'kabel vga / hdmi': 'Perangkat elektronik lainnya',
    'perangkat lainnya': 'Barang lainnya',
  };

  const candidate = directMap[lower] || clean || 'Barang lainnya';
  if (availableCategories && availableCategories.length > 0) {
    const exactMatch = availableCategories.find(
      (c) => c.trim().toLowerCase() === candidate.toLowerCase()
    );
    if (exactMatch) return exactMatch;
  }
  return candidate;
}

export function mapCategoryToLabDeviceType(category: string, currentDeviceType?: string): string {
  const lower = (category || '').trim().toLowerCase();
  if (lower === 'komputer pc') return currentDeviceType === 'CPU' ? 'CPU' : 'PC';
  if (lower === 'monitor') return 'Monitor';
  if (lower === 'keyboard') return 'Keyboard';
  if (lower === 'mouse') return 'Mouse';
  if (lower === 'webcam') return 'Webcam';
  if (lower === 'ups') return 'UPS';
  if (lower === 'printer') return 'Printer';
  if (lower === 'proyektor') return 'Proyektor';
  if (lower === 'speaker') return 'Speaker';
  if (lower === 'barang lainnya') return 'Perangkat lainnya';
  return currentDeviceType || category || 'Perangkat lainnya';
}

export function labUnitToUnifiedSchoolItem(
  unit: LabDeviceUnit,
  labs?: LabConfig[],
  availableCategories?: string[]
): UnifiedSchoolInventoryItem {
  const archived = isLabUnitArchived(unit);
  const status = unit.unitStatus || 'Aktif';
  const purchaseDate =
    unit.purchaseDate && unit.purchaseDate.trim()
      ? unit.purchaseDate.trim()
      : unit.createdAt
        ? unit.createdAt.slice(0, 10)
        : getTodayISO();

  const noteParts: string[] = [];
  if (unit.specs && unit.specs.trim() && unit.specs.trim() !== '-') {
    noteParts.push(unit.specs.trim());
  }
  if (unit.notes && unit.notes.trim() && unit.notes.trim() !== unit.specs?.trim()) {
    noteParts.push(unit.notes.trim());
  }

  return {
    id: unit.id,
    code: unit.code,
    name: unit.name,
    category: mapLabDeviceTypeToCategory(unit.deviceType, availableCategories),
    brand: unit.brand || 'Standar Sekolah',
    model: unit.model || unit.deviceType || '-',
    serialNumber: unit.serialNumber,
    qty: archived ? 0 : 1,
    unit: 'Unit',
    purchaseDate,
    fundingSource: 'Inventaris Lab Komputer',
    location: mapLabIdToLocationName(unit.labId, labs),
    condition: unit.condition || 'Baik',
    notes: noteParts.join(' · ') || `Unit perangkat ${unit.deviceType}`,
    archived,
    createdAt: unit.createdAt,
    updatedAt: unit.updatedAt,
    createdBy: 'Laboratorium Komputer',
    sourceType: 'Laboratorium Komputer',
    isLabSynced: true,
    labId: unit.labId,
    deviceType: unit.deviceType,
    unitStatus: status,
    isArchived: archived,
    specs: unit.specs,
  };
}

export function schoolItemToUnifiedItem(item: SchoolInventoryItem): UnifiedSchoolInventoryItem {
  return {
    ...item,
    sourceType: 'Inventaris Umum Sekolah',
    isLabSynced: false,
    isArchived: Boolean(item.archived),
  };
}

export function reconcileLabUnitsWithCounts(
  labUnits: LabDeviceUnit[],
  configuredCounts: Record<LabId, number>,
  inventoryLogs?: AppData['inventoryLogs'],
  quantityChangeLogs?: AppData['quantityChangeLogs'],
  inventoryHistory?: AppData['inventoryHistory']
): LabDeviceUnit[] {
  const baseUnits = Array.isArray(labUnits) ? labUnits : [];
  const addedUnits: LabDeviceUnit[] = [];
  const usedCodes = new Set(baseUnits.map((u) => u.code.toLowerCase()));
  const usedIds = new Set(baseUnits.map((u) => u.id));
  const now = new Date().toISOString();

  const getDeviceTypeTag = (deviceType: string) => {
    const cleanType = deviceType.trim().toLowerCase();
    if (cleanType === 'pc') return 'PC';
    if (cleanType === 'monitor') return 'MON';
    if (cleanType === 'mouse') return 'MSE';
    if (cleanType === 'keyboard') return 'KBD';
    if (cleanType === 'cpu') return 'CPU';
    if (cleanType === 'headset') return 'HST';
    if (cleanType === 'webcam') return 'WBC';
    if (cleanType === 'ups') return 'UPS';
    if (cleanType === 'printer') return 'PRT';
    if (cleanType === 'proyektor') return 'PRJ';
    if (cleanType === 'speaker') return 'SPK';
    return (
      deviceType
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'DEV'
    );
  };

  const hasDeletionForLab = (labId: LabId, deviceType: string) => {
    const labNum = labId.replace('lab', '');
    const labTag = `lab komputer ${labNum}`;
    const codePrefix = `lab${labNum}-`;
    const typeLower = deviceType.trim().toLowerCase();
    const typeCodeSegment = `-${getDeviceTypeTag(deviceType).toLowerCase()}`;

    const matchesEntry = (location: string, itemCode: string, itemName: string) => {
      const locLower = location.toLowerCase();
      const codeLower = itemCode.toLowerCase();
      const nameLower = itemName.toLowerCase();
      const sameLab = locLower === labTag || codeLower.startsWith(codePrefix);
      if (!sameLab) return false;
      if (typeLower === 'pc') {
        return (
          codeLower.includes('-pc') ||
          nameLower.includes('pc') ||
          nameLower.includes('komputer')
        );
      }
      return nameLower.includes(typeLower) || codeLower.includes(typeCodeSegment);
    };

    const deletedInQty = (quantityChangeLogs || []).some(
      (q) =>
        q.transactionType === 'Penghapusan Unit' &&
        matchesEntry(q.location, q.itemCode, q.itemName)
    );
    if (deletedInQty) return true;

    return (inventoryHistory || []).some(
      (h) =>
        h.action === 'Hapus' &&
        matchesEntry(h.location, h.itemCode, h.itemName)
    );
  };

  (['lab1', 'lab2', 'lab3', 'lab4', 'lab5'] as LabId[]).forEach((labId) => {
    const labNum = labId.replace('lab', '');
    // Reconcile baseline PCs ONLY if this lab has zero PC records (active or archived) in lab_units
    const hasAnyPCDocForLab = baseUnits.some(
      (u) => u.labId === labId && u.deviceType === 'PC'
    );
    const targetCount = Math.max(0, Math.round(Number(configuredCounts?.[labId]) || 0));

    if (!hasAnyPCDocForLab && targetCount > 0 && !hasDeletionForLab(labId, 'PC')) {
      for (let i = 1; i <= targetCount; i++) {
        const id = `unit_${labId}_pc_${i}`;
        let code = `LAB${labNum}-PC-${String(i).padStart(3, '0')}`;
        let suffix = i;
        while (usedCodes.has(code.toLowerCase())) {
          suffix += 1;
          code = `LAB${labNum}-PC-${String(suffix).padStart(3, '0')}`;
        }
        if (usedIds.has(id)) continue;
        usedIds.add(id);
        usedCodes.add(code.toLowerCase());
        addedUnits.push({
          id,
          code,
          unitNumber: i,
          name: `Komputer PC ${String(i).padStart(2, '0')}`,
          deviceType: 'PC',
          labId,
          brand: 'Standar Sekolah',
          model: 'Workstation Desktop',
          specs: 'Paket PC Standar (CPU, Monitor, Mouse, Keyboard, Kabel)',
          condition: 'Baik',
          unitStatus: 'Aktif',
          notes: 'Unit komputer operasional laboratorium',
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  });

  // Also reconcile legacy non-PC inventoryLogs created before lab_units existed
  if (Array.isArray(inventoryLogs) && inventoryLogs.length > 0) {
    const extraTotals = new Map<string, { labId: LabId; deviceType: string; qty: number; specs: string; date: string }>();
    inventoryLogs.forEach((log) => {
      if (log.category !== 'Perangkat Tambahan') return;
      const dType = (log.deviceType || '').trim();
      if (!dType || dType.toUpperCase() === 'PC') return;
      const qty = Math.max(0, Math.round(Number(log.qty) || 0));
      if (qty <= 0) return;
      const key = `${log.labId}::${dType.toLowerCase()}`;
      const existing = extraTotals.get(key);
      if (existing) {
        existing.qty += qty;
      } else {
        extraTotals.set(key, {
          labId: log.labId,
          deviceType: dType,
          qty,
          specs: log.specs || `Perangkat ${dType}`,
          date: log.date || '',
        });
      }
    });

    extraTotals.forEach((entry) => {
      const hasAnyOfType = baseUnits.some(
        (u) =>
          u.labId === entry.labId &&
          u.deviceType.toLowerCase() === entry.deviceType.toLowerCase()
      );
      if (hasAnyOfType || hasDeletionForLab(entry.labId, entry.deviceType)) return;

      const labNum = entry.labId.replace('lab', '');
      const typeTag = getDeviceTypeTag(entry.deviceType);
      const safeSlug =
        entry.deviceType
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '') || 'dev';

      for (let i = 1; i <= entry.qty; i++) {
        const id = `unit_${entry.labId}_${safeSlug}_${i}`;
        let code = `LAB${labNum}-${typeTag}-${String(i).padStart(3, '0')}`;
        let suffix = i;
        while (usedCodes.has(code.toLowerCase())) {
          suffix += 1;
          code = `LAB${labNum}-${typeTag}-${String(suffix).padStart(3, '0')}`;
        }
        if (usedIds.has(id)) continue;
        usedIds.add(id);
        usedCodes.add(code.toLowerCase());
        addedUnits.push({
          id,
          code,
          unitNumber: i,
          name: `${entry.deviceType} ${String(i).padStart(2, '0')}`,
          deviceType: entry.deviceType,
          labId: entry.labId,
          brand: 'Standar Sekolah',
          model: entry.deviceType,
          specs: entry.specs,
          condition: 'Baik',
          unitStatus: 'Aktif',
          purchaseDate: entry.date || undefined,
          notes: `Tersinkron dari catatan pengadaan ${entry.deviceType}`,
          createdAt: now,
          updatedAt: now,
        });
      }
    });
  }

  return addedUnits.length > 0 ? [...baseUnits, ...addedUnits] : baseUnits;
}

export function buildUnifiedSchoolInventory(
  appData: AppData,
  labs: LabConfig[],
  options?: { includeArchived?: boolean }
): UnifiedSchoolInventoryItem[] {
  const includeArchived = Boolean(options?.includeArchived);
  const seenIds = new Set<string>();
  const schoolItems: UnifiedSchoolInventoryItem[] = [];
  const labItems: UnifiedSchoolInventoryItem[] = [];

  (appData.schoolInventory || []).forEach((item) => {
    if (!includeArchived && item.archived) return;
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    schoolItems.push(schoolItemToUnifiedItem(item));
  });

  (appData.labUnits || []).forEach((unit) => {
    const archived = isLabUnitArchived(unit);
    if (!includeArchived && archived) return;
    if (seenIds.has(unit.id)) return;
    seenIds.add(unit.id);
    labItems.push(labUnitToUnifiedSchoolItem(unit, labs, appData.categories));
  });

  schoolItems.sort((a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name));
  labItems.sort(
    (a, b) =>
      (a.labId || '').localeCompare(b.labId || '') ||
      a.code.localeCompare(b.code) ||
      a.name.localeCompare(b.name)
  );

  return [...schoolItems, ...labItems];
}

export function getConditionBreakdown(item: SchoolInventoryItem) {
  const qty = Number(item.qty) || 0;
  return {
    baik: item.condition === 'Baik' ? qty : 0,
    rusakRingan: item.condition === 'Rusak Ringan' ? qty : 0,
    rusakBerat: item.condition === 'Rusak Berat' ? qty : 0,
    dalamPerbaikan: item.condition === 'Dalam Perbaikan' ? qty : 0,
    tidakDapatDigunakan: item.condition === 'Tidak Dapat Digunakan' ? qty : 0,
  };
}

export function syncLabUnitsFromInspectionSession(
  labUnits: LabDeviceUnit[],
  session: InspectionSession,
  labs: LabConfig[],
  nowIso: string
): { nextUnits: LabDeviceUnit[]; conditionLogs: InventoryChangeLog[] } {
  if (!Array.isArray(labUnits) || labUnits.length === 0) {
    return { nextUnits: labUnits, conditionLogs: [] };
  }

  const labLoc = mapLabIdToLocationName(session.labId, labs);
  const activeLabPCs = labUnits
    .filter(
      (u) =>
        u.labId === session.labId &&
        u.deviceType === 'PC' &&
        (u.unitStatus || 'Aktif') === 'Aktif'
    )
    .sort((a, b) => a.unitNumber - b.unitNumber);

  const unitUpdates = new Map<string, { condition: AssetCondition; noteText?: string }>();

  (session.pcs || []).forEach((pc) => {
    const resolved = resolvePCCheckCondition(pc, session.status);
    if (resolved === 'Belum Diperiksa') return;

    let matched: LabDeviceUnit | undefined;
    if (pc.unitId) {
      matched = labUnits.find((u) => u.id === pc.unitId);
    }
    if (!matched && pc.inventoryCode) {
      matched = labUnits.find(
        (u) => u.code.toLowerCase() === pc.inventoryCode!.toLowerCase()
      );
    }
    if (!matched && pc.index >= 1) {
      matched = activeLabPCs[pc.index - 1];
    }
    if (!matched) return;

    unitUpdates.set(matched.id, {
      condition: resolved,
      noteText: pc.note && pc.note.trim() ? pc.note.trim() : undefined,
    });
  });

  (session.extraDevices || []).forEach((ext) => {
    if (!ext.condition || ext.condition === 'Belum Diperiksa') return;
    let matched: LabDeviceUnit | undefined;
    if (ext.unitId) {
      matched = labUnits.find((u) => u.id === ext.unitId);
    }
    if (!matched && ext.inventoryCode) {
      matched = labUnits.find(
        (u) => u.code.toLowerCase() === ext.inventoryCode.toLowerCase()
      );
    }
    if (!matched) return;

    unitUpdates.set(matched.id, {
      condition: ext.condition,
      noteText: ext.note && ext.note.trim() ? ext.note.trim() : undefined,
    });
  });

  if (unitUpdates.size === 0) {
    return { nextUnits: labUnits, conditionLogs: [] };
  }

  let changed = false;
  const conditionLogs: InventoryChangeLog[] = [];

  const nextUnits = labUnits.map((unit) => {
    const upd = unitUpdates.get(unit.id);
    if (!upd) return unit;

    const condChanged = unit.condition !== upd.condition;
    if (!condChanged) {
      return unit;
    }

    changed = true;
    const summaryNote = upd.noteText
      ? `Hasil periksa ${session.date}: ${upd.noteText}`
      : `Hasil periksa ${session.date} (${labLoc}): ${upd.condition}`;

    conditionLogs.push({
      id: `hist_${Date.now()}_${unit.unitNumber}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: unit.id,
      itemCode: unit.code,
      itemName: unit.name,
      action: 'Perubahan Kondisi',
      previousCondition: unit.condition,
      newCondition: upd.condition,
      location: labLoc,
      officer: session.officer || 'Petugas Labkom',
      notes: summaryNote,
      changedAt: nowIso,
    });

    return {
      ...unit,
      condition: upd.condition,
      notes: upd.noteText || unit.notes,
      updatedAt: nowIso,
    };
  });

  return {
    nextUnits: changed ? nextUnits : labUnits,
    conditionLogs,
  };
}
