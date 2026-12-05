import {
  Download,
  FileSpreadsheet,
  FileText,
  FolderDown,
  Info,
  Layers,
  ListChecks,
  Printer,
} from 'lucide-react';
import { useState } from 'react';
import { AppData, InspectionSession, LabConfig, LabId } from '../types';
import { detectSemester, getTodayISO } from '../utils/dateUtils';
import {
  createEmptyLabSession,
  exportExcelWorkbook,
  findSessionByLabAndDate,
  getLatestSessionForLab,
} from '../utils/labDataUtils';

interface PrintExportViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onTriggerPrint: (sessions: InspectionSession[], isBlankChecklist: boolean) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PrintExportView({
  appData,
  labs,
  activeOfficer,
  onTriggerPrint,
  onNotify,
}: PrintExportViewProps) {
  const [printLabId, setPrintLabId] = useState<LabId>('lab1');
  const [printDate, setPrintDate] = useState<string>(getTodayISO());

  const handlePrintSingleLab = (isBlankChecklist: boolean) => {
    const dateStr = printDate || getTodayISO();
    const sem = detectSemester(dateStr);
    let sess = findSessionByLabAndDate(appData.sessions, printLabId, dateStr);
    if (!sess) {
      if (!isBlankChecklist) {
        onNotify('Belum ada data tersimpan pada tanggal tersebut. Mencetak template default.', 'info');
      }
      sess = createEmptyLabSession(dateStr, sem, printLabId, labs, activeOfficer, appData.labUnits);
    }
    onTriggerPrint([sess], isBlankChecklist);
  };

  const handlePrintAllLabs = () => {
    const dateStr = printDate || getTodayISO();
    const sem = detectSemester(dateStr);
    const sessions = labs.map((lab) => {
      return (
        findSessionByLabAndDate(appData.sessions, lab.id, dateStr) ||
        getLatestSessionForLab(appData.sessions, lab.id) ||
        createEmptyLabSession(dateStr, sem, lab.id, labs, activeOfficer, appData.labUnits)
      );
    });
    onTriggerPrint(sessions, false);
  };

  const handleExportExcelSingle = () => {
    const dateStr = printDate || getTodayISO();
    const sem = detectSemester(dateStr);
    const sess =
      findSessionByLabAndDate(appData.sessions, printLabId, dateStr) ||
      getLatestSessionForLab(appData.sessions, printLabId) ||
      createEmptyLabSession(dateStr, sem, printLabId, labs, activeOfficer, appData.labUnits);
    const filename = `Laporan_${sess.labShortName.replace(/\s+/g, '_')}_${sess.date}.xlsx`;
    exportExcelWorkbook([sess], filename);
    onNotify(`File Excel "${filename}" berhasil diunduh.`, 'success');
  };

  const handleExportExcelAll = () => {
    const dateStr = printDate || getTodayISO();
    const sem = detectSemester(dateStr);
    const sessionsToExport = labs.map((lab) => {
      return (
        findSessionByLabAndDate(appData.sessions, lab.id, dateStr) ||
        getLatestSessionForLab(appData.sessions, lab.id) ||
        createEmptyLabSession(dateStr, sem, lab.id, labs, activeOfficer, appData.labUnits)
      );
    });
    const filename = `Laporan_Gabungan_Semua_Labkom_${dateStr}.xlsx`;
    exportExcelWorkbook(sessionsToExport, filename);
    onNotify(`File Excel "${filename}" berhasil diunduh.`, 'success');
  };

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Print PDF */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Printer className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Cetak Laporan &amp; Checklist (Format A4 / PDF)
              </h3>
              <p className="text-xs text-slate-500">
                Siap cetak langsung ke printer atau simpan sebagai file PDF
              </p>
            </div>
          </div>

          <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih Laboratorium
              </label>
              <select
                value={printLabId}
                onChange={(e) => setPrintLabId(e.target.value as LabId)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
              >
                {labs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.shortName} ({l.count} Unit PC)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih Tanggal Pemeriksaan
              </label>
              <input
                type="date"
                value={printDate}
                onChange={(e) => setPrintDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => handlePrintSingleLab(false)}
              className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
            >
              <FileText className="w-4 h-4" />
              <span>Cetak Laporan Pemeriksaan Per Laboratorium (PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => handlePrintSingleLab(true)}
              className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
            >
              <ListChecks className="w-4 h-4" />
              <span>Cetak Form Checklist Kosong Per Lab (Manual)</span>
            </button>

            <button
              type="button"
              onClick={handlePrintAllLabs}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border-2 border-slate-300 font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2"
            >
              <Layers className="w-4 h-4 text-blue-700" />
              <span>Cetak Laporan Gabungan Seluruh Laboratorium</span>
            </button>
          </div>
        </div>

        {/* Card 2: Export Excel */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Ekspor Data ke Microsoft Excel (.XLSX)
                </h3>
                <p className="text-xs text-slate-500">
                  Unduh spreadsheet lengkap dengan rincian per PC &amp; rekap kondisi
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-xs text-slate-700 space-y-2">
              <p className="font-semibold text-emerald-900">File Excel yang diunduh mencakup:</p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>Sheet 1: Rekapitulasi Statistik &amp; Kondisi Per Laboratorium</li>
                <li>Sheet 2: Rincian Seluruh Unit PC (PC 01 – PC Terakhir) &amp; 7 Komponen</li>
                <li>Sheet 3: Daftar Khusus Perangkat Rusak, Perbaikan &amp; Hilang</li>
                <li>Lengkap dengan Tanggal, Semester, Petugas, dan Catatan Kerusakan</li>
              </ul>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={handleExportExcelSingle}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Excel Laboratorium Terpilih (.XLSX)</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcelAll}
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
            >
              <FolderDown className="w-4 h-4 text-emerald-400" />
              <span>Unduh Excel Gabungan Semua Laboratorium (.XLSX)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 leading-relaxed">
          <strong>Tips Simpan ke PDF:</strong> Saat jendela cetak browser terbuka, pilih tujuan
          (Destination) <strong>&ldquo;Simpan sebagai PDF / Save as PDF&rdquo;</strong>, ukuran
          kertas <strong>A4</strong>, dan aktifkan opsi <em>Background graphics</em> agar tabel
          terlihat tajam dan rapi.
        </div>
      </div>
    </section>
  );
}
