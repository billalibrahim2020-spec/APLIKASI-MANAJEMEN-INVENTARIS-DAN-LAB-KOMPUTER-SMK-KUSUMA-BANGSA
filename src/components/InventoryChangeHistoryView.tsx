import { ArrowRightLeft, History, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppData, InventoryTransactionType, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { exportGenericExcel } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface InventoryChangeHistoryViewProps {
  appData: AppData;
  activeOfficer: string;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const TX_BADGE_MAP: Record<InventoryTransactionType, string> = {
  'Penyesuaian Langsung': 'bg-slate-100 text-slate-800',
  'Barang Masuk': 'bg-emerald-100 text-emerald-800',
  'Barang Keluar': 'bg-red-100 text-red-800',
  'Penambahan Barang': 'bg-blue-100 text-blue-800',
  'Pengurangan Barang': 'bg-amber-100 text-amber-800',
  'Mutasi Antar-Lokasi': 'bg-indigo-100 text-indigo-800',
  'Penghapusan Unit': 'bg-red-100 text-red-800',
};

export function InventoryChangeHistoryView({
  appData,
  activeOfficer,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: InventoryChangeHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'Lab Komputer' | 'Inventaris Sekolah'>(
    'all'
  );
  const [txFilter, setTxFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appData.quantityChangeLogs
      .filter((log) => {
        if (scopeFilter !== 'all' && log.targetScope !== scopeFilter) return false;
        if (txFilter !== 'all' && log.transactionType !== txFilter) return false;
        if (dateFrom && log.changeDate < dateFrom) return false;
        if (dateTo && log.changeDate > dateTo) return false;
        if (q) {
          const hit =
            log.itemName.toLowerCase().includes(q) ||
            log.itemCode.toLowerCase().includes(q) ||
            log.location.toLowerCase().includes(q) ||
            (log.targetLocation || '').toLowerCase().includes(q) ||
            log.reason.toLowerCase().includes(q) ||
            log.officer.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => (b.createdAt || b.changeDate).localeCompare(a.createdAt || a.changeDate));
  }, [appData.quantityChangeLogs, dateFrom, dateTo, scopeFilter, search, txFilter]);

  const stats = useMemo(() => {
    let totalAdded = 0;
    let totalReduced = 0;
    let totalMutations = 0;
    filteredLogs.forEach((l) => {
      if (l.transactionType === 'Mutasi Antar-Lokasi') {
        totalMutations++;
      } else if (l.deltaQty > 0) {
        totalAdded += l.deltaQty;
      } else if (l.deltaQty < 0) {
        totalReduced += Math.abs(l.deltaQty);
      }
    });
    return {
      totalCount: filteredLogs.length,
      totalAdded,
      totalReduced,
      totalMutations,
    };
  }, [filteredLogs]);

  const buildPrintDocument = (): UniversalPrintDocument => {
    const periodLabel =
      dateFrom || dateTo ? `${dateFrom || '...'} s/d ${dateTo || '...'}` : 'Semua Periode';

    return {
      title: 'LAPORAN RIWAYAT PERUBAHAN INVENTARIS',
      subtitle: 'Catatan Penambahan, Pengurangan, Penyesuaian Jumlah, dan Mutasi Antar-Lokasi',
      orientation: 'landscape',
      periodLabel,
      signatureMode: 'three',
      columns: [
        'No',
        'Tanggal Transaksi',
        'Kode & Nama Barang',
        'Jenis Transaksi',
        'Lokasi',
        'Jumlah Sebelum',
        'Perubahan',
        'Jumlah Akhir',
        'Alasan Perubahan',
        'Petugas',
      ],
      rows: filteredLogs.map((log, idx) => {
        const deltaStr = log.deltaQty > 0 ? `+${log.deltaQty}` : `${log.deltaQty}`;
        const locStr = log.targetLocation
          ? `${log.location} → ${log.targetLocation}`
          : log.location;
        return [
          idx + 1,
          formatIndoDateFull(log.changeDate),
          `${log.itemName} (${log.itemCode})`,
          log.transactionType,
          locStr,
          log.previousQty,
          log.transactionType === 'Mutasi Antar-Lokasi' ? `Mutasi ${Math.abs(log.deltaQty)}` : deltaStr,
          log.finalQty,
          log.reason,
          log.officer,
        ];
      }),
      summaryPairs: [
        { label: 'Total Transaksi', value: stats.totalCount },
        { label: 'Total Penambahan', value: `+${stats.totalAdded} Unit` },
        { label: 'Total Pengurangan', value: `-${stats.totalReduced} Unit` },
        { label: 'Total Mutasi', value: `${stats.totalMutations} Kali` },
      ],
      officerName: activeOfficer,
    };
  };

  const handleExportExcel = () => {
    const doc = buildPrintDocument();
    exportGenericExcel(
      doc.title,
      appData.schoolSettings.schoolName,
      doc.columns,
      doc.rows,
      `Riwayat_Perubahan_Inventaris_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Riwayat Perubahan Inventaris berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Header + Print A4 / PDF / Excel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base sm:text-lg">
              Riwayat Perubahan Inventaris Permanen
            </h3>
            <p className="text-xs text-slate-500">
              Seluruh perubahan jumlah, penambahan, pengurangan, dan mutasi barang sekolah maupun lab
              komputer
            </p>
          </div>
        </div>

        <ReportActionBar
          onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
          onPrint={() => onDirectPrint(buildPrintDocument())}
          onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
          onExportExcel={handleExportExcel}
        />
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <span className="text-xs text-slate-500 font-medium">Total Transaksi Perubahan</span>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {stats.totalCount}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Penambahan</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
            +{stats.totalAdded}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Pengurangan</span>
            <TrendingDown className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-extrabold text-red-700 tabular-nums mt-1">
            -{stats.totalReduced}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Mutasi Antar-Lokasi</span>
            <ArrowRightLeft className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-2xl font-extrabold text-blue-900 tabular-nums mt-1">
            {stats.totalMutations}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari barang, kode, lokasi, alasan..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>

        <select
          value={scopeFilter}
          onChange={(e) =>
            setScopeFilter(e.target.value as 'all' | 'Lab Komputer' | 'Inventaris Sekolah')
          }
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        >
          <option value="all">Semua Lingkup</option>
          <option value="Lab Komputer">Lab Komputer</option>
          <option value="Inventaris Sekolah">Inventaris Sekolah</option>
        </select>

        <select
          value={txFilter}
          onChange={(e) => setTxFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        >
          <option value="all">Semua Jenis Transaksi</option>
          <option value="Penyesuaian Langsung">Penyesuaian Langsung</option>
          <option value="Barang Masuk">Barang Masuk</option>
          <option value="Barang Keluar">Barang Keluar</option>
          <option value="Penambahan Barang">Penambahan Barang</option>
          <option value="Pengurangan Barang">Pengurangan Barang</option>
          <option value="Mutasi Antar-Lokasi">Mutasi Antar-Lokasi</option>
          <option value="Penghapusan Unit">Penghapusan Unit</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          title="Dari tanggal"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          title="Sampai tanggal"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Barang</th>
                <th className="py-3.5 px-4">Jenis Transaksi</th>
                <th className="py-3.5 px-4">Lokasi</th>
                <th className="py-3.5 px-3 text-right">Awal</th>
                <th className="py-3.5 px-3 text-right">Perubahan</th>
                <th className="py-3.5 px-3 text-right">Jumlah Akhir</th>
                <th className="py-3.5 px-4">Alasan Perubahan</th>
                <th className="py-3.5 px-4">Petugas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Belum ada catatan perubahan inventaris. Lakukan penambahan, pengurangan, edit
                    jumlah, atau mutasi pada menu Inventaris Lab Komputer atau Inventaris Sekolah.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const deltaBadge =
                    log.transactionType === 'Mutasi Antar-Lokasi'
                      ? 'text-indigo-700'
                      : log.deltaQty > 0
                        ? 'text-emerald-700'
                        : 'text-red-700';
                  const deltaText =
                    log.transactionType === 'Mutasi Antar-Lokasi'
                      ? `⇄ ${Math.abs(log.deltaQty)}`
                      : log.deltaQty > 0
                        ? `+${log.deltaQty}`
                        : `${log.deltaQty}`;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                        {formatIndoDateFull(log.changeDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{log.itemName}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {log.itemCode} · {log.targetScope}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            TX_BADGE_MAP[log.transactionType] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.transactionType}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {log.targetLocation
                          ? `${log.location} → ${log.targetLocation}`
                          : log.location}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {log.previousQty}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-bold tabular-nums ${deltaBadge}`}
                      >
                        {deltaText}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold tabular-nums text-slate-900">
                        {log.finalQty}
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-xs">{log.reason}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{log.officer}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
