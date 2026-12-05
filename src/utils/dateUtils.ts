import { BULAN_ID, HARI_ID } from '../constants';
import { LabConfig, SemesterType } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(isoDateStr: string): Date {
  const [y, m, d] = isoDateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatIndoDateFull(isoDateStr: string): string {
  if (!isoDateStr) return '-';
  const dt = parseLocalDate(isoDateStr);
  const hari = HARI_ID[dt.getDay()];
  const tgl = dt.getDate();
  const bulan = BULAN_ID[dt.getMonth()];
  const tahun = dt.getFullYear();
  return `${hari}, ${tgl} ${bulan} ${tahun}`;
}

export function getDayName(isoDateStr: string): string {
  const dt = parseLocalDate(isoDateStr);
  return HARI_ID[dt.getDay()];
}

export function detectSemester(isoDateStr?: string): SemesterType {
  const dt = isoDateStr ? parseLocalDate(isoDateStr) : new Date();
  const month = dt.getMonth() + 1;
  return month >= 7 ? 'Ganjil' : 'Genap';
}

export function getNextWorkdayInfo(labs: LabConfig[]): {
  iso: string;
  formatted: string;
  recommendedLab: string;
} {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  while (next.getDay() === 0 || next.getDay() === 6) {
    next.setDate(next.getDate() + 1);
  }
  const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
  const labMatch = labs.find((l) => l.defaultDay === next.getDay());
  return {
    iso,
    formatted: formatIndoDateFull(iso),
    recommendedLab: labMatch ? labMatch.shortName : 'Semua Lab',
  };
}
