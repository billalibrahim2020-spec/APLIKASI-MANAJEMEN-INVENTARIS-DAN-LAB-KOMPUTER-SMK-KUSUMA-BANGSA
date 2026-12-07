import * as XLSX from 'xlsx';
import {
  AUTH_KEY,
  COMPONENTS,
  DEFAULT_CATEGORIES,
  DEFAULT_LABS,
  DEFAULT_LAB_COUNTS,
  DEFAULT_LAB_DEVICE_TYPES,
  DEFAULT_LAB_NAMES,
  DEFAULT_LAB_STATUSES,
  DEFAULT_LOCATIONS,
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_USER_ACCOUNTS,
  STORAGE_KEY,
} from '../constants';
import {
  AppData,
  AuthSession,
  ComponentId,
  ConditionValue,
  DeviceCheckResult,
  ExtraDeviceCheck,
  InspectionSession,
  ItemLoan,
  LabAvailabilityStatus,
  LabConfig,
  LabDeviceUnit,
  LabId,
  LabLoan,
  PCUnit,
  SchoolInventoryItem,
  SemesterType,
} from '../types';
import { detectSemester, formatIndoDateFull, getDayName, getTodayISO } from './dateUtils';

export function buildLabsWithCounts(
  labCounts: Record<LabId, number>,
  labStatuses?: Record<LabId, LabAvailabilityStatus>,
  labNames?: Record<LabId, string>
): LabConfig[] {
  return DEFAULT_LABS.map((lab) => {
    const saved = Number(labCounts[lab.id]);
    const count = Number.isFinite(saved) && saved >= 0 ? saved : lab.baseCount;
    const status = labStatuses?.[lab.id] || lab.status;
    const name = labNames?.[lab.id] || lab.name;
    return {
      ...lab,
      name,
      shortName: name,
      count,
      status,
    };
  });
}

export function getTotalSystemPCs(labs: LabConfig[]): number {
  return labs.reduce((sum, l) => sum + l.count, 0);
}

export function buildSessionKey(dateStr: string, semester: SemesterType, labId: LabId): string {
  return `${dateStr}_${semester}_${labId}`;
}

export function resolvePCCheckCondition(
  pc: PCUnit,
  sessionStatus?: string
): DeviceCheckResult {
  if (pc.overallCondition) return pc.overallCondition;
  if (pc.inspected === false || (!pc.inspected && sessionStatus === 'Belum Diperiksa')) {
    return 'Belum Diperiksa';
  }
  const values = Object.values(pc.components || {});
  if (values.some((v) => v === 'Rusak' || v === 'Tidak Ada / Hilang')) return 'Rusak Berat';
  if (values.some((v) => v === 'Perbaikan' || v === 'Dipindah')) return 'Rusak Ringan';
  return 'Baik';
}

export function computeSessionDeviceMetrics(session: InspectionSession) {
  const pcs = session.pcs || [];
  const extras = session.extraDevices || [];
  let totalDevices = pcs.length + extras.length;
  let inspectedCount = 0;
  let baikCount = 0;
  let rusakRinganCount = 0;
  let rusakBeratCount = 0;
  let belumDiperiksaCount = 0;

  pcs.forEach((pc) => {
    const cond = resolvePCCheckCondition(pc, session.status);
    if (cond === 'Belum Diperiksa') {
      belumDiperiksaCount++;
    } else {
      inspectedCount++;
      if (cond === 'Baik') baikCount++;
      else if (cond === 'Rusak Ringan') rusakRinganCount++;
      else if (cond === 'Rusak Berat') rusakBeratCount++;
    }
  });

  extras.forEach((ext) => {
    const cond = ext.condition || 'Belum Diperiksa';
    if (cond === 'Belum Diperiksa') {
      belumDiperiksaCount++;
    } else {
      inspectedCount++;
      if (cond === 'Baik') baikCount++;
      else if (cond === 'Rusak Ringan') rusakRinganCount++;
      else if (cond === 'Rusak Berat') rusakBeratCount++;
    }
  });

  return {
    totalDevices,
    inspectedCount,
    baikCount,
    rusakRinganCount,
    rusakBeratCount,
    belumDiperiksaCount,
  };
}

