import {
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  Play,
  Plus,
  Search,
  XCircle,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { LAB_LOAN_STATUSES } from '../constants';
import {
  AppData,
  LabConfig,
  LabId,
  LabLoan,
  LabLoanStatus,
  UniversalPrintDocument,
} from '../types';
import { formatIndoDateFull, getTodayISO, parseLocalDate } from '../utils/dateUtils';
import {
  exportGenericExcel,
  generateLabBookingNo,
  hasLabScheduleConflict,
} from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface LabLoansViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onCreateLabLoan: (
    payload: Omit<LabLoan, 'id' | 'bookingNo' | 'createdAt' | 'updatedAt'>
  ) => void;
  onUpdateLabLoanStatus: (bookingId: string, status: LabLoanStatus) => void;
  onPrintBeritaAcara: (booking: LabLoan) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type ScheduleTab = 'daily' | 'weekly' | 'monthly' | 'calendar';

const LAB_LOAN_STYLE: Record<LabLoanStatus, string> = {
  'Sudah Dipesan': 'bg-blue-100 text-blue-800',
  'Sedang Digunakan': 'bg-amber-100 text-amber-800',
  'Selesai Digunakan': 'bg-emerald-100 text-emerald-800',
  Dibatalkan: 'bg-slate-200 text-slate-600',
  Ditolak: 'bg-red-100 text-red-700',
};

export function LabLoansView({
  appData,
  labs,
  activeOfficer,
  onCreateLabLoan,
  onUpdateLabLoanStatus,
  onPrintBeritaAcara,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: LabLoansViewProps) {
  const todayISO = getTodayISO();
  const [showForm, setShowForm] = useState(false);
  const [scheduleTab, setScheduleTab] = useState<ScheduleTab>('daily');
  const [focusDate, setFocusDate] = useState<string>(todayISO);
  const [focusMonth, setFocusMonth] = useState<string>(todayISO.slice(0, 7));

  // Form fields
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerIdNo, setBorrowerIdNo] = useState('');
  const [borrowerRole, setBorrowerRole] = useState('');
  const [labId, setLabId] = useState<LabId>('lab1');
  const [useDate, setUseDate] = useState(todayISO);
  const [startTime, setStartTime] = useState('07:30');
  const [endTime, setEndTime] = useState('09:30');
  const [participantCount, setParticipantCount] = useState(20);
  const [subjectOrActivity, setSubjectOrActivity] = useState('');
  const [purpose, setPurpose] = useState('');
  const [approvedBy, setApprovedBy] = useState(activeOfficer);
  const [notes, setNotes] = useState('');

  // Filters for table
  const [filterLab, setFilterLab] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [search, setSearch] = useState('');

  const nextBookingNo = useMemo(
    () => generateLabBookingNo(appData.labLoans),
    [appData.labLoans]
  );

  const conflictBooking = useMemo(
    () => hasLabScheduleConflict(appData.labLoans, labId, useDate, startTime, endTime),
    [appData.labLoans, endTime, labId, startTime, useDate]
  );

  const selectedLabMeta = labs.find((l) => l.id === labId) || labs[0];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!borrowerName.trim()) {
      onNotify('Nama peminjam / penanggung jawab wajib diisi.', 'error');
      return;
    }
    if (selectedLabMeta.status === 'Tidak Dapat Digunakan') {
      onNotify(`${selectedLabMeta.name} berstatus Tidak Dapat Digunakan.`, 'error');
      return;
    }
    if (startTime >= endTime) {
      onNotify('Jam selesai harus lebih akhir daripada jam mulai.', 'error');
      return;
    }
    const conflict = hasLabScheduleConflict(
      appData.labLoans,
      labId,
      useDate,
      startTime,
      endTime
    );
    if (conflict) {
      onNotify(
        `Jadwal bentrok! ${selectedLabMeta.name} sudah dipesan oleh ${conflict.borrowerName} pukul ${conflict.startTime}–${conflict.endTime}.`,
        'error'
      );
      return;
    }

    onCreateLabLoan({
      borrowerName: borrowerName.trim(),
      borrowerIdNo: borrowerIdNo.trim() || undefined,
      borrowerRole: borrowerRole.trim() || '-',
      labId: selectedLabMeta.id,
      labName: selectedLabMeta.name,
      useDate,
      startTime,
      endTime,
      participantCount: Number(participantCount) || 1,
      subjectOrActivity: subjectOrActivity.trim() || '-',
      purpose: purpose.trim() || '-',
      approvedBy: approvedBy.trim() || activeOfficer,
      notes: notes.trim(),
      status: 'Sudah Dipesan',
    });

    setBorrowerName('');
    setBorrowerIdNo('');
    setBorrowerRole('');
    setSubjectOrActivity('');
    setPurpose('');
    setNotes('');
    setShowForm(false);
  };

  // Filtered bookings for schedule view
  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appData.labLoans
      .filter((b) => {
        if (filterLab !== 'all' && b.labId !== filterLab) return false;
        if (filterStatus !== 'all' && b.status !== filterStatus) return false;
        if (q) {
          const match =
            b.borrowerName.toLowerCase().includes(q) ||
            b.labName.toLowerCase().includes(q) ||
            b.subjectOrActivity.toLowerCase().includes(q) ||
            b.purpose.toLowerCase().includes(q) ||
            b.bookingNo.toLowerCase().includes(q);
          if (!match) return false;
        }

        if (scheduleTab === 'daily') {
          return b.useDate === focusDate;
        }
        if (scheduleTab === 'weekly') {
          const base = parseLocalDate(focusDate);
          const day = base.getDay();
          const diffToMon = day === 0 ? -6 : 1 - day;
          const monday = new Date(base);
          monday.setDate(base.getDate() + diffToMon);
          const sunday = new Date(monday);
          sunday.setDate(monday.getDate() + 6);
          const monIso = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
          const sunIso = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
          return b.useDate >= monIso && b.useDate <= sunIso;
        }
        if (scheduleTab === 'monthly' || scheduleTab === 'calendar') {
          return b.useDate.startsWith(focusMonth);
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        if (a.useDate !== b.useDate) return a.useDate.localeCompare(b.useDate);
        return a.startTime.localeCompare(b.startTime);
      });
  }, [appData.labLoans, filterLab, filterStatus, focusDate, focusMonth, scheduleTab, search]);

  // Calendar days grid for current focusMonth
  const calendarDays = useMemo(() => {
    const [year, month] = focusMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstDayWeekday = new Date(year, month - 1, 1).getDay(); // 0=Sun
    const offset = firstDayWeekday === 0 ? 6 : firstDayWeekday - 1; // Mon=0
    const cells: { iso: string | null; dayNum?: number; bookings: LabLoan[] }[] = [];

    for (let i = 0; i < offset; i++) {
      cells.push({ iso: null, bookings: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayBookings = appData.labLoans.filter(
        (b) => b.useDate === iso && b.status !== 'Dibatalkan' && b.status !== 'Ditolak'
      );
      cells.push({ iso, dayNum: d, bookings: dayBookings });
    }
    return cells;
  }, [appData.labLoans, focusMonth]);

  const buildPrintDocument = (): UniversalPrintDocument => {
    const columns = [
      'No',
      'Nama Peminjam',
      'Laboratorium',
      'Tanggal Penggunaan',
      'Jam Mulai',
      'Jam Selesai',
      'Jumlah Peserta',
      'Keperluan',
      'Status',
    ];
    const rows = filteredBookings.map((b, idx) => [
      idx + 1,
      `${b.borrowerName}${b.borrowerRole && b.borrowerRole !== '-' ? ` (${b.borrowerRole})` : ''}`,
      b.labName,
      formatIndoDateFull(b.useDate),
      b.startTime,
      b.endTime,
      `${b.participantCount} Orang`,
      `${b.subjectOrActivity} · ${b.purpose}`,
      b.status,
    ]);
    return {
      title: 'LAPORAN PEMINJAMAN LABORATORIUM KOMPUTER',
      subtitle: 'Jadwal & Riwayat Penggunaan 5 Laboratorium Komputer',
      orientation: 'landscape',
      periodLabel:
        scheduleTab === 'daily'
          ? `Harian: ${formatIndoDateFull(focusDate)}`
          : scheduleTab === 'weekly'
            ? `Mingguan (${formatIndoDateFull(focusDate)})`
            : `Bulan ${focusMonth}`,
      columns,
      rows,
      summaryPairs: [
        { label: 'Total Jadwal', value: filteredBookings.length },
        {
          label: 'Dipesan / Aktif',
          value: filteredBookings.filter(
            (b) => b.status === 'Sudah Dipesan' || b.status === 'Sedang Digunakan'
          ).length,
        },
        {
          label: 'Selesai',
          value: filteredBookings.filter((b) => b.status === 'Selesai Digunakan').length,
        },
        {
          label: 'Batal / Tolak',
          value: filteredBookings.filter(
            (b) => b.status === 'Dibatalkan' || b.status === 'Ditolak'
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
      `Peminjaman_Lab_Komputer_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Peminjaman Lab Komputer berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base sm:text-lg">
            Peminjaman &amp; Jadwal 5 Laboratorium Komputer
          </h3>
          <p className="text-xs text-slate-500">
            Mencegah bentrok tanggal &amp; jam secara otomatis · Mendukung jadwal berbeda di hari
            yang sama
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
            <span>{showForm ? 'Tutup Form' : 'Pesan / Pinjam Lab'}</span>
          </button>
        </div>
      </div>

      {/* 5 Lab Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {labs.map((lab) => {
          const activeNow = appData.labLoans.find(
            (b) => b.labId === lab.id && b.useDate === todayISO && b.status === 'Sedang Digunakan'
          );
          const todayBookedCount = appData.labLoans.filter(
            (b) =>
              b.labId === lab.id &&
              b.useDate === todayISO &&
              (b.status === 'Sudah Dipesan' || b.status === 'Sedang Digunakan')
          ).length;

          const displayStatus =
            lab.status === 'Tidak Dapat Digunakan'
              ? 'Tidak Dapat Digunakan'
              : activeNow
                ? 'Sedang Digunakan'
                : todayBookedCount > 0
                  ? 'Sudah Dipesan'
                  : 'Tersedia';

          const badgeColor =
            displayStatus === 'Tersedia'
              ? 'bg-emerald-100 text-emerald-800'
              : displayStatus === 'Sedang Digunakan'
                ? 'bg-amber-100 text-amber-800'
                : displayStatus === 'Sudah Dipesan'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-red-100 text-red-800';

          return (
            <div key={lab.id} className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-slate-900 text-sm">{lab.name}</span>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${badgeColor}`}>
                  {displayStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {lab.count} Unit Komputer · {todayBookedCount} jadwal hari ini
              </p>
            </div>
          );
        })}
      </div>

      {/* Booking Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="font-bold text-slate-900 text-base">
                Formulir Peminjaman Laboratorium Komputer
              </h4>
              <p className="text-xs text-slate-500">
                Nomor Peminjaman Otomatis:{' '}
                <strong className="font-mono text-blue-800">{nextBookingNo}</strong>
              </p>
            </div>
          </div>

          {conflictBooking && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-semibold">
              Bentrok Jadwal Terdeteksi! {selectedLabMeta.name} pada{' '}
              {formatIndoDateFull(useDate)} sudah dipesan oleh{' '}
              <strong>{conflictBooking.borrowerName}</strong> pukul{' '}
              {conflictBooking.startTime} – {conflictBooking.endTime}. Silakan pilih jam lain atau
              lab lain.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Peminjam / Penanggung Jawab *
              </label>
              <input
                type="text"
                required
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
                placeholder="Nama lengkap guru / pembina"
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
                placeholder="Contoh: Guru Mapel TKJ / XII RPL 2"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Laboratorium Dipinjam *
              </label>
              <select
                value={labId}
                onChange={(e) => setLabId(e.target.value as LabId)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-slate-50 focus:bg-white"
              >
                {labs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.count} PC · {l.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Penggunaan *
              </label>
              <input
                type="date"
                required
                value={useDate}
                onChange={(e) => setUseDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jam Mulai *
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jam Selesai *
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jumlah Peserta *
              </label>
              <input
                type="number"
                min={1}
                required
                value={participantCount}
                onChange={(e) => setParticipantCount(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-slate-50 focus:bg-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mata Pelajaran atau Kegiatan *
              </label>
              <input
                type="text"
                required
                value={subjectOrActivity}
                onChange={(e) => setSubjectOrActivity(e.target.value)}
                placeholder="Contoh: Praktik Administrasi Sistem Jaringan"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Petugas Yang Menyetujui *
              </label>
              <input
                type="text"
                required
                value={approvedBy}
                onChange={(e) => setApprovedBy(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keperluan Penggunaan Lab *
              </label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Contoh: Uji Kompetensi Keahlian / ANBK / Pembelajaran Praktik"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Tambahan
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kebutuhan software / proyektor"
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
              disabled={Boolean(conflictBooking)}
              className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-400 text-white text-xs sm:text-sm font-semibold shadow-sm"
            >
              Simpan Jadwal Peminjaman Lab
            </button>
          </div>
        </form>
      )}

      {/* Schedule Mode Switcher & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['daily', 'Jadwal Harian'],
                ['weekly', 'Jadwal Mingguan'],
                ['monthly', 'Jadwal Bulanan'],
                ['calendar', 'Kalender Peminjaman'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setScheduleTab(id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                  scheduleTab === id
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(scheduleTab === 'daily' || scheduleTab === 'weekly') && (
              <input
                type="date"
                value={focusDate}
                onChange={(e) => setFocusDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
              />
            )}
            {(scheduleTab === 'monthly' || scheduleTab === 'calendar') && (
              <input
                type="month"
                value={focusMonth}
                onChange={(e) => setFocusMonth(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari peminjam, kegiatan, no booking..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>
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
            {LAB_LOAN_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Calendar View or Table View */}
      {scheduleTab === 'calendar' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-blue-700" />
            <h4 className="font-bold text-slate-900 text-sm">
              Kalender Peminjaman Laboratorium ({focusMonth})
            </h4>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-500 mb-2">
            <div>Sen</div>
            <div>Sel</div>
            <div>Rab</div>
            <div>Kam</div>
            <div>Jum</div>
            <div>Sab</div>
            <div>Min</div>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => (
              <div
                key={idx}
                className={`min-h-[86px] rounded-xl border p-1.5 text-left ${
                  cell.iso
                    ? cell.iso === todayISO
                      ? 'bg-blue-50/70 border-blue-300'
                      : 'bg-white border-slate-200'
                    : 'bg-slate-50/60 border-slate-100'
                }`}
              >
                {cell.dayNum && (
                  <>
                    <div className="text-[11px] font-bold text-slate-700 tabular-nums mb-1">
                      {cell.dayNum}
                    </div>
                    <div className="space-y-1">
                      {cell.bookings.map((b) => (
                        <div
                          key={b.id}
                          className="text-[10px] leading-tight px-1.5 py-1 rounded bg-blue-100 text-blue-900 font-semibold truncate"
                          title={`${b.labName} (${b.startTime}-${b.endTime}) · ${b.borrowerName}`}
                        >
                          {b.labName.replace('Lab Komputer ', 'Lab ')} · {b.startTime}
                          <div className="font-normal truncate">{b.borrowerName}</div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  <th className="py-3.5 px-3">No. Booking</th>
                  <th className="py-3.5 px-3">Peminjam</th>
                  <th className="py-3.5 px-3">Laboratorium</th>
                  <th className="py-3.5 px-3">Tanggal &amp; Jam</th>
                  <th className="py-3.5 px-3">Peserta &amp; Keperluan</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Tidak ada jadwal peminjaman laboratorium pada periode yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-mono font-bold text-blue-900 whitespace-nowrap">
                        {b.bookingNo}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{b.borrowerName}</div>
                        <div className="text-[11px] text-slate-500">{b.borrowerRole}</div>
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900">{b.labName}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium">{formatIndoDateFull(b.useDate)}</div>
                        <div className="text-[11px] text-blue-700 font-semibold flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          {b.startTime} – {b.endTime} WIB
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{b.subjectOrActivity}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {b.participantCount} peserta · {b.purpose}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                            LAB_LOAN_STYLE[b.status]
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                        {b.status === 'Sudah Dipesan' && (
                          <button
                            type="button"
                            onClick={() => onUpdateLabLoanStatus(b.id, 'Sedang Digunakan')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold"
                            title="Mulai Gunakan Lab"
                          >
                            <Play className="w-3.5 h-3.5 inline mr-1" />
                            Mulai
                          </button>
                        )}
                        {(b.status === 'Sudah Dipesan' || b.status === 'Sedang Digunakan') && (
                          <>
                            <button
                              type="button"
                              onClick={() => onUpdateLabLoanStatus(b.id, 'Selesai Digunakan')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                              title="Tandai Selesai"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                              Selesai
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateLabLoanStatus(b.id, 'Dibatalkan')}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                              title="Batalkan Peminjaman"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateLabLoanStatus(b.id, 'Ditolak')}
                              className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold"
                              title="Tolak Peminjaman"
                            >
                              <XCircle className="w-3.5 h-3.5 inline" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onPrintBeritaAcara(b)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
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
      )}
    </section>
  );
}
