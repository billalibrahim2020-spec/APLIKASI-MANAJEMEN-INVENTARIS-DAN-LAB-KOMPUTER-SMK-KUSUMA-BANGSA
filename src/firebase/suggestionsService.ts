import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  DEFAULT_LAB_COUNTS,
  DEFAULT_SCHOOL_SETTINGS,
  SARAN_LAB_OPTIONS,
  SARAN_STATUS_OPTIONS,
} from '../constants';
import {
  LabDeviceUnit,
  LabId,
  PublicLabCatalogData,
  PublicLabDeviceOption,
  SuggestionHistoryEntry,
  UserSuggestionLabLabel,
  UserSuggestionReport,
  UserSuggestionStatus,
} from '../types';
import { isLabUnitArchived } from '../utils/inventoryIntegration';
import { db } from './config';
import { buildFirestoreErrorInfo, handleFirestoreError, OperationType } from './errors';

const PUBLIC_SUBMIT_COOLDOWN_KEY = 'saran_pengguna_cooldown_v1';
const PUBLIC_SUBMIT_COOLDOWN_MS = 20_000;
const PUBLIC_DUPLICATE_WINDOW_MS = 120_000;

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
  return '';
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .trim()
    .slice(0, maxLen);
}

export function generateSuggestionReportNo(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SP-${y}${m}${d}-${suffix}`;
}

export function buildFallbackCatalogFromCounts(
  schoolName = DEFAULT_SCHOOL_SETTINGS.schoolName,
  counts: Record<LabId, number> = DEFAULT_LAB_COUNTS
): PublicLabCatalogData {
  const buildLabList = (labId: LabId, count: number): PublicLabDeviceOption[] => {
    const labNum = labId.replace('lab', '');
    const safeCount = Math.min(Math.max(Math.round(Number(count) || 0), 0), 250);
    const items: PublicLabDeviceOption[] = [];
    for (let i = 1; i <= safeCount; i++) {
      const padded = String(i).padStart(2, '0');
      items.push({
        code: `LAB${labNum}-PC-${padded}`,
        name: `Komputer PC ${padded}`,
        deviceType: 'PC',
        labId,
      });
    }
    return items;
  };

  return {
    id: 'lab_devices',
    schoolName: clampStr(schoolName, 200) || DEFAULT_SCHOOL_SETTINGS.schoolName,
    lab1: buildLabList('lab1', counts.lab1),
    lab2: buildLabList('lab2', counts.lab2),
    lab3: buildLabList('lab3', counts.lab3),
    lab4: buildLabList('lab4', counts.lab4),
    lab5: buildLabList('lab5', counts.lab5),
  };
}

export function buildPublicCatalogFromUnits(
  schoolName: string,
  labUnits: LabDeviceUnit[],
  fallbackCounts: Record<LabId, number> = DEFAULT_LAB_COUNTS
): PublicLabCatalogData {
  const grouped: Record<LabId, PublicLabDeviceOption[]> = {
    lab1: [],
    lab2: [],
    lab3: [],
    lab4: [],
    lab5: [],
  };

  const activeUnits = (labUnits || []).filter(
    (u) => !isLabUnitArchived(u) && u.unitStatus !== 'Tidak Aktif'
  );

  const sorted = [...activeUnits].sort((a, b) => {
    if (a.labId !== b.labId) return a.labId.localeCompare(b.labId);
    const aIsPc = String(a.deviceType || '').toLowerCase() === 'pc' ? 0 : 1;
    const bIsPc = String(b.deviceType || '').toLowerCase() === 'pc' ? 0 : 1;
    if (aIsPc !== bIsPc) return aIsPc - bIsPc;
    if ((a.unitNumber || 0) !== (b.unitNumber || 0)) {
      return (a.unitNumber || 0) - (b.unitNumber || 0);
    }
    return String(a.code || '').localeCompare(String(b.code || ''));
  });

  sorted.forEach((u) => {
    if (!grouped[u.labId] || grouped[u.labId].length >= 250) return;
    grouped[u.labId].push({
      code: clampStr(u.code, 60) || 'UNIT',
      name: clampStr(u.name, 120) || 'Perangkat Lab',
      deviceType: clampStr(u.deviceType, 60) || 'PC',
      labId: u.labId,
    });
  });

  const fallback = buildFallbackCatalogFromCounts(schoolName, fallbackCounts);
  (['lab1', 'lab2', 'lab3', 'lab4', 'lab5'] as LabId[]).forEach((labId) => {
    if (grouped[labId].length === 0) {
      grouped[labId] = fallback[labId];
    }
  });

  return {
    id: 'lab_devices',
    schoolName: clampStr(schoolName, 200) || DEFAULT_SCHOOL_SETTINGS.schoolName,
    lab1: grouped.lab1,
    lab2: grouped.lab2,
    lab3: grouped.lab3,
    lab4: grouped.lab4,
    lab5: grouped.lab5,
  };
}

let lastPublicCatalogHash = '';

export async function syncPublicLabCatalog(
  schoolName: string,
  labUnits: LabDeviceUnit[],
  labCounts: Record<LabId, number>,
  uid: string
): Promise<void> {
  const catalog = buildPublicCatalogFromUnits(schoolName, labUnits, labCounts);
  const nextHash = JSON.stringify(catalog);
  if (nextHash === lastPublicCatalogHash) return;

  const ref = doc(db, 'public_catalog', 'lab_devices');
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        schoolName: catalog.schoolName,
        lab1: catalog.lab1,
        lab2: catalog.lab2,
        lab3: catalog.lab3,
        lab4: catalog.lab4,
        lab5: catalog.lab5,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...catalog,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    lastPublicCatalogHash = nextHash;
  } catch (err) {
    console.warn('Gagal memperbarui katalog perangkat publik:', err);
  }
}

export async function fetchPublicLabCatalog(): Promise<PublicLabCatalogData> {
  const fallback = buildFallbackCatalogFromCounts();
  try {
    const snap = await getDoc(doc(db, 'public_catalog', 'lab_devices'));
    if (!snap.exists()) {
      return fallback;
    }
    const raw = snap.data();
    const sanitizeArr = (arr: unknown, labId: LabId): PublicLabDeviceOption[] => {
      if (!Array.isArray(arr) || arr.length === 0) return fallback[labId];
      return arr
        .slice(0, 250)
        .filter((item) => item && typeof item === 'object')
        .map((item) => {
          const obj = item as Record<string, unknown>;
          return {
            code: clampStr(obj.code, 60) || 'UNIT',
            name: clampStr(obj.name, 120) || 'Perangkat Lab',
            deviceType: clampStr(obj.deviceType, 60) || 'PC',
            labId,
          };
        });
    };
    return {
      id: 'lab_devices',
      schoolName: clampStr(raw.schoolName, 200) || fallback.schoolName,
      lab1: sanitizeArr(raw.lab1, 'lab1'),
      lab2: sanitizeArr(raw.lab2, 'lab2'),
      lab3: sanitizeArr(raw.lab3, 'lab3'),
      lab4: sanitizeArr(raw.lab4, 'lab4'),
      lab5: sanitizeArr(raw.lab5, 'lab5'),
    };
  } catch {
    return fallback;
  }
}

export function getDevicesForLabLabel(
  catalog: PublicLabCatalogData,
  labLabel: UserSuggestionLabLabel
): PublicLabDeviceOption[] {
  const matched = SARAN_LAB_OPTIONS.find((item) => item.labLabel === labLabel);
  if (!matched) return catalog.lab1;
  return catalog[matched.labId] || [];
}

export interface SubmitSuggestionPayload {
  namaPengguna: string;
  laboratorium: UserSuggestionLabLabel;
  nomorPerangkat: string;
  catatanKerusakan: string;
}

export function validateSuggestionPayload(payload: SubmitSuggestionPayload): {
  valid: boolean;
  error?: string;
  sanitized: SubmitSuggestionPayload;
} {
  const namaPengguna = clampStr(payload.namaPengguna, 120);
  const laboratorium = payload.laboratorium;
  const nomorPerangkat = clampStr(payload.nomorPerangkat, 150);
  const catatanKerusakan = clampStr(payload.catatanKerusakan, 2000);

  if (namaPengguna.length < 2) {
    return {
      valid: false,
      error: 'Nama pengguna wajib diisi minimal 2 karakter.',
      sanitized: { namaPengguna, laboratorium, nomorPerangkat, catatanKerusakan },
    };
  }
  const validLabs: UserSuggestionLabLabel[] = ['Lab 1', 'Lab 2', 'Lab 3', 'Lab 4', 'Lab 5'];
  if (!validLabs.includes(laboratorium)) {
    return {
      valid: false,
      error: 'Pilih laboratorium yang valid (Lab 1 sampai Lab 5).',
      sanitized: { namaPengguna, laboratorium, nomorPerangkat, catatanKerusakan },
    };
  }
  if (!nomorPerangkat) {
    return {
      valid: false,
      error: 'Nomor komputer atau perangkat wajib dipilih.',
      sanitized: { namaPengguna, laboratorium, nomorPerangkat, catatanKerusakan },
    };
  }
  if (catatanKerusakan.length < 5) {
    return {
      valid: false,
      error: 'Catatan kerusakan atau saran perbaikan wajib diisi minimal 5 karakter.',
      sanitized: { namaPengguna, laboratorium, nomorPerangkat, catatanKerusakan },
    };
  }

  return {
    valid: true,
    sanitized: { namaPengguna, laboratorium, nomorPerangkat, catatanKerusakan },
  };
}

function getCooldownGuard(payloadKey: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PUBLIC_SUBMIT_COOLDOWN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { timestamp?: number; payloadKey?: string };
    const now = Date.now();
    if (parsed.timestamp && now - parsed.timestamp < PUBLIC_SUBMIT_COOLDOWN_MS) {
      const waitSec = Math.ceil((PUBLIC_SUBMIT_COOLDOWN_MS - (now - parsed.timestamp)) / 1000);
      return `Mohon tunggu ${waitSec} detik sebelum mengirim laporan berikutnya.`;
    }
    if (
      parsed.timestamp &&
      parsed.payloadKey === payloadKey &&
      now - parsed.timestamp < PUBLIC_DUPLICATE_WINDOW_MS
    ) {
      return 'Laporan yang sama baru saja dikirim. Terima kasih, laporan Anda sudah tercatat untuk Admin Lab.';
    }
  } catch {
    return null;
  }
  return null;
}

function setCooldownGuard(payloadKey: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      PUBLIC_SUBMIT_COOLDOWN_KEY,
      JSON.stringify({ timestamp: Date.now(), payloadKey })
    );
  } catch {
    // ignore storage errors
  }
}

export async function submitPublicSuggestion(
  payload: SubmitSuggestionPayload
): Promise<{ id: string; nomorLaporan: string }> {
  const validation = validateSuggestionPayload(payload);
  if (!validation.valid) {
    throw new Error(validation.error || 'Data laporan tidak valid.');
  }
  const { namaPengguna, laboratorium, nomorPerangkat, catatanKerusakan } = validation.sanitized;
  const payloadFingerprint = `${laboratorium}|${nomorPerangkat}|${catatanKerusakan.toLowerCase()}`;
  const cooldownError = getCooldownGuard(payloadFingerprint);
  if (cooldownError) {
    throw new Error(cooldownError);
  }

  const reportId = `saran_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nomorLaporan = generateSuggestionReportNo();

  try {
    await setDoc(doc(db, 'saran_pengguna', reportId), {
      id: reportId,
      nomorLaporan,
      namaPengguna,
      laboratorium,
      nomorPerangkat,
      catatanKerusakan,
      tanggalLaporan: serverTimestamp(),
      status: 'Menunggu Pemeriksaan',
      catatanPemeriksaan: '',
      tindakanPerbaikan: '',
      namaAdmin: '',
      tanggalTindakLanjut: '',
      riwayatPenanganan: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setCooldownGuard(payloadFingerprint);
    return { id: reportId, nomorLaporan };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saran_pengguna/${reportId}`);
  }
}

function normalizeSuggestionStatus(raw: unknown): UserSuggestionStatus {
  const candidate = String(raw || '') as UserSuggestionStatus;
  return (SARAN_STATUS_OPTIONS as readonly string[]).includes(candidate)
    ? candidate
    : 'Menunggu Pemeriksaan';
}

function normalizeLabLabel(raw: unknown): UserSuggestionLabLabel {
  const val = String(raw || '');
  if (val === 'Lab 1' || val === 'Lab 2' || val === 'Lab 3' || val === 'Lab 4' || val === 'Lab 5') {
    return val;
  }
  return 'Lab 1';
}

export function subscribeUserSuggestions(
  onData: (reports: UserSuggestionReport[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const q = query(collection(db, 'saran_pengguna'), orderBy('createdAt', 'desc'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserSuggestionReport[] = snap.docs.map((d) => {
        const raw = d.data();
        const historyRaw = Array.isArray(raw.riwayatPenanganan) ? raw.riwayatPenanganan : [];
        const riwayatPenanganan: SuggestionHistoryEntry[] = historyRaw
          .filter((entry) => entry && typeof entry === 'object')
          .map((entry) => {
            const e = entry as Record<string, unknown>;
            return {
              statusSebelumnya: normalizeSuggestionStatus(e.statusSebelumnya),
              statusBaru: normalizeSuggestionStatus(e.statusBaru),
              catatanPemeriksaan: String(e.catatanPemeriksaan || ''),
              tindakanPerbaikan: String(e.tindakanPerbaikan || ''),
              namaAdmin: String(e.namaAdmin || ''),
              tanggalTindakLanjut: toIsoString(e.tanggalTindakLanjut) || String(e.tanggalTindakLanjut || ''),
            };
          });

        const createdIso = toIsoString(raw.createdAt) || toIsoString(raw.tanggalLaporan) || new Date().toISOString();
        const tanggalLaporanIso = toIsoString(raw.tanggalLaporan) || createdIso;

        return {
          id: d.id,
          nomorLaporan: String(raw.nomorLaporan || d.id),
          namaPengguna: String(raw.namaPengguna || ''),
          laboratorium: normalizeLabLabel(raw.laboratorium),
          nomorPerangkat: String(raw.nomorPerangkat || ''),
          catatanKerusakan: String(raw.catatanKerusakan || ''),
          tanggalLaporan: tanggalLaporanIso,
          status: normalizeSuggestionStatus(raw.status),
          catatanPemeriksaan: String(raw.catatanPemeriksaan || ''),
          tindakanPerbaikan: String(raw.tindakanPerbaikan || ''),
          namaAdmin: String(raw.namaAdmin || ''),
          tanggalTindakLanjut: toIsoString(raw.tanggalTindakLanjut) || String(raw.tanggalTindakLanjut || ''),
          riwayatPenanganan,
          createdAt: createdIso,
          updatedAt: toIsoString(raw.updatedAt) || createdIso,
        };
      });
      onData(list);
    },
    (err) => {
      buildFirestoreErrorInfo(err, OperationType.LIST, 'saran_pengguna');
      onError?.(err);
    }
  );
}

export interface SaveSuggestionFollowUpPayload {
  status: UserSuggestionStatus;
  catatanPemeriksaan: string;
  tindakanPerbaikan: string;
  namaAdmin: string;
}

export function buildUpdatedSuggestionHistory(
  report: UserSuggestionReport,
  payload: SaveSuggestionFollowUpPayload,
  followUpIso: string
): SuggestionHistoryEntry[] {
  const prior = Array.isArray(report.riwayatPenanganan) ? report.riwayatPenanganan : [];
  const nextEntry: SuggestionHistoryEntry = {
    statusSebelumnya: report.status,
    statusBaru: payload.status,
    catatanPemeriksaan: clampStr(payload.catatanPemeriksaan, 2000),
    tindakanPerbaikan: clampStr(payload.tindakanPerbaikan, 2000),
    namaAdmin: clampStr(payload.namaAdmin, 120) || 'Admin Labkom',
    tanggalTindakLanjut: followUpIso,
  };
  return [...prior, nextEntry].slice(0, 50);
}

export async function saveSuggestionFollowUp(
  report: UserSuggestionReport,
  payload: SaveSuggestionFollowUpPayload
): Promise<void> {
  const catatanPemeriksaan = clampStr(payload.catatanPemeriksaan, 2000);
  const tindakanPerbaikan = clampStr(payload.tindakanPerbaikan, 2000);
  const namaAdmin = clampStr(payload.namaAdmin, 120) || 'Admin Labkom';

  if (!catatanPemeriksaan && !tindakanPerbaikan) {
    throw new Error('Isi minimal Catatan Pemeriksaan Admin atau Tindakan Perbaikan sebelum menyimpan.');
  }

  const followUpIso = new Date().toISOString();
  const nextHistory = buildUpdatedSuggestionHistory(
    report,
    { ...payload, catatanPemeriksaan, tindakanPerbaikan, namaAdmin },
    followUpIso
  );

  try {
    await updateDoc(doc(db, 'saran_pengguna', report.id), {
      status: payload.status,
      catatanPemeriksaan,
      tindakanPerbaikan,
      namaAdmin,
      tanggalTindakLanjut: followUpIso,
      riwayatPenanganan: nextHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `saran_pengguna/${report.id}`);
  }
}