export function createEmptyLabSession(
  dateStr: string,
  semester: SemesterType,
  labId: LabId,
  labs: LabConfig[],
  officerName: string,
  labUnits?: LabDeviceUnit[]
): InspectionSession {
  const lab = labs.find((l) => l.id === labId) || labs[0];
  const activePCUnits = labUnits
    ? labUnits
        .filter(
          (u) =>
            u.labId === lab.id &&
            u.deviceType === 'PC' &&
            (u.unitStatus || 'Aktif') === 'Aktif'
        )
        .sort((a, b) => a.unitNumber - b.unitNumber)
    : [];

  const pcs: PCUnit[] = [];
  if (activePCUnits.length > 0) {
    activePCUnits.forEach((u, idx) => {
      const comps = {} as Record<ComponentId, ConditionValue>;
      COMPONENTS.forEach((c) => {
        comps[c.id] = 'Baik';
      });
      pcs.push({
        pcNumber: `PC ${String(idx + 1).padStart(2, '0')}`,
        index: idx + 1,
        unitId: u.id,
        inventoryCode: u.code,
        deviceType: 'PC',
        unitStatus: u.unitStatus || 'Aktif',
        overallCondition: 'Belum Diperiksa',
        inspected: false,
        components: comps,
        note: '',
      });
    });
  } else {
    for (let i = 1; i <= lab.count; i++) {
      const pcNum = String(i).padStart(2, '0');
      const comps = {} as Record<ComponentId, ConditionValue>;
      COMPONENTS.forEach((c) => {
        comps[c.id] = 'Baik';
      });
      pcs.push({
        pcNumber: `PC ${pcNum}`,
        index: i,
        deviceType: 'PC',
        unitStatus: 'Aktif',
        overallCondition: 'Belum Diperiksa',
        inspected: false,
        components: comps,
        note: '',
      });
    }
  }

  const extraDevices: ExtraDeviceCheck[] = labUnits
    ? labUnits
        .filter(
          (u) =>
            u.labId === lab.id &&
            u.deviceType !== 'PC' &&
            (u.unitStatus || 'Aktif') === 'Aktif'
        )
        .sort((a, b) => a.deviceType.localeCompare(b.deviceType) || a.code.localeCompare(b.code))
        .map((u) => ({
          unitId: u.id,
          inventoryCode: u.code,
          deviceName: u.name,
          deviceType: u.deviceType,
          unitStatus: u.unitStatus || 'Aktif',
          condition: 'Belum Diperiksa',
          note: '',
        }))
    : [];

  return {
    sessionKey: buildSessionKey(dateStr, semester, lab.id),
    date: dateStr,
    dayName: getDayName(dateStr),
    semester,
    labId: lab.id,
    labName: lab.name,
    labShortName: lab.shortName,
    pcCount: pcs.length,
    officer: officerName || 'Petugas Labkom',
    generalNotes: '',
    status: 'Belum Diperiksa',
    updatedAt: new Date().toISOString(),
    pcs,
    extraDevices,
  };
}

export function getLatestSessionForLab(
  sessions: Record<string, InspectionSession>,
  labId: LabId
): InspectionSession | null {
  const matching = Object.values(sessions).filter((s) => s.labId === labId);
  if (matching.length === 0) return null;
  matching.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
  return matching[0];
}

export function findSessionByLabAndDate(
  sessions: Record<string, InspectionSession>,
  labId: LabId,
  dateStr: string
): InspectionSession | null {
  const sem = detectSemester(dateStr);
  const exactKey = buildSessionKey(dateStr, sem, labId);
  if (sessions[exactKey]) return sessions[exactKey];
  const sameDate = Object.values(sessions).find((s) => s.labId === labId && s.date === dateStr);
  return sameDate || null;
}

