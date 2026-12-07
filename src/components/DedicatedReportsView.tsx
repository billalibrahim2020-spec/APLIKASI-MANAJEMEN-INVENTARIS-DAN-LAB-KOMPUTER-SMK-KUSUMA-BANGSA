import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ASSET_CONDITIONS, ITEM_LOAN_STATUSES, LAB_LOAN_STATUSES } from '../constants';
import { AppData, LabConfig, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import {
  buildUnifiedSchoolInventory,
  getConditionBreakdown,
} from '../utils/inventoryIntegration';
import { exportGenericExcel, getTotalSystemPCs } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface DedicatedReportProps {
  mode: 'report-inventory' | 'report-item-loans' | 'report-lab-loans';
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function DedicatedReportsView({
  mode,
  appData,
  labs,
  activeOfficer,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: DedicatedReportProps) {
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterLocation, setFilterLocation] = useState('all');
  const [filterCondition, setFilterCondition] = useState('all');
  const [filterLab, setFilterLab] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const unifiedInventory = useMemo(
    () => buildUnifiedSchoolInventory(appData, labs, { includeArchived: false }),
    [appData, labs]
  );

  const locationOptions = useMemo(() => {
    const set = new Set<string>(appData.locations);
    labs.forEach((l) => set.add(l.shortName));
    return Array.from(set);
  }, [appData.locations, labs]);

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedInventory.filter((i) => {
      if (filterCategory !== 'all' && i.category !== filterCategory) return false;
      if (filterLocation === 'source:school' && i.isLabSynced) return false;
      else if (filterLocation === 'source:lab' && !i.isLabSynced) return false;
      else if (
        filterLocation !== 'all' &&
        filterLocation !== 'source:school' &&
        filterLocation !== 'source:lab' &&
        i.location !== filterLocation
      ) {
        return false;
      }
      if (filterCondition !== 'all' && i.condition !== filterCondition) return false;
      if (dateFrom && i.purchaseDate < dateFrom) return false;
      if (dateTo && i.purchaseDate > dateTo) return false;
      if (
        q &&
        !i.name.toLowerCase().includes(q) &&
        !i.code.toLowerCase().includes(q) &&
        !i.location.toLowerCase().includes(q) &&
        !i.sourceType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [unifiedInventory, dateFrom, dateTo, filterCategory, filterCondition, filterLocation, search]);

  const filteredItemLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appData.itemLoans.filter((l) => {
      if (filterStatus !== 'all' && l.status !== filterStatus) return false;
      if (dateFrom && l.borrowDate < dateFrom) return false;
      if (dateTo && l.borrowDate > dateTo) return false;
      if (
        q &&
        !l.borrowerName.toLowerCase().includes(q) &&
        !l.itemName.toLowerCase().includes(q) &&
        !l.transactionNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [appData.itemLoans, dateFrom, dateTo, filterStatus, search]);

  const filteredLabLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appData.labLoans.filter((b) => {
      if (filterLab !== 'all' && b.labId !== filterLab) return false;
      if (filterStatus !== 'all' && b.status !== filterStatus) return false;
      if (dateFrom && b.useDate < dateFrom) return false;
      if (dateTo && b.useDate > dateTo) return false;
      if (
        q &&
        !b.borrowerName.toLowerCase().includes(q) &&
        !b.subjectOrActivity.toLowerCase().includes(q) &&
        !b.bookingNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [appData.labLoans, dateFrom, dateTo, filterLab, filterStatus, search]);

  const buildPrintDoc = (): UniversalPrintDocument => {
    const periodLabel =
      dateFrom || dateTo ? `${dateFrom || '...'} s/d ${dateTo || '...'}` : 'Semua Periode';

    if (mode === 'report-inventory') {
      const totalUnits = filteredInventory.reduce((s, i) => s + i.qty, 0);
      const totalGood = filteredInventory.reduce(
        (s, i) => s + getConditionBreakdown(i).baik,
        0
      );
      const totalDamaged = filteredInventory.reduce(
        (s, i) => s + getConditionBreakdown(i).rusakRingan + getConditionBreakdown(i).rusakBerat,
        0
      );
      const totalGeneral = filteredInventory
        .filter((i) => !i.isLabSynced)
        .reduce((s, i) => s + i.qty, 0);
      const totalLab = filteredInventory
        .filter((i) => i.isLabSynced)
        .reduce((s, i) => s + i.qty, 0);

      return {
        title: 'LAPORAN INVENTARIS SEKOLAH & LAB KOMPUTER',
        subtitle: `Rekapitulasi Terpadu Aset Sekolah & Lab Komputer · Total Komputer Lab: ${getTotalSystemPCs(labs)} PC`,
        orientation: 'landscape',
        periodLabel,
        columns: [
          'No',
          'Kode Inventaris',
          'Nama Barang',
          'Sumber Barang',
          'Kategori',
          'Merek/Tipe',
          'Jumlah',
          'Baik',
          'Rusak Ringan',
          'Rusak Berat',
          'Lokasi',
          'Kondisi',
          'Keterangan',
        ],
        rows: filteredInventory.map((i, idx) => {
          const br = getConditionBreakdown(i);
          return [
            idx + 1,
            i.code,
            i.name,
            i.sourceType,
            i.category,
            `${i.brand} ${i.model !== '-' ? i.model : ''}`.trim(),
            `${i.qty} ${i.unit}`,
            br.baik,
            br.rusakRingan,
            br.rusakBerat,
            i.location,
            i.condition,
            i.notes || '-',
          ];
        }),
        summaryPairs: [
          { label: 'Data Aset Terpadu', value: filteredInventory.length },
          { label: 'Total Unit Aset', value: totalUnits },
          { label: 'Umum / Labkom', value: `${totalGeneral} / ${totalLab}` },
          { label: 'Baik / Rusak', value: `${totalGood} / ${totalDamaged}` },
        ],
        officerName: activeOfficer,
      };
    }

    if (mode === 'report-item-loans') {
      return {
        title: 'LAPORAN PEMINJAMAN BARANG INVENTARIS',
        subtitle: 'Rekapitulasi Transaksi Peminjaman & Pengembalian Barang Sekolah',
        orientation: 'landscape',
        periodLabel,
        columns: [
          'No',
          'Nama Peminjam',
          'Barang',
          'Jumlah',
          'Tanggal Pinjam',
          'Rencana Pengembalian',
          'Tanggal Pengembalian Aktual',
          'Status',
        ],
        rows: filteredItemLoans.map((l, idx) => [
          idx + 1,
          l.borrowerName,
          `${l.itemName} (${l.itemCode})`,
          l.qty,
          formatIndoDateFull(l.borrowDate),
          formatIndoDateFull(l.plannedReturnDate),
          l.actualReturnDate ? formatIndoDateFull(l.actualReturnDate) : '-',
          l.status,
        ]),
        summaryPairs: [
          { label: 'Total Transaksi', value: filteredItemLoans.length },
          {
            label: 'Dipinjam',
            value: filteredItemLoans.filter((l) => l.status === 'Dipinjam').length,
          },
          {
            label: 'Dikembalikan',
            value: filteredItemLoans.filter((l) => l.status === 'Sudah Dikembalikan').length,
          },
          {
            label: 'Terlambat',
            value: filteredItemLoans.filter((l) => l.status === 'Terlambat Dikembalikan').length,
          },
        ],
        officerName: activeOfficer,
      };
    }

    return {
      title: 'LAPORAN PEMINJAMAN LABORATORIUM KOMPUTER',
      subtitle: 'Rekapitulasi Penggunaan 5 Laboratorium Komputer Sekolah',
      orientation: 'landscape',
      periodLabel,
      columns: [
        'No',
        'Nama Peminjam',
        'Laboratorium',
        'Tanggal Penggunaan',
        'Jam Mulai',
        'Jam Selesai',
        'Jumlah Peserta',
        'Keperluan',
        'Status',
      ],
      rows: filteredLabLoans.map((b, idx) => [
        idx + 1,
        b.borrowerName,
        b.labName,
        formatIndoDateFull(b.useDate),
        b.startTime,
        b.endTime,
        `${b.participantCount} Orang`,
        `${b.subjectOrActivity} · ${b.purpose}`,
        b.status,
      ]),
      summaryPairs: [
        { label: 'Total Jadwal', value: filteredLabLoans.length },
        {
          label: 'Selesai Digunakan',
          value: filteredLabLoans.filter((b) => b.status === 'Selesai Digunakan').length,
        },
        {
          label: 'Dipesan / Aktif',
          value: filteredLabLoans.filter(
            (b) => b.status === 'Sudah Dipesan' || b.status === 'Sedang Digunakan'
          ).length,
        },
        {
          label: 'Dibatalkan / Ditolak',
          value: filteredLabLoans.filter(
            (b) => b.status === 'Dibatalkan' || b.status === 'Ditolak'
          ).length,
        },
      ],
      officerName: activeOfficer,
    };
  };

  const handleExportExcel = () => {
    const doc = buildPrintDoc();
    const fname =
      mode === 'report-inventory'
        ? `Laporan_Inventaris_${getTodayISO()}.xlsx`
        : mode === 'report-item-loans'
          ? `Laporan_Peminjaman_Barang_${getTodayISO()}.xlsx`
          : `Laporan_Peminjaman_Lab_${getTodayISO()}.xlsx`;
    exportGenericExcel(doc.title, appData.schoolSettings.schoolName, doc.columns, doc.rows, fname);
    onNotify(`File Excel "${fname}" berhasil diunduh.`, 'success');
  };

  const doc = buildPrintDoc();

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base sm:text-lg">{doc.title}</h3>
          <p className="text-xs text-slate-500">{doc.subtitle}</p>
        </div>
        <ReportActionBar
          onPreview={() => onOpenPreview(doc, handleExportExcel)}
          onPrint={() => onDirectPrint(doc)}
          onDownloadPdf={() => onDirectPrint(doc)}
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
            placeholder="Cari..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>

        {mode === 'report-inventory' && (
          <>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Kategori</option>
              {appData.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filterLocation}
              onChange={(e) => setFilterLocation(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Sumber &amp; Lokasi</option>
              <optgroup label="Filter Sumber Barang">
                <option value="source:school">Inventaris Umum Sekolah</option>
                <option value="source:lab">Laboratorium Komputer (Semua Lab 1–5)</option>
              </optgroup>
              <optgroup label="Filter Lokasi Ruangan">
                {locationOptions.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </optgroup>
            </select>
            <select
              value={filterCondition}
              onChange={(e) => setFilterCondition(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Kondisi</option>
              {ASSET_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </>
        )}

        {mode === 'report-item-loans' && (
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          >
            <option value="all">Semua Status</option>
            {ITEM_LOAN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}

        {mode === 'report-lab-loans' && (
          <>
            <select
              value={filterLab}
              onChange={(e) => setFilterLab(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Laboratorium</option>
              {labs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Status</option>
              {LAB_LOAN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </>
        )}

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

      {/* Summary Strip */}
      {doc.summaryPairs && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {doc.summaryPairs.map((p) => (
            <div key={p.label} className="bg-white p-4 rounded-2xl border border-slate-200">
              <span className="text-xs text-slate-500 font-medium">{p.label}</span>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{p.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                {doc.columns.map((col) => (
                  <th key={col} className="py-3.5 px-3">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doc.rows.length === 0 ? (
                <tr>
                  <td colSpan={doc.columns.length} className="py-10 text-center text-slate-400">
                    Tidak ada data laporan untuk filter yang dipilih.
                  </td>
                </tr>
              ) : (
                doc.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-3 px-3">
                        {cell}
                      </td>
                    ))}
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
