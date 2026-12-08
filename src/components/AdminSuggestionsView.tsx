import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Filter,
  History,
  Loader2,
  MessageSquareWarning,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { SARAN_LAB_OPTIONS, SARAN_STATUS_OPTIONS } from '../constants';
import { saveSuggestionFollowUp } from '../firebase/suggestionsService';
import { getFirebaseErrorMessage } from '../firebase/errors';
import {
  UserSuggestionLabLabel,
  UserSuggestionReport,
  UserSuggestionStatus,
} from '../types';

interface AdminSuggestionsViewProps {
  reports: UserSuggestionReport[];
  activeOfficer: string;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function getStatusBadgeClass(status: UserSuggestionStatus): string {
  switch (status) {
    case 'Menunggu Pemeriksaan':
      return 'bg-amber-100 text-amber-800 border-amber-300';
    case 'Sedang Diperiksa':
      return 'bg-sky-100 text-sky-800 border-sky-300';
    case 'Dalam Perbaikan':
      return 'bg-indigo-100 text-indigo-800 border-indigo-300';
    case 'Selesai Diperbaiki':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'Tidak Dapat Diperbaiki':
      return 'bg-red-100 text-red-800 border-red-300';
    case 'Laporan Ditolak':
      return 'bg-slate-200 text-slate-700 border-slate-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

function formatDateTimeID(isoStr: string): string {
  if (!isoStr) return '-';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminSuggestionsView({
  reports,
  activeOfficer,
  onNotify,
}: AdminSuggestionsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLab, setFilterLab] = useState<'ALL' | UserSuggestionLabLabel>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | UserSuggestionStatus>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const [detailReportId, setDetailReportId] = useState<string | null>(null);
  const [solveReportId, setSolveReportId] = useState<string | null>(null);

  // Problem solving modal state
  const [formStatus, setFormStatus] = useState<UserSuggestionStatus>('Sedang Diperiksa');
  const [formInspectionNotes, setFormInspectionNotes] = useState('');
  const [formRepairAction, setFormRepairAction] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const summary = useMemo(() => {
    const total = reports.length;
    const waiting = reports.filter((r) => r.status === 'Menunggu Pemeriksaan').length;
    const inProgress = reports.filter(
      (r) => r.status === 'Sedang Diperiksa' || r.status === 'Dalam Perbaikan'
    ).length;
    const resolved = reports.filter((r) => r.status === 'Selesai Diperbaiki').length;
    return { total, waiting, inProgress, resolved };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reports.filter((r) => {
      if (filterLab !== 'ALL' && r.laboratorium !== filterLab) return false;
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (q) {
        const matchesName = r.namaPengguna.toLowerCase().includes(q);
        const matchesNo = r.nomorLaporan.toLowerCase().includes(q);
        const matchesDevice = r.nomorPerangkat.toLowerCase().includes(q);
        const matchesNote = r.catatanKerusakan.toLowerCase().includes(q);
        if (!matchesName && !matchesNo && !matchesDevice && !matchesNote) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const ta = new Date(a.tanggalLaporan || a.createdAt).getTime() || 0;
      const tb = new Date(b.tanggalLaporan || b.createdAt).getTime() || 0;
      return sortOrder === 'desc' ? tb - ta : ta - tb;
    });
    return list;
  }, [reports, searchQuery, filterLab, filterStatus, sortOrder]);

  const detailReport = useMemo(
    () => (detailReportId ? reports.find((r) => r.id === detailReportId) || null : null),
    [detailReportId, reports]
  );

  const solveReport = useMemo(
    () => (solveReportId ? reports.find((r) => r.id === solveReportId) || null : null),
    [solveReportId, reports]
  );

  const openProblemSolving = (report: UserSuggestionReport) => {
    setSolveReportId(report.id);
    setFormStatus(
      report.status === 'Menunggu Pemeriksaan' ? 'Sedang Diperiksa' : report.status
    );
    setFormInspectionNotes(report.catatanPemeriksaan || '');
    setFormRepairAction(report.tindakanPerbaikan || '');
  };

  const handleSaveFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!solveReport || savingFollowUp) return;

    setSavingFollowUp(true);
    try {
      await saveSuggestionFollowUp(solveReport, {
        status: formStatus,
        catatanPemeriksaan: formInspectionNotes,
        tindakanPerbaikan: formRepairAction,
        namaAdmin: activeOfficer,
      });
      onNotify(
        `Tindak lanjut laporan ${solveReport.nomorLaporan} berhasil disimpan (${formStatus}).`,
        'success'
      );
      setSolveReportId(null);
    } catch (err) {
      const msg =
        err instanceof Error && !('code' in err)
          ? err.message
          : getFirebaseErrorMessage(err);
      onNotify(`Gagal menyimpan tindak lanjut: ${msg}`, 'error');
    } finally {
      setSavingFollowUp(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Total Laporan Masuk</span>
            <ClipboardList className="w-4 h-4 text-blue-700 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{summary.total}</p>
          <p className="text-[11px] text-slate-500 mt-1">Catatan guru &amp; siswa</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-amber-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-amber-700">Menunggu Pemeriksaan</span>
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 tabular-nums">{summary.waiting}</p>
          <p className="text-[11px] text-amber-700 mt-1">Perlu segera dicek</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-sky-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-sky-700">Sedang Diproses</span>
            <Wrench className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-sky-700 tabular-nums">
            {summary.inProgress}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Diperiksa / diperbaiki</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-emerald-700">Selesai Diperbaiki</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 tabular-nums">
            {summary.resolved}
          </p>
          <p className="text-[11px] text-emerald-700 mt-1">Perangkat kembali siap</p>
        </div>
      </div>

      {/* Filter & Search Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">Filter &amp; Pencarian Laporan</h3>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Menampilkan {filteredReports.length} dari {reports.length} laporan
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pengguna / no. laporan..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={filterLab}
            onChange={(e) => setFilterLab(e.target.value as 'ALL' | UserSuggestionLabLabel)}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Laboratorium</option>
            {SARAN_LAB_OPTIONS.map((opt) => (
              <option key={opt.labLabel} value={opt.labLabel}>
                {opt.labLabel}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | UserSuggestionStatus)}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Status Penanganan</option>
            {SARAN_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc')}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="desc">Urutkan: Tanggal Terbaru</option>
            <option value="asc">Urutkan: Tanggal Terlama</option>
          </select>
        </div>
      </div>

      {/* Reports Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Daftar Saran Pengguna &amp; Laporan Kerusakan
            </h3>
            <p className="text-xs text-slate-500">
              Data diperbarui otomatis secara real-time ketika guru atau siswa mengirim catatan baru
            </p>
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MessageSquareWarning className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              {reports.length === 0
                ? 'Belum ada laporan saran pengguna yang masuk.'
                : 'Tidak ada laporan yang sesuai dengan filter saat ini.'}
            </p>
            <p className="text-xs text-slate-500">
              Laporan yang dikirim guru atau siswa melalui halaman publik akan langsung tampil di
              sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">No. Laporan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Nama Pengguna</th>
                  <th className="py-3 px-4 whitespace-nowrap">Laboratorium</th>
                  <th className="py-3 px-4 whitespace-nowrap">Komputer / Perangkat</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tanggal &amp; Waktu</th>
                  <th className="py-3 px-4 min-w-[220px]">Catatan Kerusakan / Saran</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status Penanganan</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredReports.map((report) => (
                  <tr key={report.id} className="hover:bg-slate-50/70 transition align-top">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {report.nomorLaporan}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                      {report.namaPengguna}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700 whitespace-nowrap">
                      {report.laboratorium}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 max-w-[180px]">
                      <span className="line-clamp-2">{report.nomorPerangkat}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDateTimeID(report.tanggalLaporan || report.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 max-w-xs">
                      <p className="line-clamp-2" title={report.catatanKerusakan}>
                        {report.catatanKerusakan}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-bold ${getStatusBadgeClass(
                          report.status
                        )}`}
                      >
                        {report.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailReportId(report.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openProblemSolving(report)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-[11px] transition inline-flex items-center gap-1"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Problem Solving</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail & Riwayat Penanganan Modal */}
      {detailReport && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                  Detail Laporan &amp; Riwayat Penanganan
                </p>
                <h3 className="text-base font-bold">{detailReport.nomorLaporan}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailReportId(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
                aria-label="Tutup detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Original User Report Info */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 text-sm">
                    Catatan Asli Pengguna
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-bold ${getStatusBadgeClass(
                      detailReport.status
                    )}`}
                  >
                    {detailReport.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                  <div>
                    <p className="text-[11px] text-slate-500">Nama Pengguna</p>
                    <p className="font-semibold text-slate-900">{detailReport.namaPengguna}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Tanggal &amp; Waktu Masuk</p>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {formatDateTimeID(detailReport.tanggalLaporan || detailReport.createdAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Laboratorium</p>
                    <p className="font-semibold text-slate-900">{detailReport.laboratorium}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Nomor Komputer / Perangkat</p>
                    <p className="font-semibold text-slate-900">{detailReport.nomorPerangkat}</p>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500 mb-1">
                    Catatan Kerusakan / Saran Perbaikan
                  </p>
                  <p className="p-3 rounded-xl bg-white border border-slate-200 text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {detailReport.catatanKerusakan}
                  </p>
                </div>
              </div>

              {/* Latest Admin Resolution */}
              {detailReport.tanggalTindakLanjut && (
                <div className="bg-blue-50/70 rounded-2xl border border-blue-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-blue-950 text-sm">
                      Tindak Lanjut Terakhir Admin
                    </span>
                    <span className="text-[11px] text-blue-800 tabular-nums">
                      {formatDateTimeID(detailReport.tanggalTindakLanjut)}
                    </span>
                  </div>
                  <p className="text-slate-700">
                    Petugas Penindak Lanjut:{' '}
                    <strong className="text-slate-900">{detailReport.namaAdmin || '-'}</strong>
                  </p>
                  {detailReport.catatanPemeriksaan && (
                    <div>
                      <p className="text-[11px] font-semibold text-blue-900">Catatan Pemeriksaan</p>
                      <p className="text-slate-800 whitespace-pre-wrap mt-0.5">
                        {detailReport.catatanPemeriksaan}
                      </p>
                    </div>
                  )}
                  {detailReport.tindakanPerbaikan && (
                    <div>
                      <p className="text-[11px] font-semibold text-blue-900">Tindakan Perbaikan</p>
                      <p className="text-slate-800 whitespace-pre-wrap mt-0.5">
                        {detailReport.tindakanPerbaikan}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Complete Timeline History */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-700" />
                  <h4 className="font-bold text-slate-900 text-sm">Riwayat Penanganan</h4>
                </div>

                <div className="space-y-3 border-l-2 border-slate-200 pl-4 ml-1.5">
                  <div className="relative bg-white border border-slate-200 rounded-xl p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-slate-900">Laporan Diterima Sistem</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {formatDateTimeID(detailReport.tanggalLaporan || detailReport.createdAt)}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      Status awal: <strong>Menunggu Pemeriksaan</strong> · Pelapor:{' '}
                      {detailReport.namaPengguna}
                    </p>
                  </div>

                  {(detailReport.riwayatPenanganan || []).length === 0 ? (
                    <p className="text-slate-400 italic py-1">
                      Belum ada catatan tindak lanjut dari admin.
                    </p>
                  ) : (
                    detailReport.riwayatPenanganan.map((entry, idx) => (
                      <div
                        key={`${detailReport.id}_hist_${idx}`}
                        className="relative bg-white border border-slate-200 rounded-xl p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {entry.statusSebelumnya} &rarr; {entry.statusBaru}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDateTimeID(entry.tanggalTindakLanjut)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Petugas: <strong className="text-slate-800">{entry.namaAdmin}</strong>
                        </p>
                        {entry.catatanPemeriksaan && (
                          <p className="text-slate-700">
                            <span className="font-semibold">Pemeriksaan:</span>{' '}
                            {entry.catatanPemeriksaan}
                          </p>
                        )}
                        {entry.tindakanPerbaikan && (
                          <p className="text-slate-700">
                            <span className="font-semibold">Tindakan:</span>{' '}
                            {entry.tindakanPerbaikan}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDetailReportId(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailReport;
                  setDetailReportId(null);
                  openProblemSolving(target);
                }}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Problem Solving</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Problem Solving Modal */}
      {solveReport && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-blue-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  Tindak Lanjut &amp; Problem Solving
                </p>
                <h3 className="text-base font-bold">{solveReport.nomorLaporan}</h3>
              </div>
              <button
                type="button"
                disabled={savingFollowUp}
                onClick={() => setSolveReportId(null)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-blue-800"
                aria-label="Tutup modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFollowUp} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-bold text-slate-900">
                  {solveReport.namaPengguna} · {solveReport.laboratorium} ·{' '}
                  {solveReport.nomorPerangkat}
                </p>
                <p className="text-slate-600 leading-relaxed">{solveReport.catatanKerusakan}</p>
              </div>

              <div>
                <label
                  htmlFor="ps-status"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Status Penanganan <span className="text-red-600">*</span>
                </label>
                <select
                  id="ps-status"
                  required
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as UserSuggestionStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {SARAN_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ps-pemeriksaan"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Catatan Pemeriksaan Admin
                </label>
                <textarea
                  id="ps-pemeriksaan"
                  rows={3}
                  maxLength={2000}
                  value={formInspectionNotes}
                  onChange={(e) => setFormInspectionNotes(e.target.value)}
                  placeholder="Hasil pengecekan kondisi perangkat/jaringan oleh petugas..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
                />
              </div>

              <div>
                <label
                  htmlFor="ps-tindakan"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Tindakan Perbaikan
                </label>
                <textarea
                  id="ps-tindakan"
                  rows={3}
                  maxLength={2000}
                  value={formRepairAction}
                  onChange={(e) => setFormRepairAction(e.target.value)}
                  placeholder="Langkah perbaikan yang dilakukan (mis. ganti kabel power, instal ulang driver, perbaikan mouse)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-[11px] text-slate-500">Nama Admin / Petugas</p>
                  <p className="font-bold text-slate-900">{activeOfficer}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Tanggal Tindak Lanjut</p>
                  <p className="font-bold text-slate-900">Otomatis dicatat saat disimpan</p>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingFollowUp}
                  onClick={() => setSolveReportId(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFollowUp}
                  className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-bold flex items-center gap-2"
                >
                  {savingFollowUp ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Tindak Lanjut</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