export function generateInventoryCode(existingItems: SchoolInventoryItem[]): string {
  const year = new Date().getFullYear();
  const prefix = `INV-KB-${year}-`;
  let maxNum = 0;
  existingItems.forEach((item) => {
    if (item.code.startsWith(prefix)) {
      const n = parseInt(item.code.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  const next = String(maxNum + 1).padStart(4, '0');
  return `${prefix}${next}`;
}

export function generateLoanTransactionNo(existingLoans: ItemLoan[]): string {
  const year = new Date().getFullYear();
  const prefix = `PJM-BRG-${year}-`;
  let maxNum = 0;
  existingLoans.forEach((l) => {
    if (l.transactionNo.startsWith(prefix)) {
      const n = parseInt(l.transactionNo.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateLabBookingNo(existingBookings: LabLoan[]): string {
  const year = new Date().getFullYear();
  const prefix = `PJM-LAB-${year}-`;
  let maxNum = 0;
  existingBookings.forEach((b) => {
    if (b.bookingNo.startsWith(prefix)) {
      const n = parseInt(b.bookingNo.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateLabUnitCode(
  labId: LabId,
  deviceType: string,
  existingUnits: LabDeviceUnit[]
): string {
  const labNum = labId.replace('lab', '');
  const cleanType = deviceType.trim().toLowerCase();
  const typeTag =
    cleanType === 'pc'
      ? 'PC'
      : cleanType === 'monitor'
        ? 'MON'
        : cleanType === 'mouse'
          ? 'MSE'
          : cleanType === 'keyboard'
            ? 'KBD'
            : cleanType === 'cpu'
              ? 'CPU'
              : cleanType === 'headset'
                ? 'HST'
                : cleanType === 'webcam'
                  ? 'WBC'
                  : cleanType === 'ups'
                    ? 'UPS'
                    : cleanType === 'printer'
                      ? 'PRT'
                      : cleanType === 'proyektor'
                        ? 'PRJ'
                        : cleanType === 'speaker'
                          ? 'SPK'
                          : deviceType
                              .replace(/[^a-zA-Z0-9]/g, '')
                              .slice(0, 3)
                              .toUpperCase() || 'DEV';
  const prefix = `LAB${labNum}-${typeTag}-`;
  let maxNum = 0;
  existingUnits.forEach((u) => {
    if (u.code.startsWith(prefix)) {
      const n = parseInt(u.code.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export function buildInitialLabUnits(labCounts: Record<LabId, number>): LabDeviceUnit[] {
  const now = new Date().toISOString();
  const units: LabDeviceUnit[] = [];
  (['lab1', 'lab2', 'lab3', 'lab4', 'lab5'] as LabId[]).forEach((labId) => {
    const count = Math.max(0, Number(labCounts[labId]) || 0);
    const labNum = labId.replace('lab', '');
    for (let i = 1; i <= count; i++) {
      units.push({
        id: `unit_${labId}_pc_${i}_${Math.random().toString(36).slice(2, 6)}`,
        code: `LAB${labNum}-PC-${String(i).padStart(3, '0')}`,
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
  });
  return units;
}

export function computeLabCountsFromUnits(
  labUnits: LabDeviceUnit[],
  fallbackCounts: Record<LabId, number>
): Record<LabId, number> {
  const next = { ...fallbackCounts };
  (['lab1', 'lab2', 'lab3', 'lab4', 'lab5'] as LabId[]).forEach((labId) => {
    next[labId] = labUnits.filter(
      (u) =>
        u.labId === labId &&
        u.deviceType === 'PC' &&
        (u.unitStatus || 'Aktif') === 'Aktif'
    ).length;
  });
  return next;
}

export function getBorrowedQtyForItem(itemLoans: ItemLoan[], itemId: string, excludeLoanId?: string): number {
  return itemLoans
    .filter(
      (l) =>
        l.itemId === itemId &&
        l.id !== excludeLoanId &&
        (l.status === 'Dipinjam' || l.status === 'Terlambat Dikembalikan')
    )
    .reduce((sum, l) => sum + (Number(l.qty) || 0), 0);
}

export function getAvailableQtyForItem(
  item: SchoolInventoryItem,
  itemLoans: ItemLoan[],
  excludeLoanId?: string
): number {
  if (item.condition === 'Tidak Dapat Digunakan' || item.condition === 'Dalam Perbaikan') {
    return 0;
  }
  const borrowed = getBorrowedQtyForItem(itemLoans, item.id, excludeLoanId);
  return Math.max(0, item.qty - borrowed);
}

export function hasLabScheduleConflict(
  labLoans: LabLoan[],
  labId: LabId,
  useDate: string,
  startTime: string,
  endTime: string,
  excludeBookingId?: string
): LabLoan | undefined {
  return labLoans.find((b) => {
    if (b.id === excludeBookingId) return false;
    if (b.labId !== labId || b.useDate !== useDate) return false;
    if (b.status === 'Dibatalkan' || b.status === 'Ditolak' || b.status === 'Selesai Digunakan') {
      return false;
    }
    return startTime < b.endTime && endTime > b.startTime;
  });
}

export function loadDatabase(): AppData {
  const initialUnits = buildInitialLabUnits(DEFAULT_LAB_COUNTS);
  const fallback: AppData = {
    sessions: {},
    labCounts: { ...DEFAULT_LAB_COUNTS },
    labStatuses: { ...DEFAULT_LAB_STATUSES },
    labNames: { ...DEFAULT_LAB_NAMES },
    labUnits: initialUnits,
    inventoryLogs: [],
    schoolInventory: [],
    inventoryHistory: [],
    quantityChangeLogs: [],
    categories: [...DEFAULT_CATEGORIES],
    locations: [...DEFAULT_LOCATIONS],
    labDeviceTypes: [...DEFAULT_LAB_DEVICE_TYPES],
    itemLoans: [],
    labLoans: [],
    schoolSettings: { ...DEFAULT_SCHOOL_SETTINGS },
    userAccounts: [...DEFAULT_USER_ACCOUNTS],
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const mergedCounts: Record<LabId, number> = {
        lab1: Number.isFinite(Number(parsed.labCounts?.lab1)) ? Number(parsed.labCounts.lab1) : DEFAULT_LAB_COUNTS.lab1,
        lab2: Number.isFinite(Number(parsed.labCounts?.lab2)) ? Number(parsed.labCounts.lab2) : DEFAULT_LAB_COUNTS.lab2,
        lab3: Number.isFinite(Number(parsed.labCounts?.lab3)) ? Number(parsed.labCounts.lab3) : DEFAULT_LAB_COUNTS.lab3,
        lab4: Number.isFinite(Number(parsed.labCounts?.lab4)) ? Number(parsed.labCounts.lab4) : DEFAULT_LAB_COUNTS.lab4,
        lab5: Number.isFinite(Number(parsed.labCounts?.lab5)) ? Number(parsed.labCounts.lab5) : DEFAULT_LAB_COUNTS.lab5,
      };
      const parsedUnits: LabDeviceUnit[] =
        Array.isArray(parsed.labUnits) && parsed.labUnits.length > 0
          ? parsed.labUnits.map((u: LabDeviceUnit) => ({
              ...u,
              unitStatus: u.unitStatus || 'Aktif',
            }))
          : buildInitialLabUnits(mergedCounts);
      const syncedCounts =
        Array.isArray(parsed.labUnits) && parsed.labUnits.length > 0
          ? computeLabCountsFromUnits(parsedUnits, mergedCounts)
          : mergedCounts;

      const mergedDeviceTypes = Array.isArray(parsed.labDeviceTypes) && parsed.labDeviceTypes.length > 0
        ? Array.from(new Set([...DEFAULT_LAB_DEVICE_TYPES, ...parsed.labDeviceTypes]))
        : [...DEFAULT_LAB_DEVICE_TYPES];

      return {
        sessions: parsed.sessions || {},
        labCounts: syncedCounts,
        labStatuses: { ...DEFAULT_LAB_STATUSES, ...(parsed.labStatuses || {}) },
        labNames: { ...DEFAULT_LAB_NAMES, ...(parsed.labNames || {}) },
        labUnits: parsedUnits,
        inventoryLogs: Array.isArray(parsed.inventoryLogs) ? parsed.inventoryLogs : [],
        schoolInventory: Array.isArray(parsed.schoolInventory) ? parsed.schoolInventory : [],
        inventoryHistory: Array.isArray(parsed.inventoryHistory) ? parsed.inventoryHistory : [],
        quantityChangeLogs: Array.isArray(parsed.quantityChangeLogs)
          ? parsed.quantityChangeLogs
          : [],
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : [...DEFAULT_CATEGORIES],
        locations:
          Array.isArray(parsed.locations) && parsed.locations.length > 0
            ? parsed.locations
            : [...DEFAULT_LOCATIONS],
        labDeviceTypes: mergedDeviceTypes,
        itemLoans: Array.isArray(parsed.itemLoans) ? parsed.itemLoans : [],
        labLoans: Array.isArray(parsed.labLoans) ? parsed.labLoans : [],
        schoolSettings: { ...DEFAULT_SCHOOL_SETTINGS, ...(parsed.schoolSettings || {}) },
        userAccounts:
          Array.isArray(parsed.userAccounts) && parsed.userAccounts.length > 0
            ? parsed.userAccounts
            : [...DEFAULT_USER_ACCOUNTS],
      };
    }
  } catch (err) {
    console.error('Gagal memuat data:', err);
  }
  return fallback;
}

export function saveDatabase(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.error('Gagal menyimpan data:', err);
    return false;
  }
}

export function readLegacyLocalDatabase(): AppData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return loadDatabase();
  } catch {
    return null;
  }
}

export function loadAuth(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    // Prevent legacy non-cloud localStorage sessions from silently bypassing Firebase Auth across reloads
    if (parsed && parsed.loggedIn && parsed.isCloudAuth === true) {
      return {
        ...parsed,
        role: parsed.role || 'Admin',
      };
    }
    if (parsed && parsed.loggedIn && !parsed.isCloudAuth) {
      localStorage.removeItem(AUTH_KEY);
    }
  } catch {
    return null;
  }
  return null;
}

export function saveAuth(auth: AuthSession): void {
  if (auth.isCloudAuth) {
    localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  } else {
    localStorage.removeItem(AUTH_KEY);
  }
}

export function clearAuth(): void {
  localStorage.removeItem(AUTH_KEY);
}

export function exportGenericExcel(
  title: string,
  schoolName: string,
  columns: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const wb = XLSX.utils.book_new();
  const sheetData: (string | number)[][] = [
    [schoolName.toUpperCase()],
    [title],
    ['Tanggal Ekspor:', formatIndoDateFull(getTodayISO())],
    [],
    columns,
    ...rows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = columns.map((col, idx) => {
    let maxLen = col.length + 4;
    rows.forEach((r) => {
      const cellLen = String(r[idx] ?? '').length + 3;
      if (cellLen > maxLen) maxLen = cellLen;
    });
    return { wch: Math.min(Math.max(maxLen, 10), 42) };
  });
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
  XLSX.writeFile(wb, filename);
}

export function exportExcelWorkbook(sessionsArray: InspectionSession[], filename: string): void {
  const wb = XLSX.utils.book_new();

  const summaryRows: (string | number)[][] = [
    ['SMK KUSUMA BANGSA — SISTEM PEMERIKSAAN LABORATORIUM KOMPUTER'],
    ['Tanggal Ekspor:', formatIndoDateFull(getTodayISO())],
    [],
    [
      'Laboratorium',
      'Tanggal Periksa',
      'Semester',
      'Petugas',
      'Status Sesi',
      'Total Perangkat',
      'Diperiksa',
      'Kondisi Baik',
      'Rusak Ringan',
      'Rusak Berat',
      'Belum Diperiksa',
      'Catatan Umum',
    ],
  ];

  sessionsArray.forEach((s) => {
    const metrics = computeSessionDeviceMetrics(s);
    summaryRows.push([
      s.labName,
      formatIndoDateFull(s.date),
      `Semester ${s.semester}`,
      s.officer,
      s.status,
      metrics.totalDevices,
      metrics.inspectedCount,
      metrics.baikCount,
      metrics.rusakRinganCount,
      metrics.rusakBeratCount,
      metrics.belumDiperiksaCount,
      s.generalNotes || '-',
    ]);
  });

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 20 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 15 },
    { wch: 12 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 15 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap Laboratorium');

  const detailRows: (string | number)[][] = [
    [
      'Laboratorium',
      'Tanggal',
      'Semester',
      'Petugas',
      'No. PC',
      'Kode Inventaris',
      'Status Perangkat',
      'Kondisi Perangkat',
      'PC / CPU',
      'Monitor',
      'Mouse',
      'Keyboard',
      'Kabel Power Monitor',
      'Kabel Power PC',
      'Kabel VGA',
      'Catatan Kerusakan',
    ],
  ];

  const extraRows: (string | number)[][] = [
    [
      'Laboratorium',
      'Tanggal',
      'Kode Inventaris',
      'Nama Perangkat',
      'Jenis Perangkat',
      'Status Perangkat',
      'Kondisi Pemeriksaan',
      'Catatan',
      'Petugas',
    ],
  ];

  const issueRows: (string | number)[][] = [
    [
      'Laboratorium',
      'Tanggal',
      'Perangkat / PC',
      'Komponen Bermasalah',
      'Status Kondisi',
      'Catatan Kerusakan',
      'Petugas',
    ],
  ];

  sessionsArray.forEach((s) => {
    s.pcs.forEach((pc) => {
      const cond = resolvePCCheckCondition(pc, s.status);
      detailRows.push([
        s.labShortName,
        s.date,
        s.semester,
        s.officer,
        pc.pcNumber,
        pc.inventoryCode || '-',
        pc.unitStatus || 'Aktif',
        cond,
        pc.components.cpu,
        pc.components.monitor,
        pc.components.mouse,
        pc.components.keyboard,
        pc.components.pwr_monitor,
        pc.components.pwr_pc,
        pc.components.vga,
        pc.note || '',
      ]);

      COMPONENTS.forEach((c) => {
        const val = pc.components[c.id];
        if (val !== 'Baik') {
          issueRows.push([
            s.labShortName,
            s.date,
            pc.pcNumber,
            c.label,
            val,
            pc.note || '-',
            s.officer,
          ]);
        }
      });
    });

    (s.extraDevices || []).forEach((ext) => {
      extraRows.push([
        s.labShortName,
        s.date,
        ext.inventoryCode,
        ext.deviceName,
        ext.deviceType,
        ext.unitStatus,
        ext.condition,
        ext.note || '',
        s.officer,
      ]);
      if (ext.condition === 'Rusak Ringan' || ext.condition === 'Rusak Berat') {
        issueRows.push([
          s.labShortName,
          s.date,
          `${ext.deviceName} (${ext.inventoryCode})`,
          ext.deviceType,
          ext.condition,
          ext.note || '-',
          s.officer,
        ]);
      }
    });
  });

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 16 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 10 },
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian Unit PC');

  if (extraRows.length > 1) {
    const wsExtra = XLSX.utils.aoa_to_sheet(extraRows);
    wsExtra['!cols'] = [
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
      { wch: 22 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 },
      { wch: 30 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, wsExtra, 'Perangkat Tambahan Lab');
  }

  const wsIssues = XLSX.utils.aoa_to_sheet(issueRows);
  wsIssues['!cols'] = [
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsIssues, 'Daftar Rusak & Hilang');

  XLSX.writeFile(wb, filename);
}
