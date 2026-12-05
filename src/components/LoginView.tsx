import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  Cloud,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { AppUserAccount, UserRole } from '../types';
import { SchoolCrest } from './SchoolCrest';

interface LoginViewProps {
  schoolName: string;
  userAccounts: AppUserAccount[];
  firebaseReady: boolean;
  googleLoading: boolean;
  pendingCloudEmail: string | null;
  onGoogleLogin: (officerNameOverride?: string) => Promise<void>;
  onSignOutCloud: () => Promise<void>;
  onLoginSuccess: (username: string, officerName: string, role: UserRole) => void;
}

export function LoginView({
  schoolName,
  userAccounts,
  firebaseReady,
  googleLoading,
  pendingCloudEmail,
  onGoogleLogin,
  onSignOutCloud,
  onLoginSuccess,
}: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [officer, setOfficer] = useState('Petugas Labkom');
  const [showPassword, setShowPassword] = useState(false);
  const [showLocalForm, setShowLocalForm] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    const officerName = officer.trim() || 'Petugas Labkom';

    // Default master account
    if (trimmedUser === 'labkom' && password === 'Admin123') {
      setError('');
      onLoginSuccess(trimmedUser, officerName, 'Admin');
      return;
    }

    // Custom accounts configured in Pengaturan Aplikasi
    const matched = userAccounts.find(
      (u) => u.active && u.username === trimmedUser && u.password === password
    );
    if (matched) {
      setError('');
      onLoginSuccess(matched.username, officer.trim() || matched.fullName, matched.role);
      return;
    }

    setError('Username atau Password tidak valid atau akun nonaktif. Gunakan labkom / Admin123.');
  };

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
              Inventaris · Pemeriksaan · Peminjaman · Sinkronisasi Cloud
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {pendingCloudEmail ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Akun Belum Terdaftar sebagai Petugas</span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    Anda masuk dengan akun Google{' '}
                    <span className="font-semibold underline">{pendingCloudEmail}</span>, namun
                    email ini belum diizinkan mengakses database sekolah.
                  </p>
                  <p className="text-xs text-amber-800">
                    Hubungi Administrator Labkom untuk mendaftarkan email ini di menu{' '}
                    <strong>Pengaturan Aplikasi &rarr; Akun Google Terotorisasi</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void onSignOutCloud()}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Ganti Akun Google Lain</span>
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="login-officer"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Nama Petugas Pemeriksa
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
                      placeholder="Nama lengkap petugas"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={!firebaseReady || googleLoading}
                    onClick={() => void onGoogleLogin(officer.trim() || undefined)}
                    className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-blue-700/25 transition flex items-center justify-center gap-2.5"
                  >
                    <Cloud className="w-4 h-4 shrink-0" />
                    <span>
                      {googleLoading
                        ? 'Menghubungkan ke Firebase...'
                        : 'Masuk dengan Google (Sinkron Real-time)'}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500">
                    Semua perubahan data tersimpan di Firebase &amp; langsung sinkron antar perangkat.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowLocalForm((prev) => !prev)}
                    className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 transition"
                  >
                    <span>Masuk Mode Lokal (Offline Perangkat Ini)</span>
                    {showLocalForm ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {showLocalForm && (
                    <form onSubmit={handleSubmit} className="pt-4 space-y-4">
                      {error && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                          <span>{error}</span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="login-username"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Username Lokal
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
                            placeholder="Masukkan username"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition bg-slate-50 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-semibold text-slate-700 mb-1"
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
                            className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition bg-slate-50 focus:bg-white"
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

                      <button
                        type="submit"
                        className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-sm transition flex items-center justify-center gap-2"
                      >
                        <span>Masuk Mode Lokal</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}

            <div className="pt-3 border-t border-slate-100 text-center">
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
