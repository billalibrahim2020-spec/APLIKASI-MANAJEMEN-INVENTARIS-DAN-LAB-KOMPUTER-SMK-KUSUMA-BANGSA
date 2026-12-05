import { useMemo, useState } from 'react';
import { BULAN_ID, HARI_ID } from '../constants';
import { AppData, LabConfig, LabId, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { exportGenericExcel } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface ScheduleViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onOpenLabInspection: (labId: LabId, dateStr: string) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ScheduleView({
  appData,
  labs,
  activeOfficer,
  onOpenLabInspection,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: ScheduleViewProps) {
  const todayISO = getTodayISO();
  const [monthValue, setMonthValue] = useState<string>(todayISO.slice(0, 7));

  const scheduleRows = useMemo(() => {
    const [year, month] = (monthValue || todayISO.slice(0, 7)).split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const rows = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month - 1, d);
      const dayIdx = dt.getDay();
      if (dayIdx === 0 || dayIdx === 6) continue;

      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const recLab = labs.find((l) => l.defaultDay === dayIdx) || labs[0];
      const sessionsOnDate = Object.values(appData.sessions).filter((s) => s.date === iso);
      const doneCount = sessionsOnDate.filter((s) => s.status === 'Selesai').length;
      const inProgCount = sessionsOnDate.filter((s) => s.status === 'Sedang Diperiksa').length;
      const isToday = iso === todayISO;

      rows.push({
        iso,
        dayName: HARI_ID[dayIdx],
        formattedDate: formatIndoDateFull(iso),
        recLab,
        doneCount,
        inProgCount,
        isToday,
      });
    }
    return rows;
  }, [appData.sessions, labs, monthValue, todayISO]);

  const buildPrintDoc = (): UniversalPrintDocument => ({
    title: 'Jadwal Pemeriksaan Laboratorium Komputer',
    subtitle: `Rotasi rutin hari kerja Senin – Jumat (Periode ${monthValue})`,
    orientation: 'portrait',
    periodLabel: monthValue,
    columns: ['No', 'Hari', 'Tanggal', 'Rekomendasi Lab', 'Lab Selesai', 'Sedang Proses'],
    rows: scheduleRows.map((row, idx) => [
      idx + 1,
      row.dayName,
      row.formattedDate,
      `${row.recLab.name} (${row.recLab.count} PC)`,
      row.doneCount,
      row.inProgCount,
    ]),
    officerName: activeOfficer,
  });

  const handleExportExcel = () => {
    const doc = buildPrintDoc();
    exportGenericExcel(
      doc.title,
      appData.schoolSettings.schoolName,
      doc.columns,
      doc.rows,
      `Jadwal_Pemeriksaan_${monthValue}.xlsx`
    );
    onNotify('Jadwal pemeriksaan berhasil diekspor ke Excel.', 'success');
  };

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Jadwal Pemeriksaan Otomatis (Senin – Jumat)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Penjadwalan rutin hari kerja sekolah (Senin – Jumat)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={monthValue}
              onChange={(e) => {
                if (e.target.value) setMonthValue(e.target.value);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
            />
            <ReportActionBar
              onPreview={() => onOpenPreview(buildPrintDoc(), handleExportExcel)}
              onPrint={() => onDirectPrint(buildPrintDoc())}
              onDownloadPdf={() => onDirectPrint(buildPrintDoc())}
              onExportExcel={handleExportExcel}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-5">
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-100">
            <span className="text-xs font-bold text-blue-700">Hari &amp; Tanggal Hari Ini</span>
            <p className="text-sm font-bold text-slate-900 mt-1">{formatIndoDateFull(todayISO)}</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Bulan {BULAN_ID[new Date().getMonth()]} Tahun {new Date().getFullYear()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
            <span className="text-xs font-bold text-emerald-700">Rekomendasi Rotasi Harian</span>
            <p className="text-xs text-slate-700 mt-1 leading-relaxed">
              <strong>Senin:</strong> Lab 1 · <strong>Selasa:</strong> Lab 2 ·{' '}
              <strong>Rabu:</strong> Lab 3 · <strong>Kamis:</strong> Lab 4 · <strong>Jumat:</strong>{' '}
              Lab 5 (atau seluruh lab sesuai kebutuhan)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-xs">
                <th className="py-3 px-4 font-semibold">Hari</th>
                <th className="py-3 px-4 font-semibold">Tanggal Lengkap</th>
                <th className="py-3 px-4 font-semibold">Rekomendasi Lab</th>
                <th className="py-3 px-4 font-semibold">Progress Pemeriksaan</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
              {scheduleRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Tidak ada jadwal hari kerja pada bulan tersebut.
                  </td>
                </tr>
              ) : (
                scheduleRows.map((row) => (
                  <tr
                    key={row.iso}
                    className={row.isToday ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                  >
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {row.dayName}
                      {row.isToday && (
                        <span className="ml-1.5 px-2 py-0.5 rounded-md bg-blue-700 text-white text-[10px]">
                          Hari Ini
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{row.formattedDate}</td>
                    <td className="py-3 px-4 font-semibold text-blue-800 tabular-nums">
                      {row.recLab.name} ({row.recLab.count} PC)
                    </td>
                    <td className="py-3 px-4">
                      {row.doneCount > 0 || row.inProgCount > 0 ? (
                        <div className="flex flex-wrap gap-1.5 tabular-nums">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800">
                            {row.doneCount} Lab Selesai
                          </span>
                          {row.inProgCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800">
                              {row.inProgCount} Proses
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-500">
                          Belum Ada Pemeriksaan
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenLabInspection(row.recLab.id, row.iso)}
                        className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition whitespace-nowrap"
                      >
                        Buka Jadwal
                      </button>
                    </td>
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
