import {
  Activity,
  BookOpenCheck,
  Boxes,
  Building2,
  CalendarDays,
  ClipboardCheck,
  DatabaseBackup,
  FileBarChart2,
  FileSpreadsheet,
  FolderKanban,
  History,
  Laptop,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  MonitorCheck,
  Printer,
  Server,
  Settings,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { VIEW_META } from '../constants';
import { UserRole, ViewId } from '../types';

interface NavigationShellProps {
  activeView: ViewId;
  schoolName: string;
  totalPCs: number;
  officerName: string;
  userRole: UserRole;
  mobileMenuOpen: boolean;
  pendingSuggestionsCount?: number;
  onToggleMobileMenu: (open: boolean) => void;
  onNavigate: (view: ViewId) => void;
  onChangeOfficer: () => void;
  onLogout: () => void;
}

interface NavGroup {
  heading: string;
  items: { id: ViewId; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[];
}

const SIDEBAR_GROUPS: NavGroup[] = [
  {
    heading: '1. DASHBOARD',
    items: [
      { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard },
      { id: 'saran-pengguna', label: 'Saran Pengguna', icon: MessageSquareWarning, adminOnly: true },
    ],
  },
  {
    heading: '2. INVENTARIS',
    items: [
      { id: 'inventory', label: 'Inventaris Lab Komputer', icon: Server },
      { id: 'school-inventory', label: 'Inventaris Sekolah', icon: Boxes },
      { id: 'inventory-history', label: 'Riwayat Perubahan Inventaris', icon: History },
      { id: 'item-conditions', label: 'Data Kondisi Barang', icon: Activity },
      { id: 'inspection', label: 'Pemeriksaan Lab', icon: ClipboardCheck },
      { id: 'schedule', label: 'Jadwal Pemeriksaan', icon: CalendarDays },
    ],
  },
  {
    heading: '3. PEMINJAMAN',
    items: [
      { id: 'item-loans', label: 'Peminjaman Barang', icon: BookOpenCheck },
      { id: 'lab-loans', label: 'Peminjaman Lab Komputer', icon: Laptop },
      { id: 'loan-history', label: 'Riwayat Peminjaman', icon: History },
    ],
  },
  {
    heading: '4. LAPORAN',
    items: [
      { id: 'report-inventory', label: 'Laporan Inventaris', icon: FileBarChart2 },
      { id: 'report-item-loans', label: 'Laporan Peminjaman Barang', icon: FileSpreadsheet },
      { id: 'report-lab-loans', label: 'Laporan Peminjaman Lab', icon: FileBarChart2 },
      { id: 'reports', label: 'Hasil Pemeriksaan Lab', icon: ClipboardCheck },
      { id: 'print-export', label: 'Cetak & Ekspor Labkom', icon: Printer },
    ],
  },
  {
    heading: '5. PENGATURAN',
    items: [
      { id: 'settings-labs', label: 'Data Laboratorium', icon: Building2 },
      { id: 'settings-categories', label: 'Kategori Barang', icon: FolderKanban },
      { id: 'settings-locations', label: 'Lokasi Barang', icon: MapPin },
      { id: 'settings-app', label: 'Pengaturan Aplikasi', icon: Settings },
      { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
    ],
  },
];

const MOBILE_TABS: { id: ViewId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'school-inventory', label: 'Aset', icon: Boxes },
  { id: 'item-loans', label: 'Pinjam', icon: BookOpenCheck },
  { id: 'lab-loans', label: 'Pinjam Lab', icon: Laptop },
  { id: 'inspection', label: 'Periksa', icon: ClipboardCheck },
  { id: 'report-inventory', label: 'Laporan', icon: FileBarChart2 },
];

export function NavigationShell({
  activeView,
  schoolName,
  totalPCs,
  officerName,
  userRole,
  mobileMenuOpen,
  pendingSuggestionsCount = 0,
  onToggleMobileMenu,
  onNavigate,
  onChangeOfficer,
  onLogout,
}: NavigationShellProps) {
  const activeMeta = VIEW_META[activeView];

  return (
    <>
      {/* Mobile Header */}
      <header className="no-print lg:hidden sticky top-0 z-30 bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onToggleMobileMenu(true)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition shrink-0"
            aria-label="Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-bold text-sm leading-tight tracking-tight truncate">
              {schoolName}
            </h1>
            <p className="text-[11px] text-blue-300 truncate">{activeMeta.title}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs bg-slate-800 px-2.5 py-1 rounded-lg text-slate-200 border border-slate-700">
            <UserCheck className="w-3.5 h-3.5 text-blue-400" />
            <span className="max-w-[120px] truncate">{officerName}</span>
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition"
            title="Keluar"
            aria-label="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          onClick={() => onToggleMobileMenu(false)}
          className="no-print fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-72 bg-slate-900 text-slate-100 flex flex-col justify-between transition-transform duration-200 border-r border-slate-800 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex-1 overflow-y-auto">
          {/* Sidebar Brand */}
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30 shrink-0">
                <MonitorCheck className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <span className="block font-extrabold text-sm tracking-tight text-white leading-tight truncate">
                  {schoolName}
                </span>
                <span className="block text-[11px] text-slate-400 font-medium tabular-nums">
                  5 Lab · {totalPCs} Unit PC
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleMobileMenu(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Active Officer Profile Box */}
          <div className="px-4 pt-4">
            <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/80">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-blue-400">
                  {userRole} · Petugas Aktif
                </span>
                <button
                  type="button"
                  onClick={onChangeOfficer}
                  className="text-[11px] text-slate-300 hover:text-white underline"
                >
                  Ubah
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-900/80 text-blue-300 flex items-center justify-center font-bold text-xs shrink-0">
                  <User className="w-3.5 h-3.5" />
                </div>
                <p className="text-xs font-semibold text-white truncate">{officerName}</p>
              </div>
            </div>
          </div>

          {/* 5 Section Navigation Menu */}
          <nav className="p-4 space-y-4">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="px-3 text-[10px] font-bold tracking-wider text-slate-500">
                  {group.heading}
                </p>
                {group.items
                  .filter((item) => !item.adminOnly || userRole === 'Admin')
                  .map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    const showBadge = item.id === 'saran-pengguna' && pendingSuggestionsCount > 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs transition text-left whitespace-nowrap ${
                          isActive
                            ? 'font-semibold bg-blue-700 text-white shadow-md shadow-blue-950/50'
                            : 'font-medium text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate flex-1">{item.label}</span>
                        {showBadge && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-extrabold text-[10px] tabular-nums">
                            {pendingSuggestionsCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold transition whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar / Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex items-center justify-around py-1.5 px-1 shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-lg text-[10px] transition ${
                isActive
                  ? 'font-bold text-blue-700 bg-blue-50'
                  : 'font-medium text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
