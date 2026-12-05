import { RefreshCw, Search } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { ASSET_CONDITIONS } from '../constants';
import { AppData, AssetCondition, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { exportGenericExcel } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface ItemConditionsViewProps {
  appData: AppData;
  activeOfficer: string;
  onUpdateCondition: (payload: {
    itemId: string;
    newCondition: AssetCondition;
    officer: string;
    notes: string;
    dateStr: string;
  }) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const BADGE_CLASS: Record<AssetCondition, string> = {
  Baik: 'bg-emerald-100 text-emerald-800',
  'Rusak Ringan': 'bg-amber-100 text-amber-800',
  'Rusak Berat': 'bg-red-100 text-red-800',
  'Dalam Perbaikan': 'bg-sky-100 text-sky-800',
  'Tidak Dapat Digunakan': 'bg-slate-200 text-slate-800',
};

export function ItemConditionsView({
  appData,
  activeOfficer,
  onUpdateCondition,
  onOpenPreview,
  onDirectPrint,
  onNotify,
}: ItemConditionsViewProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>(
    appData.schoolInventory[0]?.id || ''
  );
  const [newCondition, setNewCondition] = useState<AssetCondition>('Baik');
  const [officer, setOfficer] = useState(activeOfficer);
  const [notes, setNotes] = useState('');
  const [checkDate, setCheckDate] = useState(getTodayISO());

  const [filterLoc, setFilterLoc] = useState('all');
  const [filterCond, setFilterCond] = useState('all');
  const [search, setSearch] = useState('');

  const summary = useMemo(() => {
    const map: Record<AssetCondition, number> = {
      Baik: 0,
      'Rusak Ringan': 0,
      'Rusak Berat': 0,
      'Dalam Perbaikan': 0,
      'Tidak Dapat Digunakan': 0,
    };
    appData.schoolInventory.forEach((item) => {
      map[item.condition] = (map[item.condition] || 0) + item.qty;
    });
    return map;
  }, [appData.schoolInventory]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appData.schoolInventory.filter((item) => {
      if (filterLoc !== 'all' && item.location !== filterLoc) return false;
      if (filterCond !== 'all' && item.condition !== filterCond) return false;
      if (q) {
        if (
          !item.name.toLowerCase().includes(q) &&
          !item.code.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [appData.schoolInventory, filterCond, filterLoc, search]);

  const conditionHistory = useMemo(() => {
    return appData.inventoryHistory
      .filter((h) => h.action === 'Perubahan Kondisi' || h.action === 'Pengembalian')
      .slice()
      .reverse();
  }, [appData.inventoryHistory]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) {
      onNotify('Pilih barang yang ingin diperbarui kondisinya terlebih dahulu.', 'error');
      return;
    }
    onUpdateCondition({
      itemId: selectedItemId,
      newCondition,
      officer: officer.trim() || activeOfficer,
      notes: notes.trim() || 'Pembaruan kondisi berkala',
      dateStr: checkDate || getTodayISO(),
    });
    setNotes('');
  };

  const buildPrintDocument = (): UniversalPrintDocument => {
    const columns = [
      'No',
      'Nama Barang',
      'Lokasi',
      'Kondisi',
      'Tanggal Pemeriksaan',
      'Keterangan',
    ];
    const rows = filteredItems.map((item, idx) => [
      idx + 1,
      `${item.name} (${item.code})`,
      item.location,
      item.condition,
      formatIndoDateFull(item.updatedAt.slice(0, 10)),
      item.notes || '-',
    ]);
    return {
      title: 'LAPORAN DATA KONDISI BARANG',
      subtitle: 'Status Kondisi Terkini Aset & Inventaris Sekolah',
      orientation: 'portrait',
      periodLabel:
        [filterLoc !== 'all' ? filterLoc : '', filterCond !== 'all' ? filterCond : '']
          .filter(Boolean)
          .join(' · ') || 'Semua Kondisi & Lokasi',
      columns,
      rows,
      summaryPairs: [
        { label: 'Baik', value: summary.Baik },
        { label: 'Rusak Ringan', value: summary['Rusak Ringan'] },
        { label: 'Rusak Berat', value: summary['Rusak Berat'] },
        { label: 'Perbaikan / Nonaktif', value: summary['Dalam Perbaikan'] + summary['Tidak Dapat Digunakan'] },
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
      `Data_Kondisi_Barang_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Data Kondisi Barang berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Header + ReportActionBar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base sm:text-lg">
            Pemantauan Data Kondisi Barang Sekolah
          </h3>
          <p className="text-xs text-slate-500">
            Perbarui status kondisi aset dan pantau riwayat perubahan kondisi secara otomatis
          </p>
        </div>
        <ReportActionBar
          onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
          onPrint={() => onDirectPrint(buildPrintDocument())}
          onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
          onExportExcel={handleExportExcel}
        />
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {ASSET_CONDITIONS.map((cond) => (
          <div key={cond} className="bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-xs font-medium text-slate-500">{cond}</span>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
              {summary[cond]}
            </p>
          </div>
        ))}
      </div>

      {/* Form Update Kondisi Barang */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <RefreshCw className="w-4 h-4 text-blue-700" />
          <h4 className="font-bold text-slate-900 text-sm sm:text-base">
            Perbarui Kondisi Barang Inventaris
          </h4>
        </div>

        {appData.schoolInventory.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Belum ada data barang di menu Inventaris Sekolah. Tambahkan barang terlebih dahulu.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih Barang
              </label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
              >
                {appData.schoolInventory.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name} ({item.condition})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kondisi Terbaru
              </label>
              <select
                value={newCondition}
                onChange={(e) => setNewCondition(e.target.value as AssetCondition)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
              >
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Pemeriksaan
              </label>
              <input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Petugas</label>
              <input
                type="text"
                required
                value={officer}
                onChange={(e) => setOfficer(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
            </div>

            <div className="lg:col-span-4">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan perubahan kondisi (misal: kabel diganti, layar pecah, selesai diservis)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
            </div>

            <button
              type="submit"
              className="py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              Simpan Perubahan Kondisi
            </button>
          </div>
        )}
      </form>

      {/* Current Condition Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="font-bold text-slate-900 text-sm">Daftar Kondisi Barang Saat Ini</h4>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari barang / kode..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            </div>
            <select
              value={filterLoc}
              onChange={(e) => setFilterLoc(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Lokasi</option>
              {appData.locations.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <select
              value={filterCond}
              onChange={(e) => setFilterCond(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Kondisi</option>
              {ASSET_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <th className="py-3 px-4">No</th>
                <th className="py-3 px-4">Nama Barang</th>
                <th className="py-3 px-4">Lokasi</th>
                <th className="py-3 px-4">Kondisi</th>
                <th className="py-3 px-4">Tanggal Pemeriksaan</th>
                <th className="py-3 px-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Tidak ada data kondisi barang yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {item.name}{' '}
                      <span className="font-mono text-[11px] text-slate-500">({item.code})</span>
                    </td>
                    <td className="py-3 px-4">{item.location}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          BADGE_CLASS[item.condition]
                        }`}
                      >
                        {item.condition}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {formatIndoDateFull(item.updatedAt.slice(0, 10))}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.notes || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* History of Condition Changes */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h4 className="font-bold text-slate-900 text-sm">
            Riwayat Perubahan Kondisi Barang ({conditionHistory.length})
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <th className="py-3 px-4">Tanggal Perubahan</th>
                <th className="py-3 px-4">Barang</th>
                <th className="py-3 px-4">Kondisi Sebelumnya</th>
                <th className="py-3 px-4">Kondisi Terbaru</th>
                <th className="py-3 px-4">Petugas</th>
                <th className="py-3 px-4">Keterangan Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {conditionHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Belum ada catatan perubahan kondisi barang.
                  </td>
                </tr>
              ) : (
                conditionHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4">{formatIndoDateFull(h.changedAt.slice(0, 10))}</td>
                    <td className="py-3 px-4 font-semibold">
                      {h.itemName} <span className="font-mono text-slate-500">({h.itemCode})</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{h.previousCondition || '-'}</td>
                    <td className="py-3 px-4 font-bold text-blue-800">{h.newCondition || '-'}</td>
                    <td className="py-3 px-4">{h.officer}</td>
                    <td className="py-3 px-4 text-slate-600">{h.notes}</td>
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
