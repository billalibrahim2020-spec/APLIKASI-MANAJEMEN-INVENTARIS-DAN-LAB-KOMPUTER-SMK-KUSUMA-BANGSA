export type LabId = 'lab1' | 'lab2' | 'lab3' | 'lab4' | 'lab5';

export type ComponentId =
  | 'cpu'
  | 'monitor'
  | 'mouse'
  | 'keyboard'
  | 'pwr_monitor'
  | 'pwr_pc'
  | 'vga';

export type ConditionValue =
  | 'Baik'
  | 'Rusak'
  | 'Tidak Ada / Hilang'
  | 'Perbaikan'
  | 'Dipindah';

export type AssetCondition =
  | 'Baik'
  | 'Rusak Ringan'
  | 'Rusak Berat'
  | 'Dalam Perbaikan'
  | 'Tidak Dapat Digunakan';

export type ItemLoanStatus =
  | 'Menunggu Persetujuan'
  | 'Dipinjam'
  | 'Sudah Dikembalikan'
  | 'Terlambat Dikembalikan'
  | 'Dibatalkan';

export type LabLoanStatus =
  | 'Sudah Dipesan'
  | 'Sedang Digunakan'
  | 'Selesai Digunakan'
  | 'Dibatalkan'
  | 'Ditolak';

export type LabAvailabilityStatus = 'Tersedia' | 'Tidak Dapat Digunakan';

export type SessionStatus = 'Belum Diperiksa' | 'Sedang Diperiksa' | 'Selesai';

export type SemesterType = 'Ganjil' | 'Genap';

export type ViewId =
  | 'dashboard'
  | 'inventory'
  | 'school-inventory'
  | 'inventory-history'
  | 'item-conditions'
  | 'inspection'
  | 'schedule'
  | 'item-loans'
  | 'lab-loans'
  | 'loan-history'
  | 'report-inventory'
  | 'report-item-loans'
  | 'report-lab-loans'
  | 'reports'
  | 'print-export'
  | 'settings-labs'
  | 'settings-categories'
  | 'settings-locations'
  | 'settings-app'
  | 'backup'
  | 'saran-pengguna';

export type UserRole = 'Admin' | 'Petugas Lab' | 'Viewer';

export interface AppUserAccount {
  id: string;
  username: string;
  password: string;
  fullName: string;
  role: UserRole;
  active: boolean;
}

export interface LabConfig {
  id: LabId;
  name: string;
  shortName: string;
  baseCount: number;
  count: number;
  defaultDay: number;
  status: LabAvailabilityStatus;
}

export interface ComponentConfig {
  id: ComponentId;
  label: string;
  short: string;
}

export interface ConditionConfig {
  value: ConditionValue;
  label: string;
  badgeClass: string;
  activeClass: string;
}

export type LabDeviceStatus =
  | 'Aktif'
  | 'Tidak Aktif'
  | 'Dipindahkan'
  | 'Dihapus dari inventaris';

export type DeviceCheckResult =
  | 'Belum Diperiksa'
  | 'Baik'
  | 'Rusak Ringan'
  | 'Rusak Berat';

export interface PCUnit {
  pcNumber: string;
  index: number;
  unitId?: string;
  inventoryCode?: string;
  deviceType?: string;
  unitStatus?: LabDeviceStatus;
  overallCondition?: DeviceCheckResult;
  inspected?: boolean;
  components: Record<ComponentId, ConditionValue>;
  note: string;
}

export interface ExtraDeviceCheck {
  unitId: string;
  inventoryCode: string;
  deviceName: string;
  deviceType: string;
  unitStatus: LabDeviceStatus;
  condition: DeviceCheckResult;
  note: string;
}

export interface InspectionSession {
  sessionKey: string;
  date: string;
  dayName: string;
  semester: SemesterType;
  labId: LabId;
  labName: string;
  labShortName: string;
  pcCount: number;
  officer: string;
  generalNotes: string;
  status: SessionStatus;
  updatedAt: string;
  pcs: PCUnit[];
  extraDevices?: ExtraDeviceCheck[];
}

export type InventoryDeviceType =
  | 'PC'
  | 'Mouse'
  | 'Keyboard'
  | 'Monitor'
  | 'CPU'
  | 'Headset'
  | 'Webcam'
  | 'UPS'
  | 'Printer'
  | 'Proyektor'
  | 'Speaker'
  | 'Kabel Power PC'
  | 'Kabel Power Monitor'
  | 'Kabel VGA / HDMI'
  | 'Perangkat lainnya'
  | (string & {});

export interface InventoryLog {
  id: string;
  category: 'Unit PC Baru' | 'Perangkat Tambahan';
  deviceType: InventoryDeviceType | string;
  labId: LabId;
  labShortName: string;
  qty: number;
  startIndex?: number;
  endIndex?: number;
  detailRange: string;
  date: string;
  specs: string;
  officer: string;
  createdAt: string;
}

