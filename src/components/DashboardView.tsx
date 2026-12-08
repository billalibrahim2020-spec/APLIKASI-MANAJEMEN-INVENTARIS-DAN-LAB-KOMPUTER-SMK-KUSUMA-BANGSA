import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import {
  AlertTriangle,
  ArrowRightCircle,
  BookOpenCheck,
  Boxes,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Laptop,
  Loader,
  MessageSquareWarning,
  Monitor,
  PackageCheck,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { ASSET_CONDITIONS, COMPONENTS, ITEM_LOAN_STATUSES } from '../constants';
import {
  AppData,
  LabConfig,
  LabId,
  UniversalPrintDocument,
  UserSuggestionReport,
  ViewId,
} from '../types';
import { detectSemester, formatIndoDateFull, getNextWorkdayInfo, getTodayISO } from '../utils/dateUtils';
import { buildUnifiedSchoolInventory } from '../utils/inventoryIntegration';
import { exportGenericExcel, getLatestSessionForLab, getTotalSystemPCs } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend
);

interface DashboardViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  isAdmin?: boolean;
  userSuggestions?: UserSuggestionReport[];
  onNavigate: (view: ViewId) => void;
  onOpenLabInspection: (labId: LabId, dateStr: string) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function DashboardView({
  appData,
  labs,
  activeOfficer,
  isAdmin = false,
  userSuggestions = [],
  onNavigate,
  onOpenLabInspection,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: DashboardViewProps) {
  const condCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const catCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const locCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const itemLoanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const labLoanCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const todayISO = getTodayISO();
  const nextWork = getNextWorkdayInfo(labs);
  const grandTotalPC = getTotalSystemPCs(labs);
  const grandTotalComp = grandTotalPC * 7;

  const unifiedInventory = useMemo(
    () => buildUnifiedSchoolInventory(appData, labs, { includeArchived: false }),
    [appData, labs]
  );

  const stats = useMemo(() => {
    // Unified School Inventory totals (without double-counting lab units)
    let totalSchoolUnits = 0;
    let generalUnits = 0;
    let labAssetUnits = 0;
    let schoolGood = 0;
    let schoolBroken = 0;
    let schoolRepair = 0;

    unifiedInventory.forEach((item) => {
      const q = Number(item.qty) || 0;
      totalSchoolUnits += q;
      if (item.isLabSynced) labAssetUnits += q;
      else generalUnits += q;
      if (item.condition === 'Baik') schoolGood += q;
      else if (item.condition === 'Dalam Perbaikan') schoolRepair += q;
      else schoolBroken += q;
    });

    // Latest lab inspection component stats
    let labGood = 0;
    let labBroken = 0;
    let labRepair = 0;
    labs.forEach((lab) => {
      const latest = getLatestSessionForLab(appData.sessions, lab.id);
      if (!latest) return;
      latest.pcs.forEach((pc) => {
        Object.values(pc.components).forEach((v) => {
          if (v === 'Baik') labGood++;
          else if (v === 'Perbaikan') labRepair++;
          else labBroken++;
        });
      });
    });

    // Item loans stats
    const activeItemLoans = appData.itemLoans.filter(
      (l) =>
        l.status === 'Dipinjam' ||
        l.status === 'Terlambat Dikembalikan' ||
        l.status === 'Menunggu Persetujuan'
    );
    const borrowedQty = appData.itemLoans
      .filter((l) => l.status === 'Dipinjam' || l.status === 'Terlambat Dikembalikan')
      .reduce((s, l) => s + (Number(l.qty) || 0), 0);

    // Lab loans stats
    const totalLabLoans = appData.labLoans.length;
    const labsInUseSet = new Set(
      appData.labLoans
        .filter((b) => b.useDate === todayISO && b.status === 'Sedang Digunakan')
        .map((b) => b.labId)
    );
    const labsInUseCount = labsInUseSet.size;
    const labsAvailableCount = labs.filter(
      (l) => l.status === 'Tersedia' && !labsInUseSet.has(l.id)
    ).length;

    return {
      totalSchoolUnits,
      totalSchoolTypes: unifiedInventory.length,
      generalUnits,
      labAssetUnits,
      totalGood: schoolGood,
      schoolGood,
      labGood,
      totalBroken: schoolBroken,
      labBroken,
      totalRepair: schoolRepair,
      labRepair,
      borrowedQty,
      activeItemLoansCount: activeItemLoans.length,
      totalLabLoans,
      labsInUseCount,
      labsAvailableCount,
    };
  }, [appData.itemLoans, appData.labLoans, appData.sessions, labs, todayISO, unifiedInventory]);

  // Frequent Lab Issues
  const frequentIssues = useMemo(() => {
    const allSessions = Object.values(appData.sessions);
    if (allSessions.length === 0) return null;

    const counts: Record<string, { label: string; count: number }> = {};
    COMPONENTS.forEach((c) => {
      counts[c.id] = { label: c.label, count: 0 };
    });
    allSessions.forEach((sess) => {
      sess.pcs.forEach((pc) => {
        COMPONENTS.forEach((c) => {
          const val = pc.components[c.id];
          if (val && val !== 'Baik') counts[c.id].count++;
        });
      });
    });
    return Object.values(counts).sort((a, b) => b.count - a.count);
  }, [appData.sessions]);

  const saranStats = useMemo(() => {
    const total = userSuggestions.length;
    const waiting = userSuggestions.filter((r) => r.status === 'Menunggu Pemeriksaan').length;
    const inProgress = userSuggestions.filter(
      (r) => r.status === 'Sedang Diperiksa' || r.status === 'Dalam Perbaikan'
    ).length;
    const resolved = userSuggestions.filter((r) => r.status === 'Selesai Diperbaiki').length;
    return { total, waiting, inProgress, resolved };
  }, [userSuggestions]);

  // Render 5 Charts
  useEffect(() => {
    const instances: Chart[] = [];

    // 1. Kondisi Barang (Unified School Inventory)
    if (condCanvasRef.current) {
      const condData = ASSET_CONDITIONS.map((c) =>
        unifiedInventory
          .filter((i) => i.condition === c)
          .reduce((s, i) => s + i.qty, 0)
      );
      const hasData = condData.some((v) => v > 0);
      instances.push(
        new Chart(condCanvasRef.current, {
          type: 'doughnut',
          data: {
            labels: hasData ? ASSET_CONDITIONS : ['Belum Ada Data'],
            datasets: [
              {
                data: hasData ? condData : [1],
                backgroundColor: hasData
                  ? ['#10b981', '#f59e0b', '#ef4444', '#0284c7', '#475569']
                  : ['#e2e8f0'],
                borderWidth: 2,
                borderColor: '#ffffff',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '60%',
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
          },
        })
      );
    }

    // 2. Inventaris Berdasarkan Kategori
    if (catCanvasRef.current) {
      const catTotals: Record<string, number> = {};
      unifiedInventory.forEach((i) => {
        catTotals[i.category] = (catTotals[i.category] || 0) + i.qty;
      });
      const entries = Object.entries(catTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
      instances.push(
        new Chart(catCanvasRef.current, {
          type: 'bar',
          data: {
            labels: entries.length ? entries.map(([k]) => k) : ['Belum Ada Data'],
            datasets: [
              {
                label: 'Jumlah Unit',
                data: entries.length ? entries.map(([, v]) => v) : [0],
                backgroundColor: '#1d4ed8',
                borderRadius: 6,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { font: { size: 10 } } },
              y: { beginAtZero: true, ticks: { precision: 0 } },
            },
          },
        })
      );
    }

    // 3. Barang Berdasarkan Lokasi
    if (locCanvasRef.current) {
      const locTotals: Record<string, number> = {};
      unifiedInventory.forEach((i) => {
        locTotals[i.location] = (locTotals[i.location] || 0) + i.qty;
      });
      const entries = Object.entries(locTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
      instances.push(
        new Chart(locCanvasRef.current, {
          type: 'bar',
          data: {
            labels: entries.length ? entries.map(([k]) => k) : ['Belum Ada Data'],
            datasets: [
              {
                label: 'Jumlah Unit',
                data: entries.length ? entries.map(([, v]) => v) : [0],
                backgroundColor: '#0f766e',
                borderRadius: 6,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { font: { size: 10 } } },
              y: { beginAtZero: true, ticks: { precision: 0 } },
            },
          },
        })
      );
    }

    // 4. Statistik Peminjaman Barang
    if (itemLoanCanvasRef.current) {
      const loanCounts = ITEM_LOAN_STATUSES.map(
        (st) => appData.itemLoans.filter((l) => l.status === st).length
      );
      const hasLoans = loanCounts.some((v) => v > 0);
      instances.push(
        new Chart(itemLoanCanvasRef.current, {
          type: 'doughnut',
          data: {
            labels: hasLoans ? ITEM_LOAN_STATUSES : ['Belum Ada Transaksi'],
            datasets: [
              {
                data: hasLoans ? loanCounts : [1],
                backgroundColor: hasLoans
                  ? ['#64748b', '#2563eb', '#10b981', '#ef4444', '#cbd5e1']
                  : ['#e2e8f0'],
                borderWidth: 2,
                borderColor: '#ffffff',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '60%',
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
          },
        })
      );
    }

    // 5. Statistik Peminjaman Laboratorium
    if (labLoanCanvasRef.current) {
      const labels = labs.map((l) => l.name.replace('Lab Komputer ', 'Lab '));
      const bookedCounts = labs.map(
        (l) =>
          appData.labLoans.filter(
            (b) => b.labId === l.id && b.status !== 'Dibatalkan' && b.status !== 'Ditolak'
          ).length
      );
      instances.push(
        new Chart(labLoanCanvasRef.current, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              {
                label: 'Total Peminjaman Aktif / Selesai',
                data: bookedCounts,
                backgroundColor: '#1e3a8a',
                borderRadius: 6,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false } },
              y: { beginAtZero: true, ticks: { precision: 0 } },
            },
          },
        })
      );
    }

    return () => {
      instances.forEach((c) => c.destroy());
    };
  }, [appData.itemLoans, appData.labLoans, labs, unifiedInventory]);

  const buildDashboardPrintDoc = (): UniversalPrintDocument => {
    const columns = ['No', 'Indikator Statistik', 'Nilai', 'Keterangan'];
    const rows: (string | number)[][] = [
      [
        1,
        'Total Inventaris Sekolah (Terpadu)',
        `${stats.totalSchoolUnits} Unit`,
        `Umum Sekolah: ${stats.generalUnits} · Labkom: ${stats.labAssetUnits}`,
      ],
      [2, 'Total Inventaris Lab Komputer', `${grandTotalPC} Unit PC`, `${grandTotalComp} Total Komponen`],
      [
        3,
        'Total Barang Kondisi Baik',
        `${stats.totalGood} Unit`,
        `Aset Terpadu: ${stats.schoolGood} · Komponen Labkom: ${stats.labGood}`,
      ],
      [
        4,
        'Total Barang Rusak',
        `${stats.totalBroken} Unit`,
        `Komponen lab bermasalah: ${stats.labBroken}`,
      ],
      [
        5,
        'Total Barang Dalam Perbaikan',
        `${stats.totalRepair} Unit`,
        `Komponen lab dalam perbaikan: ${stats.labRepair}`,
      ],
      [6, 'Total Barang Sedang Dipinjam', `${stats.borrowedQty} Unit`, 'Pengurang stok tersedia'],
      [7, 'Total Transaksi Peminjaman Aktif', stats.activeItemLoansCount, 'Dipinjam / Menunggu / Terlambat'],
      [8, 'Total Peminjaman Lab', stats.totalLabLoans, 'Seluruh jadwal reservasi labkom'],
      [9, 'Jumlah Lab Sedang Digunakan', `${stats.labsInUseCount} Lab`, `Tanggal ${formatIndoDateFull(todayISO)}`],
      [10, 'Jumlah Lab Tersedia', `${stats.labsAvailableCount} Lab`, 'Siap digunakan hari ini'],
    ];

    return {
      title: 'RINGKASAN DASHBOARD MANAJEMEN INVENTARIS & LAB KOMPUTER',
      subtitle: `Rekapitulasi Status Aset, Kondisi Perangkat, Peminjaman, dan Penggunaan Lab`,
      orientation: 'portrait',
      periodLabel: formatIndoDateFull(todayISO),
      columns,
      rows,
      summaryPairs: [
        { label: 'Inventaris Sekolah', value: `${stats.totalSchoolUnits} Unit` },
        { label: 'Komputer Lab', value: `${grandTotalPC} PC` },
        { label: 'Peminjaman Aktif', value: stats.activeItemLoansCount },
        { label: 'Lab Tersedia', value: `${stats.labsAvailableCount} / 5` },
      ],
      officerName: activeOfficer,
    };
  };

  const handleExportExcel = () => {
    const doc = buildDashboardPrintDoc();
    exportGenericExcel(
      doc.title,
      appData.schoolSettings.schoolName,
      doc.columns,
      doc.rows,
      `Dashboard_Ringkasan_${todayISO}.xlsx`
    );
    onNotify('Ringkasan Dashboard berhasil diekspor ke Excel.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Banner + Report Actions */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-900 to-blue-800 rounded-2xl p-5 sm:p-6 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-blue-200 text-xs font-medium">
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {appData.schoolSettings.schoolName} · {formatIndoDateFull(todayISO)} · Semester{' '}
              {detectSemester(todayISO)}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight pt-1">
            Sistem Manajemen Inventaris &amp; Laboratorium Komputer
          </h3>
          <p className="text-xs sm:text-sm text-blue-100/90">
            Jadwal Pemeriksaan Berikutnya:{' '}
            <strong className="text-white underline decoration-blue-400">
              {nextWork.formatted} ({nextWork.recommendedLab})
            </strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('inspection')}
            className="px-4 py-2.5 rounded-xl bg-white text-blue-900 hover:bg-blue-50 font-semibold text-xs shadow transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Periksa Lab</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('item-loans')}
            className="px-4 py-2.5 rounded-xl bg-blue-700/70 hover:bg-blue-700 text-white border border-blue-400/30 font-semibold text-xs transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <BookOpenCheck className="w-4 h-4" />
            <span>Pinjam Barang</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('lab-loans')}
            className="px-4 py-2.5 rounded-xl bg-blue-700/70 hover:bg-blue-700 text-white border border-blue-400/30 font-semibold text-xs transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <Laptop className="w-4 h-4" />
            <span>Pinjam Lab</span>
          </button>
        </div>
      </div>

      {/* Admin Alert & Summary for Saran Pengguna */}
      {isAdmin && (
        <div
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            saranStats.waiting > 0
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                saranStats.waiting > 0
                  ? 'bg-amber-500 text-white'
                  : 'bg-blue-50 text-blue-700'
              }`}
            >
              <MessageSquareWarning className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-slate-900 text-sm">
                  Saran Pengguna &amp; Laporan Kerusakan Lab
                </h4>
                {saranStats.waiting > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[11px] font-bold tabular-nums">
                    {saranStats.waiting} Laporan Baru Menunggu
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                Total: <strong>{saranStats.total}</strong> · Menunggu Pemeriksaan:{' '}
                <strong className="text-amber-700">{saranStats.waiting}</strong> · Sedang
                Diproses: <strong className="text-sky-700">{saranStats.inProgress}</strong> ·
                Selesai: <strong className="text-emerald-700">{saranStats.resolved}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('saran-pengguna')}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-800 text-white text-xs font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowRightCircle className="w-4 h-4" />
            <span>
              {saranStats.waiting > 0 ? 'Tindak Lanjuti Sekarang' : 'Buka Saran Pengguna'}
            </span>
          </button>
        </div>
      )}

      {/* Dashboard Print / Export Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-700">
          Cetak atau Unduh Ringkasan Eksekutif Dashboard:
        </span>
        <ReportActionBar
          compact
          onPreview={() => onOpenPreview(buildDashboardPrintDoc(), handleExportExcel)}
          onPrint={() => onDirectPrint(buildDashboardPrintDoc())}
          onDownloadPdf={() => onDirectPrint(buildDashboardPrintDoc())}
          onExportExcel={handleExportExcel}
        />
      </div>

      {/* 10 Required Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Total Inventaris Sekolah</span>
            <Boxes className="w-4 h-4 text-blue-700 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalSchoolUnits}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Umum: {stats.generalUnits} · Labkom: {stats.labAssetUnits}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Inventaris Lab Komputer</span>
            <Monitor className="w-4 h-4 text-indigo-700 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {grandTotalPC} <span className="text-xs font-normal text-slate-500">PC</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {grandTotalComp} total komponen
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-emerald-700">Barang Kondisi Baik</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 tabular-nums">
            {stats.totalGood}
          </p>
          <p className="text-[11px] text-emerald-700 mt-1 tabular-nums">
            Aset: {stats.schoolGood} unit · Lab: {stats.labGood} komp
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-red-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-red-700">Total Barang Rusak</span>
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-red-600 tabular-nums">
            {stats.totalBroken}
          </p>
          <p className="text-[11px] text-red-600 mt-1">
            Rusak ringan / berat ({stats.labBroken} komp lab)
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-amber-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-amber-700">Dalam Perbaikan</span>
            <Wrench className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 tabular-nums">
            {stats.totalRepair}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Aset perbaikan ({stats.labRepair} komp lab)
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Barang Sedang Dipinjam</span>
            <PackageCheck className="w-4 h-4 text-sky-700 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.borrowedQty}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Unit di luar penyimpanan</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Peminjaman Aktif</span>
            <BookOpenCheck className="w-4 h-4 text-blue-700 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.activeItemLoansCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Transaksi berjalan</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Total Peminjaman Lab</span>
            <Laptop className="w-4 h-4 text-indigo-700 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalLabLoans}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Total jadwal tercatat</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Lab Sedang Digunakan</span>
            <Building2 className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 tabular-nums">
            {stats.labsInUseCount} <span className="text-xs font-normal text-slate-500">Lab</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Aktif hari ini</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-emerald-700">Lab Tersedia</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 tabular-nums">
            {stats.labsAvailableCount}{' '}
            <span className="text-xs font-normal text-slate-500">Lab</span>
          </p>
          <p className="text-[11px] text-emerald-700 mt-1">Siap digunakan</p>
        </div>
      </div>

      {/* 5 Required Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col">
          <h4 className="font-bold text-slate-900 text-sm mb-1">Kondisi Barang Sekolah</h4>
          <p className="text-xs text-slate-500 mb-3">Distribusi kondisi seluruh aset sekolah</p>
          <div className="relative h-56 flex-1">
            <canvas ref={condCanvasRef} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col">
          <h4 className="font-bold text-slate-900 text-sm mb-1">Inventaris per Kategori</h4>
          <p className="text-xs text-slate-500 mb-3">Jumlah unit berdasarkan kategori teratas</p>
          <div className="relative h-56 flex-1">
            <canvas ref={catCanvasRef} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col">
          <h4 className="font-bold text-slate-900 text-sm mb-1">Barang per Lokasi</h4>
          <p className="text-xs text-slate-500 mb-3">Sebaran aset di ruangan &amp; laboratorium</p>
          <div className="relative h-56 flex-1">
            <canvas ref={locCanvasRef} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col">
          <h4 className="font-bold text-slate-900 text-sm mb-1">Statistik Peminjaman Barang</h4>
          <p className="text-xs text-slate-500 mb-3">Status transaksi peminjaman aset sekolah</p>
          <div className="relative h-56 flex-1">
            <canvas ref={itemLoanCanvasRef} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 md:col-span-2 flex flex-col">
          <h4 className="font-bold text-slate-900 text-sm mb-1">
            Statistik Peminjaman Laboratorium Komputer
          </h4>
          <p className="text-xs text-slate-500 mb-3">
            Frekuensi penggunaan Lab Komputer 1 sampai Lab Komputer 5
          </p>
          <div className="relative h-56 flex-1">
            <canvas ref={labLoanCanvasRef} />
          </div>
        </div>
      </div>

      {/* Preserved 5 Lab Inspection Status Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Status Pemeriksaan Masing-Masing Laboratorium
            </h3>
            <p className="text-xs text-slate-500">
              Klik tombol aksi untuk memulai atau melanjutkan pemeriksaan perangkat per laboratorium
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            Total: {grandTotalPC} Unit PC
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {labs.map((lab) => {
            const latest = getLatestSessionForLab(appData.sessions, lab.id);
            const status = latest ? latest.status : 'Belum Diperiksa';

            let badgeStyle = 'bg-slate-100 text-slate-600';
            let StatusIcon = Clock;
            if (status === 'Selesai') {
              badgeStyle = 'bg-emerald-100 text-emerald-800';
              StatusIcon = CheckCircle2;
            } else if (status === 'Sedang Diperiksa') {
              badgeStyle = 'bg-amber-100 text-amber-800';
              StatusIcon = Loader;
            }

            let baikCount = 0;
            let issueCount = 0;
            if (latest) {
              latest.pcs.forEach((pc) => {
                Object.values(pc.components).forEach((v) => {
                  if (v === 'Baik') baikCount++;
                  else issueCount++;
                });
              });
            }

            const totalComp = lab.count * 7;
            const pct = latest && totalComp > 0 ? Math.round((baikCount / totalComp) * 100) : 0;

            return (
              <div
                key={lab.id}
                className="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between bg-slate-50/50 hover:bg-white transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-extrabold text-slate-900 text-sm">{lab.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${badgeStyle}`}
                    >
                      <StatusIcon className="w-3 h-3" />
                      {status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mb-3 tabular-nums">
                    {lab.count} Unit PC ({totalComp} Komponen)
                  </p>

                  {latest ? (
                    <div className="space-y-1.5 mb-3">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Kesehatan Perangkat</span>
                        <span className="font-bold text-slate-800 tabular-nums">{pct}% Baik</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 pt-1">
                        Terakhir:{' '}
                        <strong className="text-slate-700">{formatIndoDateFull(latest.date)}</strong>
                        <br />
                        Petugas: {latest.officer} · Kendala:{' '}
                        <strong
                          className={`tabular-nums ${
                            issueCount > 0 ? 'text-red-600' : 'text-emerald-600'
                          }`}
                        >
                          {issueCount}
                        </strong>
                      </p>
                    </div>
                  ) : (
                    <div className="py-4 px-3 rounded-xl bg-white border border-dashed border-slate-200 text-center text-[11px] text-slate-400 mb-3">
                      Belum ada riwayat pemeriksaan tersimpan.
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onOpenLabInspection(
                      lab.id,
                      latest && latest.status === 'Sedang Diperiksa' ? latest.date : todayISO
                    )
                  }
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    status === 'Sedang Diperiksa'
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                  }`}
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  <span>
                    {status === 'Sedang Diperiksa' ? 'Lanjutkan Periksa' : 'Periksa Lab Ini'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Frequent Issues */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Riwayat Komponen Labkom yang Sering Bermasalah
            </h3>
            <p className="text-xs text-slate-500">
              Akumulasi frekuensi komponen lab berstatus Rusak, Perbaikan, atau Hilang
            </p>
          </div>
        </div>
        <div className="p-5">
          {!frequentIssues ? (
            <p className="text-xs text-slate-400 text-center py-4">
              Belum ada data pemeriksaan untuk dianalisis.
            </p>
          ) : frequentIssues[0].count === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl text-center font-medium">
              Seluruh komponen labkom tercatat dalam kondisi Baik tanpa kendala.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {frequentIssues.map((item) => {
                const maxCount = Math.max(...frequentIssues.map((s) => s.count), 1);
                const pct = Math.round((item.count / maxCount) * 100);
                return (
                  <div
                    key={item.label}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                      <span className="text-slate-800">{item.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md tabular-nums ${
                          item.count > 0
                            ? 'bg-red-100 text-red-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {item.count}x
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-red-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
