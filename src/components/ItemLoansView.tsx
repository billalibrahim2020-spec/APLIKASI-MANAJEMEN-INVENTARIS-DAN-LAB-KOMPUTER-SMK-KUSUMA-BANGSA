import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Plus,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { ASSET_CONDITIONS, ITEM_LOAN_STATUSES } from '../constants';
import {
  AppData,
  AssetCondition,
  ItemLoan,
  ItemLoanStatus,
  LabConfig,
  UniversalPrintDocument,
} from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { buildUnifiedSchoolInventory } from '../utils/inventoryIntegration';
import {
  exportGenericExcel,
  generateLoanTransactionNo,
  getAvailableQtyForItem,
} from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface ItemLoansViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onCreateLoan: (
    payload: Omit<ItemLoan, 'id' | 'transactionNo' | 'createdAt' | 'updatedAt'>
  ) => void;
  onUpdateLoanStatus: (loanId: string, status: ItemLoanStatus) => void;
  onReturnLoan: (payload: {
    loanId: string;
    actualReturnDate: string;
    conditionAfter: AssetCondition;
    damageNote: string;
    receivedBy: string;
    returnNotes: string;
  }) => void;
  onPrintBeritaAcara: (loan: ItemLoan) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const LOAN_STATUS_STYLE: Record<ItemLoanStatus, string> = {
  'Menunggu Persetujuan': 'bg-slate-100 text-slate-700',
  Dipinjam: 'bg-blue-100 text-blue-800',
  'Sudah Dikembalikan': 'bg-emerald-100 text-emerald-800',
  'Terlambat Dikembalikan': 'bg-red-100 text-red-800',
  Dibatalkan: 'bg-slate-200 text-slate-600',
};

