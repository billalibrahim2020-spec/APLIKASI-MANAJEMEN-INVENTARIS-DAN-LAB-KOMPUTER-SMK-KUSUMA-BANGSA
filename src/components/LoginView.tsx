import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Cloud,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MessageSquarePlus,
  ShieldCheck,
  User,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { SchoolCrest } from './SchoolCrest';

interface LoginViewProps {
  schoolName: string;
  firebaseReady: boolean;
  usernameLoading: boolean;
  googleLoading: boolean;
  pendingCloudEmail: string | null;
  pendingCloudReason?: 'not_verified' | 'not_invited' | 'inactive' | null;
  authError?: string | null;
  onUsernameLogin: (
    username: string,
    password: string,
    officerNameOverride?: string
  ) => Promise<void>;
  onGoogleLogin: (officerNameOverride?: string) => Promise<void>;
  onSignOutCloud: () => Promise<void>;
  onOpenPublicSuggestions?: () => void;
}

export function LoginView({
  schoolName,
  firebaseReady,
  usernameLoading,
  googleLoading,
  pendingCloudEmail,
  pendingCloudReason,
  authError,
  onUsernameLogin,
  onGoogleLogin,
  onSignOutCloud,
  onOpenPublicSuggestions,
}: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [officer, setOfficer] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');

  const isBusy = usernameLoading || googleLoading;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setLocalError('Username dan password wajib diisi.');
      return;
    }
    setLocalError('');
    await onUsernameLogin(trimmedUser, password, officer.trim() || undefined);
  };

  const displayError = localError || authError;

  return (
    <div className="no-print min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200/80">
          <div className="bg-gradient-to-r from-slate-900 to-blue-900 p-7 text-center text-white relative overflow-hidden">
            <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-lg">
              <SchoolCrest className="w-11 h-11" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
              {schoolName}
            </p>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug mt-0.5">
              MANAJEMEN INVENTARIS &amp;
              <br />
              LABORATORIUM KOMPUTER
            </h1>
            <p className="text-xs text-blue-200 mt-1.5 font-medium">
              Inventaris · Pemeriksaan · Peminjaman · Sinkronisasi Real-time
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {pendingCloudEmail ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {pendingCloudReason === 'inactive'
                        ? 'Akun Petugas Dinonaktifkan'
                        : 'Akun Belum Terdaftar sebagai Petugas'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    {pendingCloudReason === 'inactive' ? (
                      <>
                        Akun <span className="font-semibold underline">{pendingCloudEmail}</span>{' '}
                        saat ini berstatus nonaktif dan tidak diizinkan mengakses database sekolah.
                      </>
                    ) : (
                      <>
                        Akun <span className="font-semibold underline">{pendingCloudEmail}</span>{' '}
                        belum terdaftar dalam daftar petugas aktif yang diizinkan mengakses database
                        sekolah.
                      </>
                    )}
                  </p>
                  <p className="text-xs text-amber-800">
                    Hubungi Administrator Labkom untuk mengaktifkan atau mendaftarkan akun Anda di
                    menu <strong>Pengaturan Aplikasi</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void onSignOutCloud()}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Kembali ke Halaman Login</span>
                </button>
              </div>
            ) : (
              <>
                {displayError && (
                  <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{displayError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Username
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        id="login-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Masukkan username (mis. labkom)"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition bg-slate-50 focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password"
                        className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition bg-slate-50 focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-officer"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Petugas Pemeriksa (Opsional)
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                        <BadgeCheck className="w-4 h-4" />
                      </span>
                      <input
                        id="login-officer"
                        type="text"
                        value={officer}
                        onChange={(e) => setOfficer(e.target.value)}
                        placeholder="Otomatis sesuai akun jika dikosongkan"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition bg-slate-50 focus:bg-white"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!firebaseReady || isBusy}
                    className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-blue-700/25 transition flex items-center justify-center gap-2"
                  >
                    <span>
                      {usernameLoading
                        ? 'Memverifikasi & Menyinkronkan...'
                        : 'Masuk Sistem (Sinkron Real-time)'}
                    </span>
                    {!usernameLoading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="shrink mx-3 text-[11px] font-medium text-slate-400 uppercase">
                    atau
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={!firebaseReady || isBusy}
                    onClick={() => void onGoogleLogin(officer.trim() || undefined)}
                    className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-semibold text-sm transition flex items-center justify-center gap-2"
                  >
                    <Cloud className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>
                      {googleLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Akun Google'}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500">
                    Semua data tersimpan di Firebase Cloud &amp; langsung sinkron antar tab,
                    browser, dan perangkat lain.
                  </p>
                </div>
              </>
            )}

            <div className="pt-3 border-t border-slate-100 text-center space-y-2.5">
              {onOpenPublicSuggestions && (
                <button
                  type="button"
                  onClick={onOpenPublicSuggestions}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition flex items-center justify-center gap-2"
                >
                  <MessageSquarePlus className="w-4 h-4 text-blue-700" />
                  <span>Buka Halaman Saran Pengguna (Guru &amp; Siswa)</span>
                </button>
              )}
              <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>Akses Terbatas · Khusus Petugas {schoolName}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
