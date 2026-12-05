import { FileCheck2, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppData, ItemLoan, LabLoan, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { exportGenericExcel } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface LoanHistoryViewProps {
  appData: AppData;
  activeOfficer: string;
  onPrintItemBeritaAcara: (loan: ItemLoan) => void;
  onPrintLabBeritaAcara: (booking: LabLoan) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface UnifiedLoanRow {
  id: string;
  kind: 'Barang' | 'Laboratorium';
  refNo: string;
  borrowerName: string;
  borrowerRole: string;
  targetName: string;
  qtyOrParticipants: string;
  dateStr: string;
  returnOrTimeStr: string;
  status: string;
  officer: string;
  rawItem?: ItemLoan;
  rawLab?: LabLoan;
}

export function LoanHistoryView({
  appData,
  activeOfficer,
  onPrintItemBeritaAcara,
  onPrintLabBeritaAcara,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: LoanHistoryViewProps) {
  const [filterKind, setFilterKind] = useState<'all' | 'Barang' | 'Laboratorium'>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const combinedRows = useMemo(() => {
    const items: UnifiedLoanRow[] = appData.itemLoans.map((l) => ({
      id: l.id,
      kind: 'Barang',
      refNo: l.transactionNo,
      borrowerName: l.borrowerName,
      borrowerRole: l.borrowerRole,
      targetName: `${l.itemName} (${l.itemCode})`,
      qtyOrParticipants: `${l.qty} Unit`,
      dateStr: l.borrowDate,
      returnOrTimeStr: l.actualReturnDate
        ? `Kembali: ${formatIndoDateFull(l.actualReturnDate)}`
        : `Rencana: ${formatIndoDateFull(l.plannedReturnDate)}`,
      status: l.status,
      officer: l.servedBy,
      rawItem: l,
    }));

    const labs: UnifiedLoanRow[] = appData.labLoans.map((b) => ({
      id: b.id,
      kind: 'Laboratorium',
      refNo: b.bookingNo,
      borrowerName: b.borrowerName,
      borrowerRole: b.borrowerRole,
      targetName: b.labName,
      qtyOrParticipants: `${b.participantCount} Peserta`,
      dateStr: b.useDate,
      returnOrTimeStr: `${b.startTime} – ${b.endTime} WIB`,
      status: b.status,
      officer: b.approvedBy,
      rawLab: b,
    }));

    const q = search.trim().toLowerCase();
    return [...items, ...labs]
      .filter((r) => {
        if (filterKind !== 'all' && r.kind !== filterKind) return false;
        if (filterStatus !== 'all' && r.status !== filterStatus) return false;
        if (dateFrom && r.dateStr < dateFrom) return false;
        if (dateTo && r.dateStr > dateTo) return false;
        if (q) {
          const match =
            r.borrowerName.toLowerCase().includes(q) ||
            r.targetName.toLowerCase().includes(q) ||
            r.refNo.toLowerCase().includes(q) ||
            r.officer.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  }, [appData.itemLoans, appData.labLoans, dateFrom, dateTo, filterKind, filterStatus, search]);

  const allStatuses = useMemo(() => {
    const set = new Set<string>();
    appData.itemLoans.forEach((l) => set.add(l.status));
    appData.labLoans.forEach((b) => set.add(b.status));
    return Array.from(set);
  }, [appData.itemLoans, appData.labLoans]);

  const buildPrintDocument = (): UniversalPrintDocument => {
    const columns = [
      'No',
      'No. Transaksi',
      'Jenis',
      'Nama Peminjam',
      'Barang / Laboratorium',
      'Jumlah / Peserta',
      'Tanggal',
      'Pengembalian / Jam',
      'Status',
      'Petugas',
    ];
    const rows = combinedRows.map((r, idx) => [
      idx + 1,
      r.refNo,
      r.kind,
      r.borrowerName,
      r.targetName,
      r.qtyOrParticipants,
      formatIndoDateFull(r.dateStr),
      r.returnOrTimeStr,
      r.status,
      r.officer,
    ]);
    return {
      title: 'RIWAYAT PEMINJAMAN BARANG & LABORATORIUM',
      subtitle: 'Arsip Lengkap Transaksi Peminjaman SMK Kusuma Bangsa',
      orientation: 'landscape',
      periodLabel:
        dateFrom || dateTo ? `${dateFrom || '...'} s/d ${dateTo || '...'}` : 'Semua Periode',
      columns,
      rows,
      summaryPairs: [
        { label: 'Total Riwayat', value: combinedRows.length },
        {
          label: 'Peminjaman Barang',
          value: combinedRows.filter((r) => r.kind === 'Barang').length,
        },
        {
          label: 'Peminjaman Lab',
          value: combinedRows.filter((r) => r.kind === 'Laboratorium').length,
        },
        {
          label: 'Selesai / Kembali',
          value: combinedRows.filter(
            (r) => r.status === 'Sudah Dikembalikan' || r.status === 'Selesai Digunakan'
          ).length,
        },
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
      `Riwayat_Peminjaman_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Riwayat Peminjaman berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base sm:text-lg">
            Riwayat Terpadu Peminjaman Barang &amp; Lab Komputer
          </h3>
          <p className="text-xs text-slate-500 tabular-nums">
            Total {combinedRows.length} transaksi tercatat
          </p>
        </div>
        <ReportActionBar
          onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
          onPrint={() => onDirectPrint(buildPrintDocument())}
          onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
          onExportExcel={handleExportExcel}
        />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari peminjam, barang, lab..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>
        <select
          value={filterKind}
          onChange={(e) => setFilterKind(e.target.value as 'all' | 'Barang' | 'Laboratorium')}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        >
          <option value="all">Semua Jenis Peminjaman</option>
          <option value="Barang">Peminjaman Barang</option>
          <option value="Laboratorium">Peminjaman Lab Komputer</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        >
          <option value="all">Semua Status</option>
          {allStatuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <th className="py-3.5 px-3">No. Transaksi</th>
                <th className="py-3.5 px-3">Jenis</th>
                <th className="py-3.5 px-3">Nama Peminjam</th>
                <th className="py-3.5 px-3">Barang / Laboratorium</th>
                <th className="py-3.5 px-3">Tanggal</th>
                <th className="py-3.5 px-3">Pengembalian / Jam</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3">Petugas</th>
                <th className="py-3.5 px-3 text-right">Berita Acara</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {combinedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Belum ada riwayat peminjaman yang sesuai filter.
                  </td>
                </tr>
              ) : (
                combinedRows.map((r) => (
                  <tr key={`${r.kind}_${r.id}`} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono font-bold text-blue-900 whitespace-nowrap">
                      {r.refNo}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          r.kind === 'Barang'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {r.kind}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{r.borrowerName}</td>
                    <td className="py-3 px-3">
                      <div>{r.targetName}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {r.qtyOrParticipants}
                      </div>
                    </td>
                    <td className="py-3 px-3">{formatIndoDateFull(r.dateStr)}</td>
                    <td className="py-3 px-3 text-slate-600">{r.returnOrTimeStr}</td>
                    <td className="py-3 px-3 font-semibold">{r.status}</td>
                    <td className="py-3 px-3 text-slate-600">{r.officer}</td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (r.rawItem) onPrintItemBeritaAcara(r.rawItem);
                          if (r.rawLab) onPrintLabBeritaAcara(r.rawLab);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold whitespace-nowrap"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 inline mr-1" />
                        Cetak PDF
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
