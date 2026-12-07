import {
  DownloadCloud,
  HardDriveDownload,
  RefreshCw,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { AppData } from '../types';
import { getTodayISO } from '../utils/dateUtils';

interface BackupViewProps {
  appData: AppData;
  onRestoreData: (parsedRoot: Partial<AppData>) => Promise<number | null> | number | null;
  onSeedDemoData: () => void;
  onResetAllData: () => void;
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

export function BackupView({
  appData,
  onRestoreData,
  onSeedDemoData,
  onResetAllData,
  onNotify,
  onConfirmAction,
}: BackupViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const sessionCount = Object.keys(appData.sessions).length;

  const downloadBackupJSON = () => {
    const payload = {
      appName: 'MANAJEMEN INVENTARIS & LAB KOMPUTER SMK KUSUMA BANGSA',
      exportedAt: new Date().toISOString(),
      version: 2,
      data: appData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_SMK_Kusuma_Bangsa_${getTodayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('File backup JSON berhasil diunduh.', 'success');
  };

  const handleRestoreJSON = () => {
    if (!selectedFile) {
      onNotify('Pilih file backup (.json) terlebih dahulu.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsed = JSON.parse(String(e.target?.result || ''));
        const rootData = parsed.data ? parsed.data : parsed;
        if (!rootData || typeof rootData !== 'object') {
          throw new Error('Format file tidak valid.');
        }
        const restoredCount = await onRestoreData(rootData);
        if (restoredCount === null) return;
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        onNotify(
          `Berhasil memulihkan ${restoredCount} sesi pemeriksaan beserta data inventaris & peminjaman.`,
          'success'
        );
      } catch {
        onNotify('File JSON rusak atau bukan format backup Sistem Labkom.', 'error');
      }
    };
    reader.readAsText(selectedFile);
  };

  const confirmSeed = () => {
    onConfirmAction({
      title: 'Isi Data Contoh Lengkap?',
      subtitle: 'Simulasi Inventaris, Peminjaman & 5 Labkom',
      message:
        'Sistem akan menambahkan contoh data pemeriksaan 5 lab, contoh inventaris sekolah, peminjaman barang, dan jadwal peminjaman lab agar Anda dapat menguji seluruh fitur, grafik, QR Code, dan cetak PDF/Excel.',
      confirmText: 'Ya, Isi Data Contoh',
      onConfirm: onSeedDemoData,
    });
  };

  const confirmReset = () => {
    onConfirmAction({
      title: 'Hapus Seluruh Data Permanen?',
      subtitle: 'Peringatan Reset Database',
      message:
        'Semua riwayat pemeriksaan, inventaris sekolah, riwayat perubahan jumlah, peminjaman barang, dan peminjaman lab akan dihapus bersih, dan kapasitas lab dikembalikan ke standar awal (20, 20, 23, 29, 14 PC).',
      confirmText: 'Ya, Reset Semua Data',
      isDanger: true,
      onConfirm: onResetAllData,
    });
  };

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <DownloadCloud className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Backup Seluruh Database Aplikasi
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Unduh seluruh data inventaris sekolah, riwayat pemeriksaan 5 labkom, peminjaman
              barang, dan jadwal peminjaman lab dalam satu file{' '}
              <code className="font-mono text-blue-700">.json</code>.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs grid grid-cols-2 gap-2 tabular-nums">
            <div>
              <span className="text-slate-500">Sesi Periksa Lab:</span>{' '}
              <strong>{sessionCount}</strong>
            </div>
            <div>
              <span className="text-slate-500">Inventaris Sekolah:</span>{' '}
              <strong>{appData.schoolInventory.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Unit Perangkat Lab:</span>{' '}
              <strong>{appData.labUnits.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Riwayat Perubahan:</span>{' '}
              <strong>{appData.quantityChangeLogs.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Peminjaman Barang:</span>{' '}
              <strong>{appData.itemLoans.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Peminjaman Lab:</span>{' '}
              <strong>{appData.labLoans.length}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={downloadBackupJSON}
            className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
          >
            <HardDriveDownload className="w-4 h-4" />
            <span>Unduh File Backup (.JSON)</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Restore / Pulihkan Data</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Pulihkan database dari file backup{' '}
              <code className="font-mono text-amber-700">.json</code> secara aman tanpa menghapus
              data lain yang sudah tersimpan.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200 cursor-pointer border border-slate-200 rounded-xl p-1"
            />
          </div>
          <button
            type="button"
            onClick={handleRestoreJSON}
            className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Unggah &amp; Pulihkan Data</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="font-bold text-slate-900 text-sm">
            Utilitas Pengujian &amp; Pemeliharaan Data
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Isi data contoh terpadu atau hapus seluruh database aplikasi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={confirmSeed}
            className="px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>Isi Data Contoh</span>
          </button>
          <button
            type="button"
            onClick={confirmReset}
            className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>Reset Semua Data</span>
          </button>
        </div>
      </div>
    </section>
  );
}
