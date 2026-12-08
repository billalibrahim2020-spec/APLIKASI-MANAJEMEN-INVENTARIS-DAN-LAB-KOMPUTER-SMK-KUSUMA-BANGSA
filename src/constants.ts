import {
  AppUserAccount,
  AssetCondition,
  ComponentConfig,
  ConditionConfig,
  DeviceCheckResult,
  InventoryDeviceType,
  ItemLoanStatus,
  LabAvailabilityStatus,
  LabConfig,
  LabDeviceStatus,
  LabId,
  LabLoanStatus,
  SchoolSettings,
  ViewId,
} from './types';

export const STORAGE_KEY = 'sistem_labkom_data_v1';
export const AUTH_KEY = 'sistem_labkom_auth_v1';
export const MIGRATION_DONE_KEY = 'sistem_labkom_migrated_v1';

export const DEFAULT_LAB_COUNTS: Record<LabId, number> = {
  lab1: 20,
  lab2: 20,
  lab3: 23,
  lab4: 29,
  lab5: 14,
};

export const DEFAULT_LAB_STATUSES: Record<LabId, LabAvailabilityStatus> = {
  lab1: 'Tersedia',
  lab2: 'Tersedia',
  lab3: 'Tersedia',
  lab4: 'Tersedia',
  lab5: 'Tersedia',
};

export const DEFAULT_LAB_NAMES: Record<LabId, string> = {
  lab1: 'Lab Komputer 1',
  lab2: 'Lab Komputer 2',
  lab3: 'Lab Komputer 3',
  lab4: 'Lab Komputer 4',
  lab5: 'Lab Komputer 5',
};

export const DEFAULT_LABS: LabConfig[] = [
  { id: 'lab1', name: 'Lab Komputer 1', shortName: 'Lab Komputer 1', baseCount: 20, count: 20, defaultDay: 1, status: 'Tersedia' },
  { id: 'lab2', name: 'Lab Komputer 2', shortName: 'Lab Komputer 2', baseCount: 20, count: 20, defaultDay: 2, status: 'Tersedia' },
  { id: 'lab3', name: 'Lab Komputer 3', shortName: 'Lab Komputer 3', baseCount: 23, count: 23, defaultDay: 3, status: 'Tersedia' },
  { id: 'lab4', name: 'Lab Komputer 4', shortName: 'Lab Komputer 4', baseCount: 29, count: 29, defaultDay: 4, status: 'Tersedia' },
  { id: 'lab5', name: 'Lab Komputer 5', shortName: 'Lab Komputer 5', baseCount: 14, count: 14, defaultDay: 5, status: 'Tersedia' },
];

export const DEFAULT_CATEGORIES: string[] = [
  'Komputer PC',
  'Monitor',
  'Keyboard',
  'Mouse',
  'Proyektor',
  'Printer',
  'Scanner',
  'Webcam',
  'Laptop',
  'Pointer',
  'UPS',
  'Speaker',
  'Router dan perangkat jaringan',
  'Perangkat elektronik lainnya',
  'Meja dan kursi',
  'Perabot sekolah',
  'Peralatan kantor',
  'Barang lainnya',
];

export const DEFAULT_LOCATIONS: string[] = [
  'Lab Komputer 1',
  'Lab Komputer 2',
  'Lab Komputer 3',
  'Lab Komputer 4',
  'Lab Komputer 5',
  'Ruang Guru',
  'Ruang TU',
  'Ruang Kepala Sekolah',
  'Ruang Kelas',
  'Gudang',
  'Ruangan lainnya',
];

export const ASSET_CONDITIONS: AssetCondition[] = [
  'Baik',
  'Rusak Ringan',
  'Rusak Berat',
  'Dalam Perbaikan',
  'Tidak Dapat Digunakan',
];

export const ITEM_LOAN_STATUSES: ItemLoanStatus[] = [
  'Menunggu Persetujuan',
  'Dipinjam',
  'Sudah Dikembalikan',
  'Terlambat Dikembalikan',
  'Dibatalkan',
];

export const LAB_LOAN_STATUSES: LabLoanStatus[] = [
  'Sudah Dipesan',
  'Sedang Digunakan',
  'Selesai Digunakan',
  'Dibatalkan',
  'Ditolak',
];

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'SMK Kusuma Bangsa',
  schoolSubtitle: 'Sistem Manajemen Inventaris & Laboratorium Komputer',
  principalName: 'Kepala SMK Kusuma Bangsa',
  principalNip: '-',
  labHeadName: 'Kepala Laboratorium Komputer',
};