export interface SchoolInventoryItem {
  id: string;
  code: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  serialNumber?: string;
  qty: number;
  unit: string;
  purchaseDate: string;
  fundingSource: string;
  purchasePrice?: number;
  location: string;
  condition: AssetCondition;
  photoDataUrl?: string;
  notes: string;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type InventorySourceType = 'Laboratorium Komputer' | 'Inventaris Umum Sekolah';

export interface UnifiedSchoolInventoryItem extends SchoolInventoryItem {
  sourceType: InventorySourceType;
  isLabSynced: boolean;
  labId?: LabId;
  deviceType?: string;
  unitStatus?: LabDeviceStatus;
  isArchived?: boolean;
  specs?: string;
}

export interface LabDeviceUnit {
  id: string;
  code: string;
  unitNumber: number;
  name: string;
  deviceType: InventoryDeviceType | string;
  labId: LabId;
  brand: string;
  model: string;
  specs: string;
  serialNumber?: string;
  condition: AssetCondition;
  unitStatus?: LabDeviceStatus;
  purchaseDate?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type InventoryTransactionType =
  | 'Penyesuaian Langsung'
  | 'Barang Masuk'
  | 'Barang Keluar'
  | 'Penambahan Barang'
  | 'Pengurangan Barang'
  | 'Mutasi Antar-Lokasi'
  | 'Penghapusan Unit';

export interface InventoryQuantityChangeLog {
  id: string;
  targetScope: 'Lab Komputer' | 'Inventaris Sekolah';
  itemId: string;
  itemCode: string;
  itemName: string;
  transactionType: InventoryTransactionType;
  location: string;
  targetLocation?: string;
  previousQty: number;
  deltaQty: number;
  finalQty: number;
  changeDate: string;
  reason: string;
  officer: string;
  createdAt: string;
}

export interface InventoryChangeLog {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  action: 'Tambah' | 'Edit' | 'Hapus' | 'Perubahan Kondisi' | 'Peminjaman' | 'Pengembalian';
  previousCondition?: AssetCondition;
  newCondition?: AssetCondition;
  location: string;
  officer: string;
  notes: string;
  changedAt: string;
}

export interface ItemLoan {
  id: string;
  transactionNo: string;
  borrowerName: string;
  borrowerIdNo?: string;
  borrowerRole: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  borrowDate: string;
  plannedReturnDate: string;
  actualReturnDate?: string;
  purpose: string;
  conditionBefore: AssetCondition;
  conditionAfter?: AssetCondition;
  damageNote?: string;
  servedBy: string;
  receivedBy?: string;
  notes: string;
  returnNotes?: string;
  status: ItemLoanStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LabLoan {
  id: string;
  bookingNo: string;
  borrowerName: string;
  borrowerIdNo?: string;
  borrowerRole: string;
  labId: LabId;
  labName: string;
  useDate: string;
  startTime: string;
  endTime: string;
  participantCount: number;
  subjectOrActivity: string;
  purpose: string;
  approvedBy: string;
  notes: string;
  status: LabLoanStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolSettings {
  schoolName: string;
  schoolSubtitle: string;
  principalName: string;
  principalNip: string;
  labHeadName: string;
}

export interface AppData {
  sessions: Record<string, InspectionSession>;
  labCounts: Record<LabId, number>;
  labStatuses: Record<LabId, LabAvailabilityStatus>;
  labNames: Record<LabId, string>;
  labUnits: LabDeviceUnit[];
  inventoryLogs: InventoryLog[];
  schoolInventory: SchoolInventoryItem[];
  inventoryHistory: InventoryChangeLog[];
  quantityChangeLogs: InventoryQuantityChangeLog[];
  categories: string[];
  locations: string[];
  labDeviceTypes: string[];
  itemLoans: ItemLoan[];
  labLoans: LabLoan[];
  schoolSettings: SchoolSettings;
  userAccounts: AppUserAccount[];
}

export interface StaffInviteRecord {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  invitedBy: string;
}

export interface StaffAccountRecord {
  uid: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  createdBy: string;
}

export interface AuthSession {
  loggedIn: boolean;
  username: string;
  officerName: string;
  role: UserRole;
  loginTime: string;
  uid?: string;
  email?: string;
  isCloudAuth?: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ConfirmModalConfig {
  isOpen: boolean;
  title: string;
  subtitle: string;
  message: string;
  confirmText: string;
  isDanger?: boolean;
  onConfirm?: () => void;
}

export interface UniversalPrintDocument {
  title: string;
  subtitle?: string;
  orientation: 'portrait' | 'landscape';
  periodLabel?: string;
  columns: string[];
  rows: (string | number)[][];
  summaryPairs?: { label: string; value: string | number }[];
  includePrincipalSignature?: boolean;
  signatureMode?: 'two' | 'three';
  officerName: string;
}

export type UserSuggestionLabLabel = 'Lab 1' | 'Lab 2' | 'Lab 3' | 'Lab 4' | 'Lab 5';

export type UserSuggestionStatus =
  | 'Menunggu Pemeriksaan'
  | 'Sedang Diperiksa'
  | 'Dalam Perbaikan'
  | 'Selesai Diperbaiki'
  | 'Tidak Dapat Diperbaiki'
  | 'Laporan Ditolak';

export interface SuggestionHistoryEntry {
  statusSebelumnya: UserSuggestionStatus;
  statusBaru: UserSuggestionStatus;
  catatanPemeriksaan: string;
  tindakanPerbaikan: string;
  namaAdmin: string;
  tanggalTindakLanjut: string;
}

export interface UserSuggestionReport {
  id: string;
  nomorLaporan: string;
  namaPengguna: string;
  laboratorium: UserSuggestionLabLabel;
  nomorPerangkat: string;
  catatanKerusakan: string;
  tanggalLaporan: string;
  status: UserSuggestionStatus;
  catatanPemeriksaan: string;
  tindakanPerbaikan: string;
  namaAdmin: string;
  tanggalTindakLanjut: string;
  riwayatPenanganan: SuggestionHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicLabDeviceOption {
  code: string;
  name: string;
  deviceType: string;
  labId: LabId;
}

export interface PublicLabCatalogData {
  id: 'lab_devices';
  schoolName: string;
  lab1: PublicLabDeviceOption[];
  lab2: PublicLabDeviceOption[];
  lab3: PublicLabDeviceOption[];
  lab4: PublicLabDeviceOption[];
  lab5: PublicLabDeviceOption[];
}

