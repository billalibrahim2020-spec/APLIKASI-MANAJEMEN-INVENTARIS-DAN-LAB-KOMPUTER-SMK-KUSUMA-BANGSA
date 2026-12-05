import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, ErrorInfo, ReactNode } from 'react';
import { FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../firebase/config';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan aplikasi yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedMsg = this.state.errorMessage;
    let isQuotaError = false;
    let isPermissionError = false;

    try {
      const parsed = JSON.parse(this.state.errorMessage) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed?.error) {
        parsedMsg = `${parsed.error} (${parsed.operationType || 'operasi'} · ${parsed.path || '-'})`;
      }
    } catch {
      // keep raw message
    }

    if (
      parsedMsg.includes('Quota exceeded') ||
      parsedMsg.includes('Free daily') ||
      parsedMsg.includes('resource-exhausted')
    ) {
      isQuotaError = true;
    }
    if (
      parsedMsg.includes('Missing or insufficient permissions') ||
      parsedMsg.includes('PERMISSION_DENIED')
    ) {
      isPermissionError = true;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIREBASE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-base">
                {isQuotaError
                  ? 'Kuota Harian Database Firestore Tercapai'
                  : isPermissionError
                    ? 'Akses Database Memerlukan Verifikasi'
                    : 'Terjadi Gangguan Koneksi Aplikasi'}
              </h2>
              <p className="text-xs text-slate-500">
                Sistem Manajemen Inventaris &amp; Lab Komputer SMK Kusuma Bangsa
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed break-words">
            {isQuotaError ? (
              <div className="space-y-2">
                <p>
                  Batas pemakaian gratis harian Firestore telah tercapai. Kuota akan direset
                  otomatis pada tengah malam waktu Pasifik, atau Anda dapat menaikkan paket pada
                  konsol Firebase.
                </p>
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block font-semibold text-blue-700 underline"
                >
                  Buka Pengaturan Database Firebase
                </a>
              </div>
            ) : isPermissionError ? (
              <p>
                Akun Anda belum memiliki hak akses pada koleksi database ini atau sesi login perlu
                diperbarui. Silakan muat ulang atau hubungi Admin Labkom.
              </p>
            ) : (
              <p>{parsedMsg}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Muat Ulang Aplikasi</span>
          </button>
        </div>
      </div>
    );
  }
}