export const DEFAULT_USER_ACCOUNTS: AppUserAccount[] = [
  {
    id: 'usr_admin',
    username: 'labkom',
    password: '',
    fullName: 'Petugas Labkom',
    role: 'Admin',
    active: true,
  },
];

export const COMPONENTS: ComponentConfig[] = [
  { id: 'cpu', label: 'PC / CPU', short: 'CPU' },
  { id: 'monitor', label: 'Monitor', short: 'Monitor' },
  { id: 'mouse', label: 'Mouse', short: 'Mouse' },
  { id: 'keyboard', label: 'Keyboard', short: 'Keyboard' },
  { id: 'pwr_monitor', label: 'Kabel Power Monitor', short: 'Kbl Pwr Mon' },
  { id: 'pwr_pc', label: 'Kabel Power PC', short: 'Kbl Pwr PC' },
  { id: 'vga', label: 'Kabel VGA / Display', short: 'Kabel VGA' },
];

export const CONDITIONS: ConditionConfig[] = [
  {
    value: 'Baik',
    label: 'Baik',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
  },
  {
    value: 'Rusak',
    label: 'Rusak',
    badgeClass: 'bg-red-100 text-red-800 border-red-300',
    activeClass: 'bg-red-600 text-white border-red-600 shadow-xs',
  },
  {
    value: 'Tidak Ada / Hilang',
    label: 'Hilang',
    badgeClass: 'bg-slate-200 text-slate-800 border-slate-400',
    activeClass: 'bg-slate-800 text-white border-slate-800 shadow-xs',
  },
  {
    value: 'Perbaikan',
    label: 'Perbaikan',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs',
  },
  {
    value: 'Dipindah',
    label: 'Dipindah',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    activeClass: 'bg-blue-600 text-white border-blue-600 shadow-xs',
  },
];

export const LAB_DEVICE_STATUSES: LabDeviceStatus[] = [
  'Aktif',
  'Tidak Aktif',
  'Dipindahkan',
  'Dihapus dari inventaris',
];

export const DEVICE_CHECK_RESULTS: DeviceCheckResult[] = [
  'Belum Diperiksa',
  'Baik',
  'Rusak Ringan',
  'Rusak Berat',
];

export const DEFAULT_LAB_DEVICE_TYPES: string[] = [
  'PC',
  'Monitor',
  'Keyboard',
  'Mouse',
  'CPU',
  'Headset',
  'Webcam',
  'UPS',
  'Printer',
  'Proyektor',
  'Speaker',
  'Kabel Power PC',
  'Kabel Power Monitor',
  'Kabel VGA / HDMI',
  'Perangkat lainnya',
];

export const INVENTORY_DEVICE_TYPES: { value: InventoryDeviceType; label: string }[] = [
  { value: 'PC', label: 'PC (Unit Komputer / Workstation)' },
  { value: 'Monitor', label: 'Monitor' },
  { value: 'Keyboard', label: 'Keyboard' },
  { value: 'Mouse', label: 'Mouse' },
  { value: 'CPU', label: 'CPU' },
  { value: 'Headset', label: 'Headset' },
  { value: 'Webcam', label: 'Webcam' },
  { value: 'UPS', label: 'UPS' },
  { value: 'Printer', label: 'Printer' },
  { value: 'Proyektor', label: 'Proyektor' },
  { value: 'Speaker', label: 'Speaker' },
  { value: 'Kabel Power PC', label: 'Kabel Power PC' },
  { value: 'Kabel Power Monitor', label: 'Kabel Power Monitor' },
  { value: 'Kabel VGA / HDMI', label: 'Kabel VGA / HDMI' },
  { value: 'Perangkat lainnya', label: 'Perangkat lainnya' },
];

