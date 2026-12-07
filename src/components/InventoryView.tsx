import {
  ArrowRightLeft,
  Edit3,
  History,
  MinusCircle,
  PackagePlus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { ASSET_CONDITIONS, INVENTORY_DEVICE_TYPES } from '../constants';
import {
  AppData,
  AssetCondition,
  InventoryDeviceType,
  InventoryLog,
  LabConfig,
  LabDeviceUnit,
  LabId,
  UniversalPrintDocument,
  ViewId,
} from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { isLabUnitArchived } from '../utils/inventoryIntegration';
import { exportGenericExcel, getTotalSystemPCs } from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface InventoryViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onAddInventory: (payload: {
    labId: LabId;
    deviceType: InventoryDeviceType;
    qty: number;
    dateStr: string;
    specs: string;
    brand: string;
    model: string;
    reason: string;
    officer: string;
  }) => void;
  onAdjustLabPCCount: (payload: {
    labId: LabId;
    targetCount: number;
    dateStr: string;
    reason: string;
    officer: string;
  }) => void;
  onUpdateLabUnit: (unit: LabDeviceUnit) => void;
  onMoveLabUnit: (payload: {
    unitId: string;
    targetLabId: LabId;
    dateStr: string;
    reason: string;
    officer: string;
  }) => void;
  onDeleteLabUnit: (payload: {
    unitId: string;
    dateStr: string;
    reason: string;
    officer: string;
  }) => void;
  onDeleteInventoryLog: (logId: string) => void;
  onNavigate: (view: ViewId) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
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

export function InventoryView({
  appData,
  labs,
  activeOfficer,
  onAddInventory,
  onAdjustLabPCCount,
  onUpdateLabUnit,
  onMoveLabUnit,
  onDeleteLabUnit,
  onDeleteInventoryLog,
  onNavigate,
  onOpenPreview,
  onDirectPrint,
  onNotify,
  onConfirmAction,
}: InventoryViewProps) {
  const [targetLab, setTargetLab] = useState<LabId>('lab1');
  const [deviceType, setDeviceType] = useState<InventoryDeviceType>('PC');
  const [qty, setQty] = useState<number>(1);
  const [addDate, setAddDate] = useState<string>(getTodayISO());
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [specs, setSpecs] = useState('');
  const [reason, setReason] = useState('');
  const [officer, setOfficer] = useState(activeOfficer);

  // Filters for unit table & logs
  const [unitLabFilter, setUnitLabFilter] = useState<string>('lab1');
  const [unitTypeFilter, setUnitTypeFilter] = useState<string>('all');
  const [unitSearch, setUnitSearch] = useState('');
  const [showArchivedUnits, setShowArchivedUnits] = useState(false);
  const [filterLab, setFilterLab] = useState<string>('all');
  const [filterDevice, setFilterDevice] = useState<string>('all');

  // Modals: Edit Lab Count, Edit Unit Identity, Move Unit, Remove Unit
  const [adjustLabModal, setAdjustLabModal] = useState<LabConfig | null>(null);
  const [adjustCount, setAdjustCount] = useState<number>(0);
  const [adjustDate, setAdjustDate] = useState<string>(getTodayISO());
  const [adjustReason, setAdjustReason] = useState('');

  const [editUnitModal, setEditUnitModal] = useState<LabDeviceUnit | null>(null);
  const [moveUnitModal, setMoveUnitModal] = useState<LabDeviceUnit | null>(null);
  const [moveTargetLab, setMoveTargetLab] = useState<LabId>('lab2');
  const [moveDate, setMoveDate] = useState<string>(getTodayISO());
  const [moveReason, setMoveReason] = useState('');

  const [deleteUnitModal, setDeleteUnitModal] = useState<LabDeviceUnit | null>(null);
  const [deleteDate, setDeleteDate] = useState<string>(getTodayISO());
  const [deleteReason, setDeleteReason] = useState('');

  const grandTotalPC = getTotalSystemPCs(labs);
  const selectedLabMeta = labs.find((l) => l.id === targetLab) || labs[0];
  const safeQty = Math.max(1, Number(qty) || 1);

  const activeUnits = useMemo(
    () => appData.labUnits.filter((u) => !isLabUnitArchived(u)),
    [appData.labUnits]
  );

  const archivedUnitCount = Math.max(0, appData.labUnits.length - activeUnits.length);

  const spareTotal = useMemo(() => {
    return activeUnits.filter((u) => u.deviceType !== 'PC').length;
  }, [activeUnits]);

  const filteredUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    const baseUnits = showArchivedUnits ? appData.labUnits : activeUnits;
    return baseUnits
      .filter((u) => {
        if (unitLabFilter !== 'all' && u.labId !== unitLabFilter) return false;
        if (unitTypeFilter !== 'all' && u.deviceType !== unitTypeFilter) return false;
        if (q) {
          const hit =
            u.code.toLowerCase().includes(q) ||
            u.name.toLowerCase().includes(q) ||
            u.brand.toLowerCase().includes(q) ||
            u.model.toLowerCase().includes(q) ||
            (u.serialNumber || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => a.labId.localeCompare(b.labId) || a.code.localeCompare(b.code));
  }, [activeUnits, appData.labUnits, showArchivedUnits, unitLabFilter, unitSearch, unitTypeFilter]);

  const filteredLogs = useMemo(() => {
    let logs = [...appData.inventoryLogs];
    if (filterLab !== 'all') {
      logs = logs.filter((l) => l.labId === filterLab);
    }
    if (filterDevice !== 'all') {
      logs = logs.filter(
        (l) => (l.deviceType || (l.category === 'Unit PC Baru' ? 'PC' : '')) === filterDevice
      );
    }
    logs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return logs;
  }, [appData.inventoryLogs, filterDevice, filterLab]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!qty || qty < 1) {
      onNotify('Jumlah unit minimal 1.', 'error');
      return;
    }
    if (!reason.trim()) {
      onNotify('Alasan penambahan perangkat wajib diisi.', 'error');
      return;
    }
    onAddInventory({
      labId: targetLab,
      deviceType,
      qty: safeQty,
      dateStr: addDate || getTodayISO(),
      specs: specs.trim(),
      brand: brand.trim() || 'Standar Sekolah',
      model: model.trim() || '-',
      reason: reason.trim(),
      officer: officer.trim() || activeOfficer,
    });
    setQty(1);
    setSpecs('');
    setBrand('');
    setModel('');
    setReason('');
  };

  const openAdjustModal = (lab: LabConfig) => {
    setAdjustLabModal(lab);
    setAdjustCount(lab.count);
    setAdjustDate(getTodayISO());
    setAdjustReason('');
  };

  const submitAdjustLabCount = (e: FormEvent) => {
    e.preventDefault();
    if (!adjustLabModal) return;
    if (adjustCount < 0) {
      onNotify('Jumlah komputer tidak boleh bernilai negatif.', 'error');
      return;
    }
    if (!adjustReason.trim()) {
      onNotify('Alasan perubahan jumlah wajib diisi.', 'error');
      return;
    }
    if (adjustCount === adjustLabModal.count) {
      onNotify('Jumlah komputer tidak berubah.', 'info');
      return;
    }
    onAdjustLabPCCount({
      labId: adjustLabModal.id,
      targetCount: adjustCount,
      dateStr: adjustDate || getTodayISO(),
      reason: adjustReason.trim(),
      officer: activeOfficer,
    });
    setAdjustLabModal(null);
  };

  const submitEditUnit = (e: FormEvent) => {
    e.preventDefault();
    if (!editUnitModal) return;
    if (!editUnitModal.code.trim() || !editUnitModal.name.trim()) {
      onNotify('Kode unik dan nama perangkat wajib diisi.', 'error');
      return;
    }
    const duplicateCode = appData.labUnits.some(
      (u) => u.id !== editUnitModal.id && u.code.toLowerCase() === editUnitModal.code.trim().toLowerCase()
    );
    if (duplicateCode) {
      onNotify(`Kode perangkat "${editUnitModal.code}" sudah dipakai unit lain.`, 'error');
      return;
    }
    onUpdateLabUnit({
      ...editUnitModal,
      code: editUnitModal.code.trim(),
      name: editUnitModal.name.trim(),
      updatedAt: new Date().toISOString(),
    });
    setEditUnitModal(null);
  };

  const openMoveModal = (unit: LabDeviceUnit) => {
    setMoveUnitModal(unit);
    const otherLab = labs.find((l) => l.id !== unit.labId)?.id || 'lab1';
    setMoveTargetLab(otherLab);
    setMoveDate(getTodayISO());
    setMoveReason('');
  };

  const submitMoveUnit = (e: FormEvent) => {
    e.preventDefault();
    if (!moveUnitModal) return;
    if (moveTargetLab === moveUnitModal.labId) {
      onNotify('Laboratorium tujuan harus berbeda dengan lokasi asal.', 'error');
      return;
    }
    if (!moveReason.trim()) {
      onNotify('Alasan pemindahan perangkat wajib diisi.', 'error');
      return;
    }
    onMoveLabUnit({
      unitId: moveUnitModal.id,
      targetLabId: moveTargetLab,
      dateStr: moveDate || getTodayISO(),
      reason: moveReason.trim(),
      officer: activeOfficer,
    });
    setMoveUnitModal(null);
  };

  const submitDeleteUnit = (e: FormEvent) => {
    e.preventDefault();
    if (!deleteUnitModal) return;
    if (!deleteReason.trim()) {
      onNotify('Alasan penghapusan perangkat wajib diisi.', 'error');
      return;
    }
    onDeleteLabUnit({
      unitId: deleteUnitModal.id,
      dateStr: deleteDate || getTodayISO(),
      reason: deleteReason.trim(),
      officer: activeOfficer,
    });
    setDeleteUnitModal(null);
  };

  const confirmDelete = (log: InventoryLog) => {
    onConfirmAction({
      title: 'Hapus Catatan Log Lama?',
      subtitle: `${log.labShortName} · ${log.detailRange}`,
      message:
        'Catatan riwayat penambahan lama ini akan dihapus dari daftar log. Gunakan tombol Edit Jumlah atau Hapus Unit untuk mengubah jumlah unit PC aktif.',
      confirmText: 'Ya, Hapus',
      isDanger: true,
      onConfirm: () => onDeleteInventoryLog(log.id),
    });
  };

  const buildPrintDocument = (): UniversalPrintDocument => {
    const targetLabs = unitLabFilter === 'all' ? labs : labs.filter((l) => l.id === unitLabFilter);
    const unitsToPrint = filteredUnits;

    return {
      title: 'LAPORAN INVENTARIS LAB KOMPUTER',
      subtitle: 'Daftar Unit Komputer & Perangkat Individual 5 Laboratorium Komputer',
      orientation: 'landscape',
      periodLabel:
        unitLabFilter === 'all'
          ? 'Seluruh Lab (1–5)'
          : labs.find((l) => l.id === unitLabFilter)?.name || unitLabFilter,
      columns: [
        'No',
        'Kode Unik',
        'Laboratorium',
        'Nama Perangkat',
        'Jenis',
        'Merek / Spesifikasi',
        'Kondisi',
        'Keterangan',
      ],
      rows: unitsToPrint.map((u, idx) => [
        idx + 1,
        u.code,
        labs.find((l) => l.id === u.labId)?.shortName || u.labId,
        u.name,
        u.deviceType,
        `${u.brand}${u.model && u.model !== '-' ? ` ${u.model}` : ''} · ${u.specs}`,
        u.condition,
        u.notes || '-',
      ]),
      summaryPairs: [
        { label: 'Lab Ditampilkan', value: `${targetLabs.length} Lab` },
        {
          label: 'Total Unit PC',
          value: targetLabs.reduce((s, l) => s + l.count, 0),
        },
        {
          label: 'Total Komponen',
          value: targetLabs.reduce((s, l) => s + l.count * 7, 0),
        },
        { label: 'Perangkat Tambahan', value: `${spareTotal} Unit` },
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
      `Inventaris_Lab_Komputer_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Inventaris Lab Komputer berhasil diunduh.', 'success');
  };

  const startNum = selectedLabMeta.count + 1;
  const endNum = selectedLabMeta.count + safeQty;
  const startStr = `PC ${String(startNum).padStart(2, '0')}`;
  const endStr = `PC ${String(endNum).padStart(2, '0')}`;

  return (
    <section className="space-y-6">
      {/* Capacity Summary & Direct Edit Jumlah */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900 text-base sm:text-lg">
              Kapasitas Unit &amp; Manajemen Perangkat Per Laboratorium
            </h3>
            <p className="text-xs text-slate-500 tabular-nums">
              Total Komputer Aktif: <strong>{grandTotalPC} Unit PC</strong> (
              <strong>{grandTotalPC * 7} Komponen</strong>) · Total Unit Aktif:{' '}
              <strong>{activeUnits.length} Unit</strong> ·{' '}
              <button
                type="button"
                onClick={() => onNavigate('school-inventory')}
                className="text-blue-700 hover:underline font-semibold"
              >
                Lihat seluruh unit di Inventaris Sekolah &rarr;
              </button>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('inventory-history')}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5 text-blue-700" />
              <span>Riwayat Perubahan</span>
            </button>
            <ReportActionBar
              onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
              onPrint={() => onDirectPrint(buildPrintDocument())}
              onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
              onExportExcel={handleExportExcel}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {labs.map((lab) => {
            const addedCount = lab.count - lab.baseCount;
            const extraDeviceQty = appData.labUnits.filter(
              (u) =>
                u.labId === lab.id &&
                u.deviceType !== 'PC' &&
                (u.unitStatus || 'Aktif') === 'Aktif'
            ).length;

            return (
              <div
                key={lab.id}
                className="rounded-2xl border border-slate-200 p-4 bg-slate-50/70 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-extrabold text-slate-900 text-sm">{lab.shortName}</span>
                    {addedCount > 0 ? (
                      <span className="text-[11px] font-bold text-blue-700 tabular-nums">
                        +{addedCount} PC
                      </span>
                    ) : addedCount < 0 ? (
                      <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                        {addedCount} PC
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500">Awal {lab.baseCount}</span>
                    )}
                  </div>
                  <p className="text-2xl font-extrabold text-blue-900 mt-1 tabular-nums">
                    {lab.count} <span className="text-xs font-normal text-slate-500">Unit PC</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    Non-PC: <strong className="text-emerald-700">{extraDeviceQty} unit</strong> ·{' '}
                    <span>{lab.status}</span>
                  </p>
                </div>

                <div className="pt-2.5 border-t border-slate-200/80 flex items-center justify-between gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => openAdjustModal(lab)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold flex items-center gap-1"
                  >
                    <SlidersHorizontal className="w-3 h-3 text-blue-700" />
                    <span>Edit Jumlah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetLab(lab.id);
                      setUnitLabFilter(lab.id);
                    }}
                    className="text-blue-700 hover:underline font-semibold"
                  >
                    + Unit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Device Form (Creates Individual Units + Logs) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <PackagePlus className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-base">
              Tambah Perangkat Baru ke Laboratorium
            </h4>
            <p className="text-xs text-slate-500">
              Setiap unit yang ditambahkan otomatis dibuatkan data perangkat individual dengan kode
              inventaris unik serta tercatat di Riwayat Perubahan Inventaris.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Laboratorium Tujuan
              </label>
              <select
                value={targetLab}
                onChange={(e) => setTargetLab(e.target.value as LabId)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              >
                {labs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.shortName} ({l.count} Unit PC)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jenis Perangkat
              </label>
              <select
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value as InventoryDeviceType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              >
                {appData.labDeviceTypes.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt === 'PC' ? 'PC (Unit Komputer / Workstation)' : dt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jumlah Unit Ditambah
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={qty}
                onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Perubahan
              </label>
              <input
                type="date"
                required
                value={addDate}
                onChange={(e) => setAddDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div
            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
              deviceType === 'PC'
                ? 'bg-blue-50/80 border-blue-200/80'
                : 'bg-emerald-50/80 border-emerald-200/80'
            }`}
          >
            <span
              className={
                deviceType === 'PC' ? 'text-blue-900 font-medium' : 'text-emerald-900 font-medium'
              }
            >
              {deviceType === 'PC'
                ? `Menambah ${safeQty} data unit PC baru ke ${selectedLabMeta.shortName} (otomatis memperbarui lembar pemeriksaan):`
                : `Menambah ${safeQty} unit ${deviceType} individual ke ${selectedLabMeta.shortName}:`}
            </span>
            <strong
              className={`font-mono font-bold bg-white px-2.5 py-1 rounded-lg border self-start sm:self-auto tabular-nums ${
                deviceType === 'PC'
                  ? 'text-blue-800 border-blue-200'
                  : 'text-emerald-800 border-emerald-200'
              }`}
            >
              {deviceType === 'PC'
                ? safeQty === 1
                  ? `${startStr} (+1 Unit · Total ${endNum})`
                  : `${startStr} s/d ${endStr} (+${safeQty} Unit · Total ${endNum})`
                : `+${safeQty} Unit ${deviceType}`}
            </strong>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Merek</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Contoh: Lenovo / Asus / Logitech"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tipe / Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Contoh: ThinkCentre M720"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Spesifikasi / Keterangan
              </label>
              <input
                type="text"
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="Contoh: Core i5 Gen 12, RAM 16GB, SSD 512GB"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Alasan Penambahan *
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Pengadaan unit baru Dana BOS Tahun 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Petugas Pencatat *
              </label>
              <input
                type="text"
                required
                value={officer}
                onChange={(e) => setOfficer(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="w-full sm:w-auto py-3 px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm shadow-md shadow-blue-700/20 transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Simpan &amp; Buat Data Unit</span>
            </button>
          </div>
        </form>
      </div>

      {/* Individual Device Registry per Lab (Requirement 1 & 8) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Daftar Unit Perangkat Individual Lab Komputer ({filteredUnits.length} Unit)
              </h3>
              <p className="text-xs text-slate-500">
                Kelola identitas setiap unit komputer/perangkat, ubah data, pindahkan antar-lab,
                atau keluarkan unit yang sudah tidak digunakan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setUnitLabFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  unitLabFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Semua Lab
              </button>
              {labs.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setUnitLabFilter(l.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition tabular-nums ${
                    unitLabFilter === l.id
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {l.shortName.replace('Lab Komputer ', 'Lab ')} ({l.count})
                </button>
              ))}
            </div>

            <select
              value={unitTypeFilter}
              onChange={(e) => setUnitTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            >
              <option value="all">Semua Jenis Perangkat</option>
              {appData.labDeviceTypes.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[200px]">
              <input
                type="text"
                value={unitSearch}
                onChange={(e) => setUnitSearch(e.target.value)}
                placeholder="Cari kode unik (LAB1-PC-001), nama, merek, atau serial..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>

            {archivedUnitCount > 0 && (
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchivedUnits}
                  onChange={(e) => setShowArchivedUnits(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Arsip ({archivedUnitCount})</span>
              </label>
            )}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
              <tr>
                <th className="py-3 px-4">Kode Unik</th>
                <th className="py-3 px-4">Laboratorium</th>
                <th className="py-3 px-4">Nama &amp; Identitas Perangkat</th>
                <th className="py-3 px-4">Merek / Spesifikasi</th>
                <th className="py-3 px-4">Kondisi</th>
                <th className="py-3 px-4 text-right">Aksi Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Tidak ada perangkat terdaftar pada filter ini.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((unit) => {
                  const labLabel = labs.find((l) => l.id === unit.labId)?.shortName || unit.labId;
                  const archived = isLabUnitArchived(unit);
                  return (
                    <tr key={unit.id} className={`hover:bg-slate-50 ${archived ? 'opacity-60 bg-slate-50/70' : ''}`}>
                      <td className="py-2.5 px-4 font-mono font-bold text-blue-900 whitespace-nowrap">
                        {unit.code}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {labLabel}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{unit.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {unit.deviceType}
                          {unit.serialNumber ? ` · SN: ${unit.serialNumber}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        <div>
                          {unit.brand} {unit.model !== '-' ? `· ${unit.model}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">
                          {unit.specs || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        <div>{unit.condition}</div>
                        <div className="text-[10px] font-medium text-slate-500">
                          {unit.unitStatus || 'Aktif'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-1 whitespace-nowrap">
                        {!archived ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditUnitModal({ ...unit })}
                              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold inline-flex items-center gap-1"
                              title="Ubah identitas perangkat"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Identitas</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openMoveModal(unit)}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold inline-flex items-center gap-1"
                              title="Pindahkan ke laboratorium lain"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>Pindah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteUnitModal(unit);
                                setDeleteDate(getTodayISO());
                                setDeleteReason('');
                              }}
                              className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold inline-flex items-center gap-1"
                              title="Arsipkan / keluarkan perangkat dari inventaris aktif"
                            >
                              <MinusCircle className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">
                            Diarsipkan
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preserved Legacy Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Log Penambahan Perangkat Labkom
            </h3>
            <p className="text-xs text-slate-500">
              Catatan batch penambahan unit PC dan perangkat tambahan laboratorium
            </p>
          </div>
          <div className="flex flex-wrap gap-2 self-start sm:self-auto">
            <select
              value={filterDevice}
              onChange={(e) => setFilterDevice(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
            >
              <option value="all">Semua Jenis Perangkat</option>
              {INVENTORY_DEVICE_TYPES.map((dt) => (
                <option key={dt.value} value={dt.value}>
                  {dt.value}
                </option>
              ))}
            </select>
            <select
              value={filterLab}
              onChange={(e) => setFilterLab(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
            >
              <option value="all">Semua Laboratorium</option>
              {labs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Laboratorium</th>
                <th className="py-3.5 px-4">Jenis Perangkat</th>
                <th className="py-3.5 px-4">Jumlah &amp; Nomor Unit</th>
                <th className="py-3.5 px-4">Spesifikasi &amp; Keterangan</th>
                <th className="py-3.5 px-4">Petugas</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Belum ada catatan batch penambahan perangkat.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const devName =
                    log.deviceType ||
                    (log.category === 'Unit PC Baru' ? 'PC' : 'Perangkat Cadangan');
                  const isNewPC = devName === 'PC';

                  return (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {formatIndoDateFull(log.date)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{log.labShortName}</td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {isNewPC ? 'PC (Unit Komputer)' : devName}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-blue-900 tabular-nums">
                        {log.detailRange}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{log.specs || '-'}</td>
                      <td className="py-3 px-4 text-slate-600">{log.officer}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => confirmDelete(log)}
                          className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold transition"
                          title="Hapus catatan"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Edit Jumlah Komputer Lab Langsung */}
      {adjustLabModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <form
            onSubmit={submitAdjustLabCount}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  Edit Jumlah PC · {adjustLabModal.shortName}
                </h4>
                <p className="text-xs text-slate-500">
                  Menambah atau mengurangi data unit komputer individual secara otomatis
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustLabModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs tabular-nums">
              <div>
                <span className="text-slate-500">Saat Ini</span>
                <p className="font-bold text-slate-900 text-base">{adjustLabModal.count}</p>
              </div>
              <div>
                <span className="text-slate-500">Perubahan</span>
                <p
                  className={`font-bold text-base ${
                    adjustCount - adjustLabModal.count > 0
                      ? 'text-emerald-700'
                      : adjustCount - adjustLabModal.count < 0
                        ? 'text-red-700'
                        : 'text-slate-600'
                  }`}
                >
                  {adjustCount - adjustLabModal.count > 0
                    ? `+${adjustCount - adjustLabModal.count}`
                    : adjustCount - adjustLabModal.count}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Jumlah Akhir</span>
                <p className="font-bold text-blue-800 text-base">{adjustCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Komputer Baru *
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  required
                  value={adjustCount}
                  onChange={(e) => setAdjustCount(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Perubahan *
                </label>
                <input
                  type="date"
                  required
                  value={adjustDate}
                  onChange={(e) => setAdjustDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Perubahan (Wajib) *
              </label>
              <textarea
                rows={2}
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Contoh: Pembelian 5 komputer baru / Penghapusan 2 komputer rusak total..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustLabModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Simpan Penyesuaian
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edit Identitas Unit */}
      {editUnitModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <form
            onSubmit={submitEditUnit}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="font-bold text-slate-900 text-base">
                Ubah Identitas Perangkat Lab
              </h4>
              <button
                type="button"
                onClick={() => setEditUnitModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kode Unik *</label>
                <input
                  type="text"
                  required
                  value={editUnitModal.code}
                  onChange={(e) => setEditUnitModal({ ...editUnitModal, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Perangkat *</label>
                <input
                  type="text"
                  required
                  value={editUnitModal.name}
                  onChange={(e) => setEditUnitModal({ ...editUnitModal, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Merek</label>
                <input
                  type="text"
                  value={editUnitModal.brand}
                  onChange={(e) => setEditUnitModal({ ...editUnitModal, brand: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tipe / Model</label>
                <input
                  type="text"
                  value={editUnitModal.model}
                  onChange={(e) => setEditUnitModal({ ...editUnitModal, model: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Seri</label>
                <input
                  type="text"
                  value={editUnitModal.serialNumber || ''}
                  onChange={(e) =>
                    setEditUnitModal({ ...editUnitModal, serialNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kondisi</label>
                <select
                  value={editUnitModal.condition}
                  onChange={(e) =>
                    setEditUnitModal({
                      ...editUnitModal,
                      condition: e.target.value as AssetCondition,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                >
                  {ASSET_CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Spesifikasi</label>
                <input
                  type="text"
                  value={editUnitModal.specs}
                  onChange={(e) => setEditUnitModal({ ...editUnitModal, specs: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={editUnitModal.notes}
                  onChange={(e) => setEditUnitModal({ ...editUnitModal, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditUnitModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Simpan Identitas
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Pindahkan Unit Antar Lab */}
      {moveUnitModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <form
            onSubmit={submitMoveUnit}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-slate-900 text-base">Pindahkan Perangkat Antar-Lab</h4>
                <p className="text-xs text-slate-500 font-mono">
                  {moveUnitModal.code} · {moveUnitModal.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoveUnitModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Laboratorium Tujuan *</label>
                <select
                  value={moveTargetLab}
                  onChange={(e) => setMoveTargetLab(e.target.value as LabId)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold"
                >
                  {labs
                    .filter((l) => l.id !== moveUnitModal.labId)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.shortName} ({l.count} PC)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Mutasi *</label>
                <input
                  type="date"
                  required
                  value={moveDate}
                  onChange={(e) => setMoveDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Pemindahan (Wajib) *
              </label>
              <textarea
                rows={2}
                required
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                placeholder="Contoh: Pemerataan kapasitas praktikum ke Lab Komputer 2..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMoveUnitModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Pindahkan Perangkat
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Hapus / Keluarkan Unit */}
      {deleteUnitModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <form
            onSubmit={submitDeleteUnit}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-red-700 text-base">
                  Arsipkan / Keluarkan Perangkat Lab
                </h4>
                <p className="text-xs text-slate-500 font-mono">
                  {deleteUnitModal.code} · {deleteUnitModal.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteUnitModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
              Perangkat akan dinonaktifkan dari inventaris aktif (termasuk Inventaris Sekolah)
              tanpa menghapus riwayat pemeriksaan maupun riwayat perubahan stok.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Pengarsipan *
              </label>
              <input
                type="date"
                required
                value={deleteDate}
                onChange={(e) => setDeleteDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Penghapusan / Pengurangan (Wajib) *
              </label>
              <textarea
                rows={2}
                required
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Contoh: Perangkat rusak berat tidak dapat diperbaiki / dihapus dari inventaris..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteUnitModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Arsipkan &amp; Catat Riwayat
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
