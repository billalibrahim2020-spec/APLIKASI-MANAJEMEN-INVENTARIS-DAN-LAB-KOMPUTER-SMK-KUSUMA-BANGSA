import { Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { COMPONENTS } from '../constants';
import { AppData, InspectionSession, LabConfig, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import {
  computeSessionDeviceMetrics,
  exportGenericExcel,
  getTotalSystemPCs,
} from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface ReportsViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onOpenSession: (session: InspectionSession) => void;
  onPrintSession: (session: InspectionSession) => void;
  onDeleteSession: (sessionKey: string) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onConfirmAction: (opts: {
    title: string;
    subtitle: string;
    message: string;
    confirmText: string;
    isDanger?: boolean;
    onConfirm: () => void;
  }) => void;
}

type ReportTab = 'history' | 'damaged' | 'missing';

export function ReportsView({
  appData,
  labs,
  activeOfficer,
  onOpenSession,
  onPrintSession,
  onDeleteSession,
  onOpenPreview,
  onDirectPrint,
  onNotify,
  onConfirmAction,
}: ReportsViewProps) {
  const [filterLab, setFilterLab] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [activeTab, setActiveTab] = useState<ReportTab>('history');

  const totalPCs = getTotalSystemPCs(labs);

  const resetFilters = () => {
    setFilterLab('all');
    setFilterDate('');
    setFilterMonth('');
    setFilterSearch('');
  };

  const {
    filteredSessions,
    damagedList,
    missingList,
    cBaik,
    cRusak,
    cHilang,
    cPerbaikan,
    cDipindah,
    totalComp,
  } = useMemo(() => {
    let sessions = Object.values(appData.sessions);

    if (filterLab !== 'all') sessions = sessions.filter((s) => s.labId === filterLab);
    if (filterDate) sessions = sessions.filter((s) => s.date === filterDate);
    if (filterMonth) sessions = sessions.filter((s) => s.date.startsWith(filterMonth));
    if (filterSearch.trim()) {
      const q = filterSearch.trim().toLowerCase();
      sessions = sessions.filter((s) => {
        const matchMeta =
          s.labName.toLowerCase().includes(q) ||
          (s.officer && s.officer.toLowerCase().includes(q)) ||
          (s.generalNotes && s.generalNotes.toLowerCase().includes(q));
        const matchPC = s.pcs.some(
          (pc) =>
            pc.pcNumber.toLowerCase().includes(q) || (pc.note && pc.note.toLowerCase().includes(q))
        );
        return matchMeta || matchPC;
      });
    }

    sessions.sort((a, b) => b.date.localeCompare(a.date));

    let baik = 0,
      rusak = 0,
      hilang = 0,
      perbaikan = 0,
      dipindah = 0;

    const damaged: {
      key: string;
      date: string;
      labShort: string;
      pcNumber: string;
      items: string;
      note: string;
      officer: string;
    }[] = [];

    const missing: {
      key: string;
      date: string;
      labShort: string;
      pcNumber: string;
      items: string;
      note: string;
      officer: string;
    }[] = [];

    sessions.forEach((sess) => {
      sess.pcs.forEach((pc) => {
        const brokenComps: string[] = [];
        const missingComps: string[] = [];

        COMPONENTS.forEach((c) => {
          const val = pc.components[c.id];
          if (val === 'Baik') baik++;
          else if (val === 'Rusak') {
            rusak++;
            brokenComps.push(`${c.label} (Rusak)`);
          } else if (val === 'Perbaikan') {
            perbaikan++;
            brokenComps.push(`${c.label} (Perbaikan)`);
          } else if (val === 'Tidak Ada / Hilang') {
            hilang++;
            missingComps.push(`${c.label} (Hilang)`);
          } else if (val === 'Dipindah') {
            dipindah++;
            missingComps.push(`${c.label} (Dipindah)`);
          }
        });

        if (brokenComps.length > 0) {
          damaged.push({
            key: `${sess.sessionKey}_${pc.index}_dmg`,
            date: sess.date,
            labShort: sess.labShortName,
            pcNumber: pc.pcNumber,
            items: brokenComps.join(', '),
            note: pc.note || '-',
            officer: sess.officer,
          });
        }
        if (missingComps.length > 0) {
          missing.push({
            key: `${sess.sessionKey}_${pc.index}_miss`,
            date: sess.date,
            labShort: sess.labShortName,
            pcNumber: pc.pcNumber,
            items: missingComps.join(', '),
            note: pc.note || '-',
            officer: sess.officer,
          });
        }
      });

      (sess.extraDevices || []).forEach((ext) => {
        if (ext.condition === 'Rusak Ringan' || ext.condition === 'Rusak Berat') {
          damaged.push({
            key: `${sess.sessionKey}_${ext.unitId}_ext_dmg`,
            date: sess.date,
            labShort: sess.labShortName,
            pcNumber: `${ext.deviceName} (${ext.inventoryCode})`,
            items: `${ext.deviceType} (${ext.condition})`,
            note: ext.note || '-',
            officer: sess.officer,
          });
        }
      });
    });

    return {
      filteredSessions: sessions,
      damagedList: damaged,
      missingList: missing,
      cBaik: baik,
      cRusak: rusak,
      cHilang: hilang,
      cPerbaikan: perbaikan,
      cDipindah: dipindah,
      totalComp: baik + rusak + hilang + perbaikan + dipindah,
    };
  }, [appData.sessions, filterDate, filterLab, filterMonth, filterSearch]);

  const pctBaik = totalComp ? ((cBaik / totalComp) * 100).toFixed(1) : '0';
  const pctRusak = totalComp ? (((cRusak + cPerbaikan) / totalComp) * 100).toFixed(1) : '0';
  const pctHilang = totalComp ? (((cHilang + cDipindah) / totalComp) * 100).toFixed(1) : '0';

  const confirmDelete = (sess: InspectionSession) => {
    onConfirmAction({
      title: 'Hapus Riwayat Pemeriksaan?',
      subtitle: `${sess.labName} · ${formatIndoDateFull(sess.date)}`,
      message: 'Data pemeriksaan pada tanggal tersebut akan dihapus permanen. Lanjutkan?',
      confirmText: 'Hapus Permanen',
      isDanger: true,
      onConfirm: () => onDeleteSession(sess.sessionKey),
    });
  };

  const buildPrintDocument = (): UniversalPrintDocument => {
    if (activeTab === 'damaged') {
      return {
        title: 'LAPORAN HASIL PEMERIKSAAN LAB — PERANGKAT RUSAK & PERBAIKAN',
        subtitle: 'Daftar Komponen & Perangkat Lab Komputer Bermasalah',
        orientation: 'landscape',
        periodLabel: filterDate || filterMonth || 'Semua Periode',
        columns: ['No', 'Tanggal', 'Lab & Perangkat', 'Komponen / Jenis', 'Catatan', 'Petugas'],
        rows: damagedList.map((d, idx) => [
          idx + 1,
          formatIndoDateFull(d.date),
          `${d.labShort} — ${d.pcNumber}`,
          d.items,
          d.note,
          d.officer,
        ]),
        signatureMode: 'three',
        officerName: activeOfficer,
      };
    }

    if (activeTab === 'missing') {
      return {
        title: 'LAPORAN HASIL PEMERIKSAAN LAB — KOMPONEN HILANG & DIPINDAH',
        subtitle: 'Daftar Komponen Lab Komputer Tidak Ada / Dipindah',
        orientation: 'landscape',
        periodLabel: filterDate || filterMonth || 'Semua Periode',
        columns: ['No', 'Tanggal', 'Lab & No. PC', 'Komponen', 'Catatan', 'Petugas'],
        rows: missingList.map((m, idx) => [
          idx + 1,
          formatIndoDateFull(m.date),
          `${m.labShort} — ${m.pcNumber}`,
          m.items,
          m.note,
          m.officer,
        ]),
        signatureMode: 'three',
        officerName: activeOfficer,
      };
    }

    const aggMetrics = filteredSessions.reduce(
      (acc, s) => {
        const m = computeSessionDeviceMetrics(s);
        acc.total += m.totalDevices;
        acc.inspected += m.inspectedCount;
        acc.baik += m.baikCount;
        acc.ringan += m.rusakRinganCount;
        acc.berat += m.rusakBeratCount;
        acc.belum += m.belumDiperiksaCount;
        return acc;
      },
      { total: 0, inspected: 0, baik: 0, ringan: 0, berat: 0, belum: 0 }
    );

    return {
      title: 'LAPORAN HASIL PEMERIKSAAN LABORATORIUM KOMPUTER',
      subtitle: 'Rekapitulasi Riwayat Pemeriksaan Perangkat Labkom (Mengikuti Inventaris Terbaru)',
      orientation: 'landscape',
      periodLabel: filterDate || filterMonth || 'Semua Periode',
      columns: [
        'No',
        'Tanggal',
        'Nama Laboratorium',
        'Total Perangkat',
        'Diperiksa',
        'Baik',
        'Rusak Ringan',
        'Rusak Berat',
        'Belum Diperiksa',
        'Petugas',
        'Status',
      ],
      rows: filteredSessions.map((s, idx) => {
        const m = computeSessionDeviceMetrics(s);
        return [
          idx + 1,
          formatIndoDateFull(s.date),
          s.labName,
          m.totalDevices,
          m.inspectedCount,
          m.baikCount,
          m.rusakRinganCount,
          m.rusakBeratCount,
          m.belumDiperiksaCount,
          s.officer,
          s.status,
        ];
      }),
      summaryPairs: [
        { label: 'Total Perangkat', value: aggMetrics.total },
        { label: 'Perangkat Diperiksa', value: aggMetrics.inspected },
        { label: 'Baik / Ringan / Berat', value: `${aggMetrics.baik} / ${aggMetrics.ringan} / ${aggMetrics.berat}` },
        { label: 'Belum Diperiksa', value: aggMetrics.belum },
      ],
      signatureMode: 'three',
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
      `Hasil_Pemeriksaan_Lab_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Hasil Pemeriksaan Lab berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Filter & Print Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Hasil Pemeriksaan Lab &amp; Riwayat
            </h3>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-blue-700 hover:underline font-semibold"
            >
              Reset Filter
            </button>
          </div>
          <ReportActionBar
            onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
            onPrint={() => onDirectPrint(buildPrintDocument())}
            onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
            onExportExcel={handleExportExcel}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Laboratorium
            </label>
            <select
              value={filterLab}
              onChange={(e) => setFilterLab(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-slate-50"
            >
              <option value="all">Semua Laboratorium (5 Lab · {totalPCs} PC)</option>
              {labs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.shortName} ({l.count} PC)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tanggal Spesifik
            </label>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Bulan &amp; Tahun
            </label>
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Pencarian Cepat
            </label>
            <div className="relative">
              <input
                type="text"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                placeholder="PC, Petugas, Catatan..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </div>
        </div>
      </div>

      {/* Percentage Summary Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h4 className="text-xs font-bold text-slate-500 mb-3">
          Persentase Kondisi Berdasarkan Filter
        </h4>
        <div className="space-y-3">
          <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex">
            <div
              className="bg-emerald-500 h-full transition-all"
              style={{ width: `${pctBaik}%` }}
            />
            <div
              className="bg-red-500 h-full transition-all"
              style={{ width: `${pctRusak}%` }}
            />
            <div
              className="bg-slate-800 h-full transition-all"
              style={{ width: `${pctHilang}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs font-semibold tabular-nums">
            <span className="text-emerald-700">
              Baik: {cBaik} ({pctBaik}%)
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-red-700">
              Rusak &amp; Perbaikan: {cRusak + cPerbaikan} ({pctRusak}%)
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-800">
              Hilang &amp; Dipindah: {cHilang + cDipindah} ({pctHilang}%)
            </span>
            <span className="text-slate-500 ml-auto">
              Total Komponen Terfilter: {totalComp}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
            activeTab === 'history'
              ? 'bg-blue-700 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Riwayat Pemeriksaan ({filteredSessions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('damaged')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
            activeTab === 'damaged'
              ? 'bg-blue-700 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Daftar PC Rusak &amp; Perbaikan ({damagedList.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('missing')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
            activeTab === 'missing'
              ? 'bg-blue-700 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Komponen Hilang &amp; Dipindah ({missingList.length})
        </button>
      </div>

      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  <th className="py-3.5 px-4">Tanggal &amp; Hari</th>
                  <th className="py-3.5 px-4">Laboratorium</th>
                  <th className="py-3.5 px-4">Semester</th>
                  <th className="py-3.5 px-4">Petugas</th>
                  <th className="py-3.5 px-4">Ringkasan Kondisi</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Tidak ada riwayat pemeriksaan yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((s) => {
                    const m = computeSessionDeviceMetrics(s);
                    const isDone = s.status === 'Selesai';
                    return (
                      <tr key={s.sessionKey} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4 font-medium text-slate-800">
                          {formatIndoDateFull(s.date)}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-blue-900">{s.labName}</td>
                        <td className="py-3.5 px-4">Semester {s.semester}</td>
                        <td className="py-3.5 px-4">{s.officer}</td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <div className="font-semibold text-slate-800">
                            {m.totalDevices} Unit · {m.inspectedCount} Diperiksa ({m.belumDiperiksaCount} Belum)
                          </div>
                          <div className="text-[11px] mt-0.5">
                            <span className="text-emerald-700 font-semibold">{m.baikCount} Baik</span> ·{' '}
                            <span className="text-amber-700 font-semibold">{m.rusakRinganCount} Ringan</span> ·{' '}
                            <span className={m.rusakBeratCount > 0 ? 'text-red-600 font-bold' : 'text-slate-500'}>
                              {m.rusakBeratCount} Berat
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                              isDone
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenSession(s)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold transition"
                          >
                            Buka
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintSession(s)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
                          >
                            Cetak
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmDelete(s)}
                            className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold transition"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'damaged' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-red-50/70 border-b border-red-100 text-[11px] font-bold uppercase text-red-900">
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">Lab &amp; No. PC</th>
                  <th className="py-3.5 px-4">Komponen Bermasalah</th>
                  <th className="py-3.5 px-4">Catatan Kerusakan</th>
                  <th className="py-3.5 px-4">Petugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {damagedList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Tidak ada perangkat rusak atau dalam perbaikan pada filter ini.
                    </td>
                  </tr>
                ) : (
                  damagedList.map((d) => (
                    <tr key={d.key} className="hover:bg-red-50/30">
                      <td className="py-3 px-4 text-slate-600">
                        {formatIndoDateFull(d.date)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {d.labShort} — {d.pcNumber}
                      </td>
                      <td className="py-3 px-4 text-red-700 font-semibold">{d.items}</td>
                      <td className="py-3 px-4 text-slate-700">{d.note}</td>
                      <td className="py-3 px-4 text-slate-600">{d.officer}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'missing' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-800">
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">Lab &amp; No. PC</th>
                  <th className="py-3.5 px-4">Komponen Hilang / Dipindah</th>
                  <th className="py-3.5 px-4">Catatan</th>
                  <th className="py-3.5 px-4">Petugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {missingList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Tidak ada komponen hilang atau dipindah pada filter ini.
                    </td>
                  </tr>
                ) : (
                  missingList.map((m) => (
                    <tr key={m.key} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-slate-600">
                        {formatIndoDateFull(m.date)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {m.labShort} — {m.pcNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-semibold">{m.items}</td>
                      <td className="py-3 px-4 text-slate-700">{m.note}</td>
                      <td className="py-3 px-4 text-slate-600">{m.officer}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