export const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const VIEW_META: Record<ViewId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Utama',
    subtitle: 'Ringkasan inventaris sekolah, laboratorium komputer, peminjaman, dan jadwal penggunaan lab',
  },
  inventory: {
    title: 'Inventaris Lab Komputer',
    subtitle: 'Kelola kapasitas unit PC dan stok perangkat cadangan pada 5 laboratorium komputer',
  },
  'school-inventory': {
    title: 'Inventaris Sekolah',
    subtitle: 'Pendataan seluruh aset, perangkat elektronik, dan perlengkapan SMK Kusuma Bangsa',
  },
  'inventory-history': {
    title: 'Riwayat Perubahan Inventaris',
    subtitle: 'Log permanen penyesuaian jumlah, barang masuk/keluar, dan mutasi antar-lokasi',
  },
  'item-conditions': {
    title: 'Data Kondisi Barang',
    subtitle: 'Pemantauan status kondisi aset dan riwayat perubahan kondisi barang sekolah',
  },
  inspection: {
    title: 'Pemeriksaan Laboratorium',
    subtitle: 'Kelola perangkat lab, cek 7 komponen PC & perangkat pendukung, serta cetak laporan resmi',
  },
  schedule: {
    title: 'Jadwal Pemeriksaan Lab',
    subtitle: 'Jadwal rutin pemeriksaan perangkat keras Senin – Jumat per laboratorium',
  },
  'item-loans': {
    title: 'Peminjaman Barang',
    subtitle: 'Transaksi peminjaman, persetujuan, pengembalian, dan kontrol stok aset sekolah',
  },
  'lab-loans': {
    title: 'Peminjaman Lab Komputer',
    subtitle: 'Reservasi, kalender jadwal, dan pengendalian bentrok jam penggunaan 5 lab komputer',
  },
  'loan-history': {
    title: 'Riwayat Peminjaman',
    subtitle: 'Arsip terpadu seluruh transaksi peminjaman barang dan peminjaman laboratorium',
  },
  'report-inventory': {
    title: 'Laporan Inventaris',
    subtitle: 'Rekapitulasi aset sekolah & laboratorium berdasarkan kategori, lokasi, dan kondisi',
  },
  'report-item-loans': {
    title: 'Laporan Peminjaman Barang',
    subtitle: 'Analisis transaksi peminjaman aset sekolah dengan filter periode & status',
  },
  'report-lab-loans': {
    title: 'Laporan Peminjaman Lab',
    subtitle: 'Rekapitulasi jadwal dan penggunaan 5 laboratorium komputer SMK Kusuma Bangsa',
  },
  reports: {
    title: 'Hasil Pemeriksaan Lab',
    subtitle: 'Analisis riwayat pemeriksaan labkom, daftar perangkat rusak, dan komponen hilang',
  },
  'print-export': {
    title: 'Cetak & Ekspor Pemeriksaan',
    subtitle: 'Cetak dokumen A4 pemeriksaan lab atau checklist manual ke PDF / Excel',
  },
  'settings-labs': {
    title: 'Data Laboratorium',
    subtitle: 'Atur nama, kapasitas jumlah komputer, dan status operasional 5 laboratorium',
  },
  'settings-categories': {
    title: 'Kategori Barang',
    subtitle: 'Kelola daftar kategori aset untuk pengelompokan inventaris sekolah',
  },
  'settings-locations': {
    title: 'Lokasi Barang',
    subtitle: 'Kelola daftar ruangan dan lokasi penempatan aset SMK Kusuma Bangsa',
  },
  'settings-app': {
    title: 'Pengaturan Aplikasi',
    subtitle: 'Identitas sekolah, pejabat penandatangan laporan, hak akses pengguna, dan backup data',
  },
  backup: {
    title: 'Backup & Restore Data',
    subtitle: 'Cadangkan database seluruh modul ke JSON, isi data contoh, atau reset database',
  },
  'saran-pengguna': {
    title: 'Saran Pengguna',
    subtitle: 'Laporan kerusakan perangkat, kendala laboratorium, dan riwayat tindak lanjut admin',
  },
};

export const SARAN_LAB_OPTIONS: { labLabel: 'Lab 1' | 'Lab 2' | 'Lab 3' | 'Lab 4' | 'Lab 5'; labId: LabId; displayName: string }[] = [
  { labLabel: 'Lab 1', labId: 'lab1', displayName: 'Lab 1 — Lab Komputer 1' },
  { labLabel: 'Lab 2', labId: 'lab2', displayName: 'Lab 2 — Lab Komputer 2' },
  { labLabel: 'Lab 3', labId: 'lab3', displayName: 'Lab 3 — Lab Komputer 3' },
  { labLabel: 'Lab 4', labId: 'lab4', displayName: 'Lab 4 — Lab Komputer 4' },
  { labLabel: 'Lab 5', labId: 'lab5', displayName: 'Lab 5 — Lab Komputer 5' },
];

export const SARAN_STATUS_OPTIONS = [
  'Menunggu Pemeriksaan',
  'Sedang Diperiksa',
  'Dalam Perbaikan',
  'Selesai Diperbaiki',
  'Tidak Dapat Diperbaiki',
  'Laporan Ditolak',
] as const;

