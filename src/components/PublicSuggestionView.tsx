import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { SARAN_LAB_OPTIONS } from '../constants';
import {
  buildFallbackCatalogFromCounts,
  fetchPublicLabCatalog,
  getDevicesForLabLabel,
  submitPublicSuggestion,
} from '../firebase/suggestionsService';
import { PublicLabCatalogData, UserSuggestionLabLabel } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { SchoolCrest } from './SchoolCrest';

interface PublicSuggestionViewProps {
  schoolName: string;
  onSwitchToAdminLogin: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PublicSuggestionView({
  schoolName,
  onSwitchToAdminLogin,
  onNotify,
}: PublicSuggestionViewProps) {
  const [catalog, setCatalog] = useState<PublicLabCatalogData>(() =>
    buildFallbackCatalogFromCounts(schoolName)
  );
  const [loadingDevices, setLoadingDevices] = useState(true);

  const [namaPengguna, setNamaPengguna] = useState('');
  const [laboratorium, setLaboratorium] = useState<UserSuggestionLabLabel>('Lab 1');
  const [nomorPerangkat, setNomorPerangkat] = useState('');
  const [catatanKerusakan, setCatatanKerusakan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    nomorLaporan: string;
    laboratorium: string;
    nomorPerangkat: string;
    waktu: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingDevices(true);
    void fetchPublicLabCatalog()
      .then((data) => {
        if (!active) return;
        setCatalog(data);
      })
      .finally(() => {
        if (active) setLoadingDevices(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const deviceOptions = useMemo(
    () => getDevicesForLabLabel(catalog, laboratorium),
    [catalog, laboratorium]
  );

  // Reset selected device cleanly when lab changes or options load
  useEffect(() => {
    setNomorPerangkat((prev) => {
      if (prev === 'Perangkat lainnya') return prev;
      const formattedOptions = deviceOptions.map((d) => `${d.name} (${d.code})`);
      if (prev && formattedOptions.includes(prev)) return prev;
      return '';
    });
  }, [laboratorium, deviceOptions]);

  const resolvedSchoolName = catalog.schoolName || schoolName;
  const todayFormatted = formatIndoDateFull(getTodayISO());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSubmittedReceipt(null);
    setSubmitting(true);

    try {
      const result = await submitPublicSuggestion({
        namaPengguna,
        laboratorium,
        nomorPerangkat,
        catatanKerusakan,
      });

      const sentLab = laboratorium;
      const sentDevice = nomorPerangkat;

      setNamaPengguna('');
      setNomorPerangkat('');
      setCatatanKerusakan('');
      setSubmittedReceipt({
        nomorLaporan: result.nomorLaporan,
        laboratorium: sentLab,
        nomorPerangkat: sentDevice,
        waktu: new Date().toLocaleString('id-ID', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      });
      onNotify('Catatan berhasil dikirim kepada Admin Manajemen Lab.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim laporan. Silakan coba lagi.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="no-print min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <SchoolCrest className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-white truncate">
                {resolvedSchoolName}
              </p>
              <p className="text-[11px] text-blue-200 truncate">
                Layanan Pengaduan &amp; Saran Fasilitas Lab Komputer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToAdminLogin}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-blue-700 border border-slate-700 text-slate-100 text-xs font-semibold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Login Admin</span>
          </button>
        </div>
      </header>

      {/* Main Public Content */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Hero Card */}
        <div className="bg-gradient-to-r from-slate-900 via-blue-900 to-blue-800 rounded-3xl p-6 sm:p-7 text-white shadow-xl">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 mt-0.5">
              <MessageSquarePlus className="w-5 h-5 text-white" />
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                Portal Guru &amp; Siswa · Tanpa Login
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
                SARAN PENGGUNA LAB KOMPUTER
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/95 leading-relaxed">
                Laporkan kendala atau berikan saran untuk meningkatkan fasilitas dan kenyamanan
                laboratorium komputer.
              </p>
            </div>
          </div>
        </div>

        {/* Success Feedback Banner */}
        {submittedReceipt && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 shadow-xs space-y-2.5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-emerald-950">
                  Laporan Berhasil Dikirim ({submittedReceipt.nomorLaporan})
                </p>
                <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                  Terima kasih atas laporan Anda. Catatan telah dikirim kepada Admin Manajemen Lab
                  untuk ditindaklanjuti.
                </p>
                <p className="text-[11px] text-emerald-800 pt-1">
                  Lokasi: <strong>{submittedReceipt.laboratorium}</strong> · Perangkat:{' '}
                  <strong>{submittedReceipt.nomorPerangkat}</strong> · Waktu:{' '}
                  {submittedReceipt.waktu}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Form Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Formulir Catatan Kerusakan &amp; Saran
              </h2>
              <p className="text-xs text-slate-500">
                Isi data perangkat dengan jelas agar teknisi lab dapat segera melakukan pengecekan.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {formError && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* A. Nama Pengguna */}
            <div>
              <label
                htmlFor="saran-nama"
                className="block text-xs font-bold text-slate-800 mb-1.5"
              >
                Nama Pengguna <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                  <User className="w-4 h-4" />
                </span>
                <input
                  id="saran-nama"
                  type="text"
                  required
                  maxLength={120}
                  value={namaPengguna}
                  onChange={(e) => setNamaPengguna(e.target.value)}
                  placeholder="Contoh: M. Caesar, S.Pd. atau Nama Siswa / Kelas"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition"
                />
              </div>
            </div>

            {/* B & C. Laboratorium + Perangkat */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="saran-lab"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Pilih Laboratorium <span className="text-red-600">*</span>
                </label>
                <select
                  id="saran-lab"
                  required
                  value={laboratorium}
                  onChange={(e) => setLaboratorium(e.target.value as UserSuggestionLabLabel)}
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition"
                >
                  {SARAN_LAB_OPTIONS.map((opt) => (
                    <option key={opt.labLabel} value={opt.labLabel}>
                      {opt.labLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="saran-perangkat"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Nomor Komputer / Perangkat <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id="saran-perangkat"
                    required
                    value={nomorPerangkat}
                    onChange={(e) => setNomorPerangkat(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition"
                  >
                    <option value="">
                      {loadingDevices
                        ? 'Memuat daftar perangkat...'
                        : `-- Pilih Perangkat di ${laboratorium} --`}
                    </option>
                    {deviceOptions.map((dev) => {
                      const label = `${dev.name} (${dev.code})`;
                      return (
                        <option key={`${dev.labId}_${dev.code}`} value={label}>
                          {label}
                        </option>
                      );
                    })}
                    <option value="Perangkat lainnya">Perangkat lainnya</option>
                  </select>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                  <Cpu className="w-3 h-3 shrink-0" />
                  <span>
                    Jika perangkat tidak terdaftar, pilih &ldquo;Perangkat lainnya&rdquo;.
                  </span>
                </p>
              </div>
            </div>

            {/* D. Tanggal Kejadian (Server Timestamp Info) */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarClock className="w-4 h-4 text-blue-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800">Tanggal Kejadian / Laporan</p>
                  <p className="text-[11px] text-slate-500">
                    Otomatis direkam dengan stempel waktu server saat dikirim ({todayFormatted})
                  </p>
                </div>
              </div>
            </div>

            {/* E. Catatan Kerusakan / Saran Perbaikan */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="saran-catatan"
                  className="block text-xs font-bold text-slate-800"
                >
                  Catatan Kerusakan / Saran Perbaikan <span className="text-red-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {catatanKerusakan.length}/2000
                </span>
              </div>
              <textarea
                id="saran-catatan"
                required
                rows={4}
                maxLength={2000}
                value={catatanKerusakan}
                onChange={(e) => setCatatanKerusakan(e.target.value)}
                placeholder="Contoh: Komputer tidak bisa menyala, mouse tidak berfungsi, monitor berkedip, jaringan internet lambat, atau software bermasalah..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-blue-700/20 transition flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengirim Catatan...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>KIRIM CATATAN</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Privacy & Access Boundary Footer */}
        <div className="text-center space-y-1.5 pt-2">
          <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              Laporan tersimpan langsung ke database sekolah dan hanya dapat dibaca oleh Admin
              Manajemen Lab.
            </span>
          </p>
        </div>
      </main>
    </div>
  );
}