export function ItemLoansView({
  appData,
  labs,
  activeOfficer,
  onCreateLoan,
  onUpdateLoanStatus,
  onReturnLoan,
  onPrintBeritaAcara,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: ItemLoansViewProps) {
  const [showForm, setShowForm] = useState(false);

  const unifiedItems = useMemo(
    () => buildUnifiedSchoolInventory(appData, labs, { includeArchived: false }),
    [appData, labs]
  );

  // Create form state
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerIdNo, setBorrowerIdNo] = useState('');
  const [borrowerRole, setBorrowerRole] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const resolvedSelectedItemId = useMemo(() => {
    if (selectedItemId && unifiedItems.some((i) => i.id === selectedItemId)) {
      return selectedItemId;
    }
    return unifiedItems[0]?.id || '';
  }, [selectedItemId, unifiedItems]);

  const [qty, setQty] = useState(1);
  const [borrowDate, setBorrowDate] = useState(getTodayISO());
  const [plannedReturnDate, setPlannedReturnDate] = useState(getTodayISO());
  const [purpose, setPurpose] = useState('');
  const [initialStatus, setInitialStatus] = useState<ItemLoanStatus>('Dipinjam');
  const [servedBy, setServedBy] = useState(activeOfficer);
  const [notes, setNotes] = useState('');

  // Return modal state
  const [returningLoan, setReturningLoan] = useState<ItemLoan | null>(null);
  const [actualReturnDate, setActualReturnDate] = useState(getTodayISO());
  const [conditionAfter, setConditionAfter] = useState<AssetCondition>('Baik');
  const [damageNote, setDamageNote] = useState('');
  const [receivedBy, setReceivedBy] = useState(activeOfficer);
  const [returnNotes, setReturnNotes] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  const nextTrxNo = useMemo(
    () => generateLoanTransactionNo(appData.itemLoans),
    [appData.itemLoans]
  );

  const selectedItem = useMemo(
    () => unifiedItems.find((i) => i.id === resolvedSelectedItemId) || null,
    [unifiedItems, resolvedSelectedItemId]
  );

  const selectedItemAvailable = selectedItem
    ? getAvailableQtyForItem(selectedItem, appData.itemLoans)
    : 0;

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appData.itemLoans
      .filter((l) => {
        if (filterStatus !== 'all' && l.status !== filterStatus) return false;
        if (filterFrom && l.borrowDate < filterFrom) return false;
        if (filterTo && l.borrowDate > filterTo) return false;
        if (q) {
          const match =
            l.borrowerName.toLowerCase().includes(q) ||
            l.itemName.toLowerCase().includes(q) ||
            l.itemCode.toLowerCase().includes(q) ||
            l.transactionNo.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [appData.itemLoans, filterFrom, filterStatus, filterTo, search]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!borrowerName.trim()) {
      onNotify('Nama peminjam wajib diisi.', 'error');
      return;
    }
    if (!selectedItem) {
      onNotify('Pilih barang yang akan dipinjam terlebih dahulu.', 'error');
      return;
    }
    if (!qty || qty < 1) {
      onNotify('Jumlah barang yang dipinjam minimal 1.', 'error');
      return;
    }
    if (qty > selectedItemAvailable) {
      onNotify(
        `Stok tersedia tidak mencukupi! Tersedia saat ini: ${selectedItemAvailable} ${selectedItem.unit}.`,
        'error'
      );
      return;
    }
    if (plannedReturnDate < borrowDate) {
      onNotify('Tanggal rencana pengembalian tidak boleh sebelum tanggal pinjam.', 'error');
      return;
    }

    onCreateLoan({
      borrowerName: borrowerName.trim(),
      borrowerIdNo: borrowerIdNo.trim() || undefined,
      borrowerRole: borrowerRole.trim() || '-',
      itemId: selectedItem.id,
      itemCode: selectedItem.code,
      itemName: selectedItem.name,
      qty: Number(qty),
      borrowDate,
      plannedReturnDate,
      purpose: purpose.trim() || '-',
      conditionBefore: selectedItem.condition,
      servedBy: servedBy.trim() || activeOfficer,
      notes: notes.trim(),
      status: initialStatus,
    });

    setBorrowerName('');
    setBorrowerIdNo('');
    setBorrowerRole('');
    setQty(1);
    setPurpose('');
    setNotes('');
    setShowForm(false);
  };

  const handleApprove = (loan: ItemLoan) => {
    const item = unifiedItems.find((i) => i.id === loan.itemId);
    if (!item) {
      onNotify('Barang tidak ditemukan di inventaris.', 'error');
      return;
    }
    const avail = getAvailableQtyForItem(item, appData.itemLoans, loan.id);
    if (loan.qty > avail) {
      onNotify(
        `Tidak dapat menyetujui peminjaman. Stok tersedia hanya ${avail} ${item.unit}.`,
        'error'
      );
      return;
    }
    onUpdateLoanStatus(loan.id, 'Dipinjam');
  };

  const openReturnModal = (loan: ItemLoan) => {
    setReturningLoan(loan);
    setActualReturnDate(getTodayISO());
    setConditionAfter('Baik');
    setDamageNote('');
    setReceivedBy(activeOfficer);
    setReturnNotes('');
  };

  const handleReturnSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!returningLoan) return;
    onReturnLoan({
      loanId: returningLoan.id,
      actualReturnDate: actualReturnDate || getTodayISO(),
      conditionAfter,
      damageNote: damageNote.trim(),
      receivedBy: receivedBy.trim() || activeOfficer,
      returnNotes: returnNotes.trim(),
    });
    setReturningLoan(null);
  };

  const buildPrintDocument = (): UniversalPrintDocument => {
    const columns = [
      'No',
      'Nama Peminjam',
      'Barang',
      'Jumlah',
      'Tanggal Pinjam',
      'Rencana Pengembalian',
      'Tanggal Pengembalian Aktual',
      'Status',
    ];
    const rows = filteredLoans.map((l, idx) => [
      idx + 1,
      `${l.borrowerName}${l.borrowerRole && l.borrowerRole !== '-' ? ` (${l.borrowerRole})` : ''}`,
      `${l.itemName} (${l.itemCode})`,
      l.qty,
      formatIndoDateFull(l.borrowDate),
      formatIndoDateFull(l.plannedReturnDate),
      l.actualReturnDate ? formatIndoDateFull(l.actualReturnDate) : '-',
      l.status,
    ]);
    return {
      title: 'LAPORAN PEMINJAMAN BARANG INVENTARIS',
      subtitle: 'Catatan Transaksi Peminjaman & Pengembalian Aset Sekolah',
      orientation: 'landscape',
      periodLabel:
        filterFrom || filterTo
          ? `${filterFrom || '...'} s/d ${filterTo || '...'}`
          : 'Semua Periode',
      columns,
      rows,
      summaryPairs: [
        { label: 'Total Transaksi', value: filteredLoans.length },
        {
          label: 'Sedang Dipinjam',
          value: filteredLoans.filter((l) => l.status === 'Dipinjam').length,
        },
        {
          label: 'Sudah Dikembalikan',
          value: filteredLoans.filter((l) => l.status === 'Sudah Dikembalikan').length,
        },
        {
          label: 'Terlambat',
          value: filteredLoans.filter((l) => l.status === 'Terlambat Dikembalikan').length,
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
      `Peminjaman_Barang_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Peminjaman Barang berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base sm:text-lg">
            Peminjaman &amp; Pengembalian Barang Sekolah
          </h3>
          <p className="text-xs text-slate-500">
            Stok tersedia otomatis berkurang saat dipinjam dan bertambah kembali saat dikembalikan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ReportActionBar
            onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
            onPrint={() => onDirectPrint(buildPrintDocument())}
            onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
            onExportExcel={handleExportExcel}
          />
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Tutup Form' : 'Catat Peminjaman'}</span>
          </button>
        </div>
      </div>

      {/* Create Loan Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="font-bold text-slate-900 text-base">
                Formulir Peminjaman Barang Inventaris
              </h4>
              <p className="text-xs text-slate-500">
                Nomor Transaksi Otomatis:{' '}
                <strong className="font-mono text-blue-800">{nextTrxNo}</strong>
              </p>
            </div>
          </div>

          {unifiedItems.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              Belum ada barang di <strong>Inventaris Sekolah</strong> atau{' '}
              <strong>Laboratorium Komputer</strong>. Silakan tambahkan barang terlebih dahulu agar
              dapat dipinjam.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Peminjam *
                  </label>
                  <input
                    type="text"
                    required
                    value={borrowerName}
                    onChange={(e) => setBorrowerName(e.target.value)}
                    placeholder="Nama lengkap guru / siswa / staf"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NIP / NIS (Opsional)
                  </label>
                  <input
                    type="text"
                    value={borrowerIdNo}
                    onChange={(e) => setBorrowerIdNo(e.target.value)}
                    placeholder="Nomor induk"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono bg-slate-50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jabatan atau Kelas
                  </label>
                  <input
                    type="text"
                    value={borrowerRole}
                    onChange={(e) => setBorrowerRole(e.target.value)}
                    placeholder="Contoh: Guru Produktif TKJ / XI TKJ 1"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Barang yang Dipinjam *
                  </label>
                  <select
                    value={resolvedSelectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-slate-50 focus:bg-white"
                  >
                    {unifiedItems.map((item) => {
                      const avail = getAvailableQtyForItem(item, appData.itemLoans);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.code} — {item.name} [{item.location}] · Tersedia: {avail}{' '}
                          {item.unit} ({item.condition})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jumlah Dipinjam (Maks: {selectedItemAvailable}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, selectedItemAvailable)}
                    required
                    value={qty}
                    onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-slate-50 focus:bg-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Peminjaman *
                  </label>
                  <input
                    type="date"
                    required
                    value={borrowDate}
                    onChange={(e) => setBorrowDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Rencana Pengembalian *
                  </label>
                  <input
                    type="date"
                    required
                    value={plannedReturnDate}
                    onChange={(e) => setPlannedReturnDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status Awal
                  </label>
                  <select
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as ItemLoanStatus)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-slate-50 focus:bg-white"
                  >
                    <option value="Dipinjam">Dipinjam (Langsung Disetujui)</option>
                    <option value="Menunggu Persetujuan">Menunggu Persetujuan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kondisi Barang Sebelum Dipinjam
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedItem ? selectedItem.condition : '-'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-100 text-slate-700 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Petugas Yang Melayani *
                  </label>
                  <input
                    type="text"
                    required
                    value={servedBy}
                    onChange={(e) => setServedBy(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keperluan Peminjaman *
                  </label>
                  <input
                    type="text"
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="Contoh: Presentasi pembelajaran di XII RPL"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>

                <div className="lg:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan Tambahan
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Kelengkapan kabel, tas, remote, dll."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold shadow-sm"
                >
                  Simpan Transaksi Peminjaman
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari peminjam, barang, no transaksi..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        >
          <option value="all">Semua Status Peminjaman</option>
          {ITEM_LOAN_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={filterFrom}
          onChange={(e) => setFilterFrom(e.target.value)}
          title="Dari tanggal"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        />
        <input
          type="date"
          value={filterTo}
          onChange={(e) => setFilterTo(e.target.value)}
          title="Sampai tanggal"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
        />
      </div>

      {/* Loans Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <th className="py-3.5 px-3">No. Transaksi</th>
                <th className="py-3.5 px-3">Peminjam</th>
                <th className="py-3.5 px-3">Barang</th>
                <th className="py-3.5 px-3">Jumlah</th>
                <th className="py-3.5 px-3">Tgl Pinjam / Rencana</th>
                <th className="py-3.5 px-3">Pengembalian Aktual</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Belum ada transaksi peminjaman barang yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredLoans.map((loan) => (
                  <tr key={loan.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono font-bold text-blue-900 whitespace-nowrap">
                      {loan.transactionNo}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{loan.borrowerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {loan.borrowerRole}
                        {loan.borrowerIdNo ? ` · ${loan.borrowerIdNo}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{loan.itemName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{loan.itemCode}</div>
                    </td>
                    <td className="py-3 px-3 font-bold tabular-nums">{loan.qty}</td>
                    <td className="py-3 px-3">
                      <div>Pinjam: {formatIndoDateFull(loan.borrowDate)}</div>
                      <div className="text-[11px] text-slate-500">
                        Kembali: {formatIndoDateFull(loan.plannedReturnDate)}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {loan.actualReturnDate ? (
                        <div>
                          <div>{formatIndoDateFull(loan.actualReturnDate)}</div>
                          <div className="text-[11px] text-slate-500">
                            Kondisi: {loan.conditionAfter}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                          LOAN_STATUS_STYLE[loan.status]
                        }`}
                      >
                        {loan.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                      {loan.status === 'Menunggu Persetujuan' && (
                        <button
                          type="button"
                          onClick={() => handleApprove(loan)}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                          title="Setujui peminjaman"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                          Setujui
                        </button>
                      )}
                      {(loan.status === 'Dipinjam' ||
                        loan.status === 'Terlambat Dikembalikan') && (
                        <button
                          type="button"
                          onClick={() => openReturnModal(loan)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        >
                          <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                          Kembalikan
                        </button>
                      )}
                      {loan.status === 'Dipinjam' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLoanStatus(loan.id, 'Terlambat Dikembalikan')
                          }
                          className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-semibold"
                          title="Tandai terlambat"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 inline" />
                        </button>
                      )}
                      {(loan.status === 'Menunggu Persetujuan' || loan.status === 'Dipinjam') && (
                        <button
                          type="button"
                          onClick={() => onUpdateLoanStatus(loan.id, 'Dibatalkan')}
                          className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold"
                          title="Batalkan"
                        >
                          <XCircle className="w-3.5 h-3.5 inline" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPrintBeritaAcara(loan)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                        title="Cetak Berita Acara Peminjaman PDF"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 inline mr-1" />
                        Berita Acara
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Return Modal */}
      {returningLoan && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReturnSubmit}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200"
          >
            <div className="p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Pengembalian Barang Inventaris
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {returningLoan.transactionNo} · {returningLoan.itemName} ({returningLoan.qty} unit)
              </p>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Pengembalian Aktual *
                  </label>
                  <input
                    type="date"
                    required
                    value={actualReturnDate}
                    onChange={(e) => setActualReturnDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kondisi Barang Setelah Dikembalikan *
                  </label>
                  <select
                    value={conditionAfter}
                    onChange={(e) => setConditionAfter(e.target.value as AssetCondition)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
                  >
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Petugas Penerima *
                </label>
                <input
                  type="text"
                  required
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
                />
              </div>

              {conditionAfter !== 'Baik' && (
                <div>
                  <label className="block text-xs font-semibold text-red-700 mb-1">
                    Keterangan Kerusakan (Otomatis memperbarui kondisi aset)
                  </label>
                  <input
                    type="text"
                    required
                    value={damageNote}
                    onChange={(e) => setDamageNote(e.target.value)}
                    placeholder="Jelaskan bagian yang rusak..."
                    className="w-full px-3 py-2 rounded-xl border border-red-300 text-xs bg-red-50/40"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Pengembalian
                </label>
                <input
                  type="text"
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Barang lengkap dan diterima baik..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturningLoan(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700"
              >
                Konfirmasi Pengembalian
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
