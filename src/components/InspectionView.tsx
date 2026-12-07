import {
  AlertCircle,
  Check,
  CheckCheck,
  CheckCircle2,
  Edit3,
  Key,
  Layers,
  Lock,
  MinusCircle,
  PlusCircle,
  Save,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  COMPONENTS,
  CONDITIONS,
  DEVICE_CHECK_RESULTS,
  LAB_DEVICE_STATUSES,
} from '../constants';
import {
  AppData,
  ComponentId,
  ConditionValue,
  DeviceCheckResult,
  ExtraDeviceCheck,
  InspectionSession,
  LabConfig,
  LabDeviceStatus,
  LabId,
  PCUnit,
  SessionStatus,
  UniversalPrintDocument,
} from '../types';
import { detectSemester, formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import {
  buildSessionKey,
  computeSessionDeviceMetrics,
  createEmptyLabSession,
  exportExcelWorkbook,
  resolvePCCheckCondition,
} from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface InspectionViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  selectedLabId: LabId;
  selectedDate: string;
  onChangeLabId: (labId: LabId) => void;
  onChangeDate: (date: string) => void;
  onSaveSession: (session: InspectionSession) => Promise<boolean> | boolean;
  onAddLabDevices: (payload: {
    labId: LabId;
    deviceType: string;
    qty: number;
    dateStr: string;
    brand?: string;
    model?: string;
    specs?: string;
    reason: string;
    officer: string;
  }) => void;
  onReduceLabDevices: (payload: {
    labId: LabId;
    deviceType: string;
    qty: number;
    targetStatus: LabDeviceStatus;
    dateStr: string;
    reason: string;
    officer: string;
  }) => void;
  onAdjustLabDeviceCount: (payload: {
    labId: LabId;
    deviceType: string;
    targetCount: number;
    reduceStatus: LabDeviceStatus;
    dateStr: string;
    reason: string;
    officer: string;
  }) => void;
  onAddLabDeviceType: (deviceType: string) => void;
  onUpdateLabUnitStatus: (payload: {
    unitId: string;
    status: LabDeviceStatus;
    dateStr: string;
    reason: string;
    officer: string;
  }) => void;
  onOpenPreview: (doc: UniversalPrintDocument, onExcel: () => void) => void;
  onDirectPrint: (doc: UniversalPrintDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onConfirmAction: (opts: {
    title: string;
    subtitle: string;
    message: string;
    confirmText: string;
    onConfirm: () => void;
  }) => void;
}

type ManagerMode = 'add' | 'reduce' | 'edit' | 'add-type';

const STATUS_STYLE_MAP: Record<LabDeviceStatus, string> = {
  Aktif: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Tidak Aktif': 'bg-slate-100 text-slate-700 border-slate-300',
  Dipindahkan: 'bg-blue-50 text-blue-700 border-blue-200',
  'Dihapus dari inventaris': 'bg-red-50 text-red-700 border-red-200',
};

const RESULT_BUTTON_STYLE: Record<DeviceCheckResult, string> = {
  'Belum Diperiksa': 'bg-slate-700 text-white border-slate-700',
  Baik: 'bg-emerald-600 text-white border-emerald-600',
  'Rusak Ringan': 'bg-amber-500 text-white border-amber-500',
  'Rusak Berat': 'bg-red-600 text-white border-red-600',
};

export function InspectionView({
  appData,
  labs,
  activeOfficer,
  selectedLabId,
  selectedDate,
  onChangeLabId,
  onChangeDate,
  onSaveSession,
  onAddLabDevices,
  onReduceLabDevices,
  onAdjustLabDeviceCount,
  onAddLabDeviceType,
  onUpdateLabUnitStatus,
  onOpenPreview,
  onDirectPrint,
  onNotify,
  onConfirmAction,
}: InspectionViewProps) {
  const semester = detectSemester(selectedDate);
  const sessionKey = buildSessionKey(selectedDate, semester, selectedLabId);

  const [draft, setDraft] = useState<InspectionSession>(() =>
    createEmptyLabSession(
      selectedDate,
      semester,
      selectedLabId,
      labs,
      activeOfficer,
      appData.labUnits
    )
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [deviceScopeFilter, setDeviceScopeFilter] = useState<'all' | 'pc' | 'extra'>('all');
  const [showArchivedRows, setShowArchivedRows] = useState(true);

  // Device Manager Modal state
  const [managerOpen, setManagerOpen] = useState(false);
  const [managerMode, setManagerMode] = useState<ManagerMode>('add');
  const [mgrLabId, setMgrLabId] = useState<LabId>(selectedLabId);
  const [mgrDeviceType, setMgrDeviceType] = useState<string>('PC');
  const [mgrQty, setMgrQty] = useState<number>(1);
  const [mgrTargetCount, setMgrTargetCount] = useState<number>(20);
  const [mgrReduceStatus, setMgrReduceStatus] = useState<LabDeviceStatus>('Tidak Aktif');
  const [mgrBrand, setMgrBrand] = useState('');
  const [mgrModel, setMgrModel] = useState('');
  const [mgrSpecs, setMgrSpecs] = useState('');
  const [mgrReason, setMgrReason] = useState('');
  const [mgrDate, setMgrDate] = useState<string>(getTodayISO());
  const [newDeviceTypeInput, setNewDeviceTypeInput] = useState('');

  // Sync draft cleanly when lab, date, saved session, or single-source inventory units change
  useEffect(() => {
    const labMeta = labs.find((l) => l.id === selectedLabId);
    const saved = appData.sessions[sessionKey];

    const activePCUnits = appData.labUnits
      .filter(
        (u) =>
          u.labId === selectedLabId &&
          u.deviceType === 'PC' &&
          (u.unitStatus || 'Aktif') === 'Aktif'
      )
      .sort((a, b) => a.unitNumber - b.unitNumber);

    const activeExtraUnits = appData.labUnits
      .filter(
        (u) =>
          u.labId === selectedLabId &&
          u.deviceType !== 'PC' &&
          (u.unitStatus || 'Aktif') === 'Aktif'
      )
      .sort((a, b) => a.deviceType.localeCompare(b.deviceType) || a.code.localeCompare(b.code));

    if (saved) {
      const cloned: InspectionSession = JSON.parse(JSON.stringify(saved));
      const unitsById = new Map(appData.labUnits.map((u) => [u.id, u]));

      // 1. Sync existing PC rows' archive status without deleting historical inspection rows
      const existingUnitIds = new Set<string>();
      cloned.pcs = (cloned.pcs || []).map((pc, idx) => {
        const inferredStatus: LabDeviceStatus = pc.unitStatus || 'Aktif';
        if (pc.unitId) {
          existingUnitIds.add(pc.unitId);
          const unit = unitsById.get(pc.unitId);
          const syncedStatus: LabDeviceStatus = unit
            ? unit.unitStatus || 'Aktif'
            : 'Dihapus dari inventaris';
          const resolvedStatus =
            syncedStatus === 'Aktif' && unit && unit.labId !== selectedLabId
              ? 'Dipindahkan'
              : syncedStatus;
          return {
            ...pc,
            inventoryCode: unit?.code || pc.inventoryCode,
            unitStatus:
              pc.unitStatus && pc.unitStatus !== 'Aktif' ? pc.unitStatus : resolvedStatus,
            overallCondition: resolvePCCheckCondition(pc, cloned.status),
          };
        }

        // Legacy row without unitId: link positionally if still within active count
        const mappedUnit = activePCUnits[idx];
        if (mappedUnit) {
          existingUnitIds.add(mappedUnit.id);
          return {
            ...pc,
            unitId: mappedUnit.id,
            inventoryCode: mappedUnit.code,
            unitStatus: inferredStatus,
            overallCondition: resolvePCCheckCondition(pc, cloned.status),
          };
        }
        return {
          ...pc,
          unitStatus:
            inferredStatus === 'Aktif' ? 'Dihapus dari inventaris' : inferredStatus,
          overallCondition: resolvePCCheckCondition(pc, cloned.status),
        };
      });

      // 2. Append newly added active PCs from inventory automatically
      activePCUnits.forEach((unit) => {
        if (!existingUnitIds.has(unit.id)) {
          const nextIdx = cloned.pcs.length + 1;
          const comps = {} as Record<ComponentId, ConditionValue>;
          COMPONENTS.forEach((c) => {
            comps[c.id] = 'Baik';
          });
          cloned.pcs.push({
            pcNumber: `PC ${String(nextIdx).padStart(2, '0')}`,
            index: nextIdx,
            unitId: unit.id,
            inventoryCode: unit.code,
            deviceType: 'PC',
            unitStatus: 'Aktif',
            overallCondition: 'Belum Diperiksa',
            inspected: false,
            components: comps,
            note: '',
          });
        }
      });

      // 3. Sync extraDevices (non-PC lab equipment) preserving existing records
      const existingExtraById = new Map<string, ExtraDeviceCheck>();
      (cloned.extraDevices || []).forEach((ext) => {
        existingExtraById.set(ext.unitId, ext);
      });

      const mergedExtras: ExtraDeviceCheck[] = [];
      (cloned.extraDevices || []).forEach((ext) => {
        const unit = unitsById.get(ext.unitId);
        let nextStatus: LabDeviceStatus = ext.unitStatus || 'Aktif';
        if (!unit) {
          nextStatus = 'Dihapus dari inventaris';
        } else if (unit.labId !== selectedLabId) {
          nextStatus = 'Dipindahkan';
        } else if (unit.unitStatus && unit.unitStatus !== 'Aktif') {
          nextStatus = unit.unitStatus;
        }
        mergedExtras.push({
          ...ext,
          inventoryCode: unit?.code || ext.inventoryCode,
          deviceName: unit?.name || ext.deviceName,
          unitStatus: ext.unitStatus !== 'Aktif' ? ext.unitStatus : nextStatus,
        });
      });

      activeExtraUnits.forEach((unit) => {
        if (!existingExtraById.has(unit.id)) {
          mergedExtras.push({
            unitId: unit.id,
            inventoryCode: unit.code,
            deviceName: unit.name,
            deviceType: unit.deviceType,
            unitStatus: unit.unitStatus || 'Aktif',
            condition: 'Belum Diperiksa',
            note: '',
          });
        }
      });

      cloned.extraDevices = mergedExtras;
      cloned.pcCount = labMeta ? labMeta.count : activePCUnits.length;
      setDraft(cloned);
    } else {
      setDraft(
        createEmptyLabSession(
          selectedDate,
          semester,
          selectedLabId,
          labs,
          activeOfficer,
          appData.labUnits
        )
      );
    }
  }, [
    sessionKey,
    appData.sessions,
    appData.labUnits,
    labs,
    selectedDate,
    semester,
    selectedLabId,
    activeOfficer,
  ]);

  const isLocked = draft.status === 'Selesai';

  const deviceMetrics = useMemo(() => computeSessionDeviceMetrics(draft), [draft]);

  const activeInventorySummary = useMemo(() => {
    const activeInLab = appData.labUnits.filter(
      (u) => u.labId === selectedLabId && (u.unitStatus || 'Aktif') === 'Aktif'
    );
    const byType = new Map<string, number>();
    activeInLab.forEach((u) => {
      byType.set(u.deviceType, (byType.get(u.deviceType) || 0) + 1);
    });
    return {
      totalActive: activeInLab.length,
      byType: Array.from(byType.entries()),
    };
  }, [appData.labUnits, selectedLabId]);

  const filteredPCs = useMemo(() => {
    if (deviceScopeFilter === 'extra') return [];
    const q = searchQuery.trim().toLowerCase();
    return draft.pcs.filter((pc) => {
      const status = pc.unitStatus || 'Aktif';
      if (!showArchivedRows && status !== 'Aktif') return false;
      if (!q) return true;
      return (
        pc.pcNumber.toLowerCase().includes(q) ||
        (pc.inventoryCode || '').toLowerCase().includes(q) ||
        (pc.note || '').toLowerCase().includes(q)
      );
    });
  }, [draft.pcs, searchQuery, deviceScopeFilter, showArchivedRows]);

  const filteredExtraDevices = useMemo(() => {
    if (deviceScopeFilter === 'pc') return [];
    const extras = draft.extraDevices || [];
    const q = searchQuery.trim().toLowerCase();
    return extras.filter((ext) => {
      if (!showArchivedRows && ext.unitStatus !== 'Aktif') return false;
      if (!q) return true;
      return (
        ext.deviceName.toLowerCase().includes(q) ||
        ext.inventoryCode.toLowerCase().includes(q) ||
        ext.deviceType.toLowerCase().includes(q) ||
        (ext.note || '').toLowerCase().includes(q)
      );
    });
  }, [draft.extraDevices, searchQuery, deviceScopeFilter, showArchivedRows]);

  const deriveOverallFromComponents = (
    comps: Record<ComponentId, ConditionValue>
  ): DeviceCheckResult => {
    const vals = Object.values(comps);
    if (vals.some((v) => v === 'Rusak' || v === 'Tidak Ada / Hilang')) return 'Rusak Berat';
    if (vals.some((v) => v === 'Perbaikan' || v === 'Dipindah')) return 'Rusak Ringan';
    return 'Baik';
  };

  const setComponentCondition = (pcIndex: number, compId: ComponentId, value: ConditionValue) => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      pcs: prev.pcs.map((pc) => {
        if (pc.index !== pcIndex) return pc;
        const nextComps = { ...pc.components, [compId]: value };
        return {
          ...pc,
          inspected: true,
          overallCondition: deriveOverallFromComponents(nextComps),
          components: nextComps,
        };
      }),
    }));
  };

  const setPCOverallCondition = (pcIndex: number, result: DeviceCheckResult) => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      pcs: prev.pcs.map((pc) => {
        if (pc.index !== pcIndex) return pc;
        if (result === 'Baik') {
          const resetComps = {} as Record<ComponentId, ConditionValue>;
          COMPONENTS.forEach((c) => {
            resetComps[c.id] = 'Baik';
          });
          return {
            ...pc,
            inspected: true,
            overallCondition: 'Baik',
            components: resetComps,
          };
        }
        return {
          ...pc,
          inspected: result !== 'Belum Diperiksa',
          overallCondition: result,
        };
      }),
    }));
  };

  const setPCStatus = (pc: PCUnit, status: LabDeviceStatus) => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      pcs: prev.pcs.map((p) => (p.index === pc.index ? { ...p, unitStatus: status } : p)),
    }));
    if (pc.unitId) {
      onUpdateLabUnitStatus({
        unitId: pc.unitId,
        status,
        dateStr: selectedDate,
        reason: `Perubahan status perangkat (${pc.inventoryCode || pc.pcNumber}) pada Pemeriksaan Lab`,
        officer: draft.officer || activeOfficer,
      });
    }
  };

  const setSinglePCGood = (pcIndex: number) => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      pcs: prev.pcs.map((pc) => {
        if (pc.index !== pcIndex) return pc;
        const resetComps = {} as Record<ComponentId, ConditionValue>;
        COMPONENTS.forEach((c) => {
          resetComps[c.id] = 'Baik';
        });
        return {
          ...pc,
          inspected: true,
          overallCondition: 'Baik',
          components: resetComps,
          note: '',
        };
      }),
    }));
  };

  const setAllGood = () => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      pcs: prev.pcs.map((pc) => {
        if ((pc.unitStatus || 'Aktif') !== 'Aktif') return pc;
        const resetComps = {} as Record<ComponentId, ConditionValue>;
        COMPONENTS.forEach((c) => {
          resetComps[c.id] = 'Baik';
        });
        return {
          ...pc,
          inspected: true,
          overallCondition: 'Baik',
          components: resetComps,
        };
      }),
      extraDevices: (prev.extraDevices || []).map((ext) =>
        ext.unitStatus === 'Aktif' ? { ...ext, condition: 'Baik' } : ext
      ),
    }));
    onNotify('Seluruh perangkat aktif pada laboratorium ini diatur ke kondisi Baik.', 'info');
  };

  const updatePCNote = (pcIndex: number, text: string) => {
    setDraft((prev) => ({
      ...prev,
      pcs: prev.pcs.map((pc) => (pc.index === pcIndex ? { ...pc, note: text } : pc)),
    }));
  };

  const updateExtraDeviceCondition = (unitId: string, condition: DeviceCheckResult) => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      extraDevices: (prev.extraDevices || []).map((ext) =>
        ext.unitId === unitId ? { ...ext, condition } : ext
      ),
    }));
  };

  const updateExtraDeviceStatus = (ext: ExtraDeviceCheck, status: LabDeviceStatus) => {
    if (isLocked) return;
    setDraft((prev) => ({
      ...prev,
      extraDevices: (prev.extraDevices || []).map((item) =>
        item.unitId === ext.unitId ? { ...item, unitStatus: status } : item
      ),
    }));
    onUpdateLabUnitStatus({
      unitId: ext.unitId,
      status,
      dateStr: selectedDate,
      reason: `Perubahan status perangkat (${ext.inventoryCode}) pada Pemeriksaan Lab`,
      officer: draft.officer || activeOfficer,
    });
  };

  const updateExtraDeviceNote = (unitId: string, note: string) => {
    setDraft((prev) => ({
      ...prev,
      extraDevices: (prev.extraDevices || []).map((ext) =>
        ext.unitId === unitId ? { ...ext, note } : ext
      ),
    }));
  };

  const unlockForEdit = () => {
    setDraft((prev) => ({ ...prev, status: 'Sedang Diperiksa' }));
    onNotify('Mode edit diaktifkan. Silakan perbarui data pemeriksaan.', 'info');
  };

  const handleSave = async (targetStatus: SessionStatus) => {
    const officer = draft.officer.trim();
    if (!officer) {
      onNotify('Harap isi Nama Petugas Pemeriksa terlebih dahulu.', 'error');
      return;
    }

    const finalSession: InspectionSession = {
      ...draft,
      officer,
      generalNotes: draft.generalNotes.trim(),
      status: targetStatus,
      updatedAt: new Date().toISOString(),
    };
    const ok = await onSaveSession(finalSession);
    if (!ok) return;

    setDraft(finalSession);
    if (targetStatus === 'Selesai') {
      onNotify(
        `Pemeriksaan ${finalSession.labShortName} (${formatIndoDateFull(finalSession.date)}) telah SELESAI & dikunci.`,
        'success'
      );
    } else {
      onNotify(
        `Progress pemeriksaan ${finalSession.labShortName} disimpan. Anda dapat melanjutkannya kapan saja.`,
        'success'
      );
    }
  };

  const confirmFinish = () => {
    onConfirmAction({
      title: 'Selesaikan Pemeriksaan?',
      subtitle: `${draft.labName} · ${formatIndoDateFull(draft.date)}`,
      message:
        'Status pemeriksaan akan ditandai sebagai SELESAI dan data akan masuk ke rekap laporan resmi. Anda tetap bisa membukanya kembali lewat tombol Edit Pemeriksaan.',
      confirmText: 'Ya, Selesaikan',
      onConfirm: () => {
        void handleSave('Selesai');
      },
    });
  };

  const openManager = (mode: ManagerMode, defaultType = 'PC') => {
    const activeCount = appData.labUnits.filter(
      (u) =>
        u.labId === selectedLabId &&
        u.deviceType === defaultType &&
        (u.unitStatus || 'Aktif') === 'Aktif'
    ).length;
    setManagerMode(mode);
    setMgrLabId(selectedLabId);
    setMgrDeviceType(defaultType);
    setMgrQty(1);
    setMgrTargetCount(activeCount);
    setMgrReduceStatus('Tidak Aktif');
    setMgrBrand('');
    setMgrModel('');
    setMgrSpecs('');
    setMgrReason('');
    setMgrDate(selectedDate || getTodayISO());
    setNewDeviceTypeInput('');
    setManagerOpen(true);
  };

  const currentMgrCount = useMemo(() => {
    return appData.labUnits.filter(
      (u) =>
        u.labId === mgrLabId &&
        u.deviceType === mgrDeviceType &&
        (u.unitStatus || 'Aktif') === 'Aktif'
    ).length;
  }, [appData.labUnits, mgrLabId, mgrDeviceType]);

  const handleManagerSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (managerMode === 'add-type') {
      const cleaned = newDeviceTypeInput.trim();
      if (!cleaned) {
        onNotify('Nama jenis perangkat baru wajib diisi.', 'error');
        return;
      }
      onAddLabDeviceType(cleaned);
      setMgrDeviceType(cleaned);
      setNewDeviceTypeInput('');
      setManagerMode('add');
      return;
    }

    const cleanReason = mgrReason.trim();
    if (!cleanReason) {
      onNotify('Alasan perubahan jumlah perangkat wajib diisi.', 'error');
      return;
    }

    if (managerMode === 'add') {
      if (mgrQty < 1) {
        onNotify('Jumlah perangkat ditambahkan minimal 1.', 'error');
        return;
      }
      onAddLabDevices({
        labId: mgrLabId,
        deviceType: mgrDeviceType,
        qty: mgrQty,
        dateStr: mgrDate || getTodayISO(),
        brand: mgrBrand.trim() || 'Standar Sekolah',
        model: mgrModel.trim() || mgrDeviceType,
        specs: mgrSpecs.trim(),
        reason: cleanReason,
        officer: draft.officer || activeOfficer,
      });
      if (mgrLabId !== selectedLabId) {
        onChangeLabId(mgrLabId);
      }
      setManagerOpen(false);
    } else if (managerMode === 'reduce') {
      if (mgrQty < 1) {
        onNotify('Jumlah pengurangan minimal 1.', 'error');
        return;
      }
      if (mgrQty > currentMgrCount) {
        onNotify(
          `Jumlah pengurangan (${mgrQty}) melebihi stok aktif saat ini (${currentMgrCount}).`,
          'error'
        );
        return;
      }
      onReduceLabDevices({
        labId: mgrLabId,
        deviceType: mgrDeviceType,
        qty: mgrQty,
        targetStatus: mgrReduceStatus,
        dateStr: mgrDate || getTodayISO(),
        reason: cleanReason,
        officer: draft.officer || activeOfficer,
      });
      setManagerOpen(false);
    } else if (managerMode === 'edit') {
      if (mgrTargetCount < 0) {
        onNotify('Jumlah perangkat tidak boleh bernilai negatif.', 'error');
        return;
      }
      if (mgrTargetCount === currentMgrCount) {
        onNotify('Jumlah perangkat tidak berubah.', 'info');
        return;
      }
      onAdjustLabDeviceCount({
        labId: mgrLabId,
        deviceType: mgrDeviceType,
        targetCount: mgrTargetCount,
        reduceStatus: mgrReduceStatus,
        dateStr: mgrDate || getTodayISO(),
        reason: cleanReason,
        officer: draft.officer || activeOfficer,
      });
      setManagerOpen(false);
    }
  };

  const buildPrintDoc = (): UniversalPrintDocument => {
    const pcRows: (string | number)[][] = filteredPCs.map((pc) => [
      `${pc.pcNumber}${pc.inventoryCode ? ` (${pc.inventoryCode})` : ''}`,
      'Komputer PC',
      pc.unitStatus || 'Aktif',
      resolvePCCheckCondition(pc, draft.status),
      ...COMPONENTS.map((c) => pc.components[c.id] || 'Baik'),
      pc.note || '-',
    ]);

    const extraRows: (string | number)[][] = filteredExtraDevices.map((ext) => [
      `${ext.deviceName} (${ext.inventoryCode})`,
      ext.deviceType,
      ext.unitStatus,
      ext.condition,
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      ext.note || '-',
    ]);

    return {
      title: `Laporan Pemeriksaan ${draft.labName}`,
      subtitle: `Status Sesi: ${draft.status} · Petugas: ${draft.officer} · Catatan: ${
        draft.generalNotes || '-'
      }`,
      orientation: 'landscape',
      periodLabel: `${formatIndoDateFull(draft.date)} (Semester ${draft.semester})`,
      columns: [
        'Perangkat / Kode',
        'Jenis',
        'Status Unit',
        'Kondisi',
        ...COMPONENTS.map((c) => c.short),
        'Catatan',
      ],
      rows: [...pcRows, ...extraRows],
      summaryPairs: [
        { label: 'Nama Laboratorium', value: draft.labName },
        { label: 'Total Perangkat', value: deviceMetrics.totalDevices },
        { label: 'Perangkat Diperiksa', value: deviceMetrics.inspectedCount },
        { label: 'Kondisi Baik', value: deviceMetrics.baikCount },
        { label: 'Rusak Ringan', value: deviceMetrics.rusakRinganCount },
        { label: 'Rusak Berat', value: deviceMetrics.rusakBeratCount },
        { label: 'Belum Diperiksa', value: deviceMetrics.belumDiperiksaCount },
        { label: 'Unit Aktif Inventaris', value: activeInventorySummary.totalActive },
      ],
      signatureMode: 'three',
      officerName: draft.officer || activeOfficer,
    };
  };

  const handleExportExcel = () => {
    const filename = `Pemeriksaan_${draft.labShortName.replace(/\s+/g, '_')}_${draft.date}.xlsx`;
    exportExcelWorkbook([draft], filename);
    onNotify(`File Excel "${filename}" berhasil diunduh.`, 'success');
  };

  const statusBadgeClass =
    draft.status === 'Selesai'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : draft.status === 'Sedang Diperiksa'
        ? 'bg-amber-100 text-amber-800 border-amber-300'
        : 'bg-slate-100 text-slate-700 border-slate-300';

  return (
    <section className="space-y-5">
      {/* Top Report & Action Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Cetak &amp; Ekspor Lembar Pemeriksaan ({draft.labShortName})
          </h3>
          <p className="text-xs text-slate-500">
            Preview A4, Cetak Langsung, Download PDF (3 tanda tangan), atau Export Excel (.xlsx)
          </p>
        </div>
        <ReportActionBar
          onPreview={() => onOpenPreview(buildPrintDoc(), handleExportExcel)}
          onPrint={() => onDirectPrint(buildPrintDoc())}
          onDownloadPdf={() => onDirectPrint(buildPrintDoc())}
          onExportExcel={handleExportExcel}
        />
      </div>

      {/* Control Panel & Device Management Buttons */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                Lembar Pemeriksaan Perangkat Lab
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${statusBadgeClass}`}
              >
                {draft.status}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Terhubung langsung dengan Inventaris Lab Komputer (1 sumber data). Perubahan jumlah
              mempertahankan seluruh arsip pemeriksaan sebelumnya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <button
              type="button"
              onClick={() => openManager('edit', 'PC')}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Kelola Jumlah Perangkat</span>
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/80">
              <Key className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="font-mono text-slate-700">{sessionKey}</span>
            </div>
          </div>
        </div>

        {/* Flexible Device Adjustment Buttons (Req N.2) */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            <span className="font-bold text-slate-900">{draft.labName}:</span>{' '}
            <span className="font-semibold text-blue-700 tabular-nums">
              {activeInventorySummary.totalActive} perangkat aktif di inventaris
            </span>
            {activeInventorySummary.byType.length > 0 && (
              <span className="text-slate-500 ml-1.5">
                ({activeInventorySummary.byType.map(([t, c]) => `${c} ${t}`).join(', ')})
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openManager('add', 'PC')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>+ Tambah Perangkat</span>
            </button>
            <button
              type="button"
              onClick={() => openManager('reduce', 'PC')}
              className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <MinusCircle className="w-3.5 h-3.5" />
              <span>- Kurangi Perangkat</span>
            </button>
            <button
              type="button"
              onClick={() => openManager('edit', 'PC')}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 text-blue-700" />
              <span>Edit Jumlah Perangkat</span>
            </button>
            <button
              type="button"
              onClick={() => openManager('add-type', 'Perangkat lainnya')}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Tambah Jenis Perangkat</span>
            </button>
          </div>
        </div>

        {/* Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Pilih Laboratorium
            </label>
            <select
              value={selectedLabId}
              onChange={(e) => onChangeLabId(e.target.value as LabId)}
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
              Tanggal Pemeriksaan
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onChangeDate(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
            <p className="text-[11px] font-medium text-blue-700 mt-1">
              Hari: {formatIndoDateFull(selectedDate)} (Semester {semester})
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Petugas Pemeriksa
            </label>
            <input
              type="text"
              disabled={isLocked}
              value={draft.officer}
              onChange={(e) => setDraft((prev) => ({ ...prev, officer: e.target.value }))}
              placeholder="Nama petugas..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none disabled:bg-slate-100"
            />
          </div>
        </div>

        {/* Catatan Umum */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Catatan Umum Laboratorium (Kebersihan, AC, Jaringan, Kelistrikan, dll.)
          </label>
          <input
            type="text"
            disabled={isLocked}
            value={draft.generalNotes}
            onChange={(e) => setDraft((prev) => ({ ...prev, generalNotes: e.target.value }))}
            placeholder="Contoh: Ruang bersih, AC berfungsi baik, koneksi internet lancar..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none disabled:bg-slate-100"
          />
        </div>

        {/* Quick Actions & Filter Bar */}
        <div className="pt-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={setAllGood}
              className={`px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
                isLocked ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <CheckCheck className="w-4 h-4" />
              <span>Set Semua Perangkat &ldquo;Baik&rdquo;</span>
            </button>

            <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setDeviceScopeFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  deviceScopeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Semua ({draft.pcs.length + (draft.extraDevices?.length || 0)})
              </button>
              <button
                type="button"
                onClick={() => setDeviceScopeFilter('pc')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  deviceScopeFilter === 'pc'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                PC ({draft.pcs.length})
              </button>
              <button
                type="button"
                onClick={() => setDeviceScopeFilter('extra')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  deviceScopeFilter === 'extra'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Non-PC ({draft.extraDevices?.length || 0})
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowArchivedRows((v) => !v)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                showArchivedRows
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {showArchivedRows ? 'Tampilkan Semua Status' : 'Hanya Unit Aktif'}
            </button>

            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode / nama perangkat..."
                className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-48 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600">
            <span>Status Kondisi:</span>
            <span className="text-emerald-700 font-semibold">Baik</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700 font-semibold">Rusak Ringan</span>
            <span aria-hidden="true">·</span>
            <span className="text-red-700 font-semibold">Rusak Berat</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-700 font-semibold">Belum Diperiksa</span>
          </div>
        </div>
      </div>

      {/* Locked Banner */}
      {isLocked && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-blue-950">
                Pemeriksaan Ini Berstatus &ldquo;Selesai&rdquo;
              </h4>
              <p className="text-xs text-blue-700">
                Data telah dikunci untuk menjaga keakuratan arsip laporan. Klik tombol{' '}
                <strong>Edit Pemeriksaan</strong> jika ingin melakukan pembaruan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={unlockForEdit}
            className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shadow-xs transition flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Pemeriksaan</span>
          </button>
        </div>
      )}

      {/* Inspection Summary Strip (Req N.6) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">Total Perangkat</span>
          <span className="font-bold text-sm text-slate-900 tabular-nums">
            {deviceMetrics.totalDevices}
          </span>
        </div>
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">Diperiksa</span>
          <span className="font-bold text-sm text-blue-700 tabular-nums">
            {deviceMetrics.inspectedCount}
          </span>
        </div>
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">Kondisi Baik</span>
          <span className="font-bold text-sm text-emerald-600 tabular-nums">
            {deviceMetrics.baikCount}
          </span>
        </div>
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">Rusak Ringan</span>
          <span className="font-bold text-sm text-amber-600 tabular-nums">
            {deviceMetrics.rusakRinganCount}
          </span>
        </div>
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">Rusak Berat</span>
          <span className="font-bold text-sm text-red-600 tabular-nums">
            {deviceMetrics.rusakBeratCount}
          </span>
        </div>
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">Belum Diperiksa</span>
          <span className="font-bold text-sm text-slate-700 tabular-nums">
            {deviceMetrics.belumDiperiksaCount}
          </span>
        </div>
      </div>

      {/* PC Cards List */}
      {deviceScopeFilter !== 'extra' && (
        <div className="space-y-3">
          {filteredPCs.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-500 text-sm">
              Tidak ada unit PC yang cocok dengan filter atau pencarian saat ini.
            </div>
          ) : (
            filteredPCs.map((pc) => {
              const overallCond = resolvePCCheckCondition(pc, draft.status);
              const unitStatus = pc.unitStatus || 'Aktif';
              const hasIssue = overallCond === 'Rusak Ringan' || overallCond === 'Rusak Berat';
              const borderClass =
                unitStatus !== 'Aktif'
                  ? 'border-slate-300 bg-slate-50/40 opacity-90'
                  : hasIssue
                    ? 'border-red-300 ring-1 ring-red-100'
                    : 'border-slate-200';
              const headerBg =
                unitStatus !== 'Aktif'
                  ? 'bg-slate-100/80'
                  : hasIssue
                    ? 'bg-red-50/60'
                    : 'bg-slate-50/80';

              return (
                <div
                  key={pc.unitId || pc.index}
                  className={`bg-white rounded-2xl border ${borderClass} overflow-hidden transition`}
                >
                  <div
                    className={`${headerBg} px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-xl bg-slate-900 text-white font-bold text-xs tracking-wide font-mono">
                        {pc.pcNumber}
                      </span>
                      {pc.inventoryCode && (
                        <span className="text-xs font-mono font-semibold text-slate-600">
                          {pc.inventoryCode}
                        </span>
                      )}
                      {overallCond === 'Belum Diperiksa' ? (
                        <span className="text-xs font-medium text-slate-500">
                          · Belum Diperiksa
                        </span>
                      ) : hasIssue ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
                          <AlertCircle className="w-3.5 h-3.5" /> {overallCond}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <Check className="w-3.5 h-3.5" /> Lengkap &amp; Baik
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Overall condition quick selector */}
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5">
                        {DEVICE_CHECK_RESULTS.map((res) => (
                          <button
                            key={res}
                            type="button"
                            disabled={isLocked}
                            onClick={() => setPCOverallCondition(pc.index, res)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition ${
                              overallCond === res
                                ? RESULT_BUTTON_STYLE[res]
                                : 'text-slate-600 hover:bg-slate-100'
                            } ${isLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                          >
                            {res}
                          </button>
                        ))}
                      </div>

                      {/* Device archive status selector */}
                      <select
                        disabled={isLocked}
                        value={unitStatus}
                        onChange={(e) => setPCStatus(pc, e.target.value as LabDeviceStatus)}
                        className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold focus:outline-none ${STATUS_STYLE_MAP[unitStatus]}`}
                        title="Status Perangkat di Laboratorium"
                      >
                        {LAB_DEVICE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => setSinglePCGood(pc.index)}
                          className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline ml-1"
                        >
                          Set Semua Baik
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-8 divide-y divide-slate-100">
                      {COMPONENTS.map((comp) => {
                        const currentVal = pc.components[comp.id] || 'Baik';
                        return (
                          <div
                            key={comp.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 py-2 first:pt-0 last:pb-0"
                          >
                            <span className="text-xs font-semibold text-slate-700 min-w-[145px]">
                              {comp.label}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {CONDITIONS.map((cond) => {
                                const isSelected = currentVal === cond.value;
                                const btnStyle = isSelected
                                  ? cond.activeClass
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100';
                                return (
                                  <button
                                    key={cond.value}
                                    type="button"
                                    disabled={isLocked}
                                    onClick={() =>
                                      setComponentCondition(pc.index, comp.id, cond.value)
                                    }
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition active:scale-95 ${btnStyle} ${
                                      isLocked ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'
                                    }`}
                                  >
                                    {cond.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-4 flex flex-col justify-between bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                          Catatan Kerusakan ({pc.pcNumber})
                        </label>
                        <textarea
                          rows={4}
                          disabled={isLocked}
                          value={pc.note || ''}
                          onChange={(e) => updatePCNote(pc.index, e.target.value)}
                          placeholder="Tulis detail kerusakan atau keterangan pindah/nonaktif di sini..."
                          className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-slate-800 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none disabled:bg-slate-100"
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-2">
                        7 komponen wajib diperiksa · arsip riwayat terjaga.
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Additional Lab Devices Inspection Section (Req N.4) */}
      {deviceScopeFilter !== 'pc' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Pemeriksaan Perangkat Pendukung &amp; Non-PC ({draft.labShortName})
                </h3>
                <p className="text-xs text-slate-500">
                  Monitor, Keyboard, Mouse, CPU, Headset, Webcam, UPS, Printer, Proyektor, Speaker,
                  dan jenis perangkat tambahan lainnya
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openManager('add', 'Proyektor')}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Tambah Perangkat Non-PC</span>
            </button>
          </div>

          {filteredExtraDevices.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <p>
                Belum ada perangkat pendukung non-PC terdaftar di <strong>{draft.labShortName}</strong>{' '}
                (seperti Proyektor, Printer, UPS, Webcam, Headset, Speaker).
              </p>
              <button
                type="button"
                onClick={() => openManager('add', 'Proyektor')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold transition"
              >
                <PlusCircle className="w-3.5 h-3.5 text-blue-700" />
                <span>+ Tambah Perangkat Pendukung</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Kode Inventaris</th>
                    <th className="py-3 px-4">Nama &amp; Jenis Perangkat</th>
                    <th className="py-3 px-4">Status Unit</th>
                    <th className="py-3 px-4">Kondisi Pemeriksaan</th>
                    <th className="py-3 px-4">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExtraDevices.map((ext) => (
                    <tr key={ext.unitId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {ext.inventoryCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{ext.deviceName}</div>
                        <div className="text-[11px] text-slate-500">{ext.deviceType}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={isLocked}
                          value={ext.unitStatus}
                          onChange={(e) =>
                            updateExtraDeviceStatus(ext, e.target.value as LabDeviceStatus)
                          }
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold focus:outline-none ${STATUS_STYLE_MAP[ext.unitStatus]}`}
                        >
                          {LAB_DEVICE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {DEVICE_CHECK_RESULTS.map((res) => (
                            <button
                              key={res}
                              type="button"
                              disabled={isLocked}
                              onClick={() => updateExtraDeviceCondition(ext.unitId, res)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                                ext.condition === res
                                  ? RESULT_BUTTON_STYLE[res]
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              } ${isLocked ? 'opacity-75 cursor-not-allowed' : ''}`}
                            >
                              {res}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={ext.note || ''}
                          onChange={(e) => updateExtraDeviceNote(ext.unitId, e.target.value)}
                          placeholder="Catatan kondisi perangkat..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-100"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Sticky Bottom Action Bar */}
      <div className="sticky bottom-16 lg:bottom-4 z-20 bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-slate-600 tabular-nums">
          Total <strong>{deviceMetrics.totalDevices}</strong> Perangkat · Diperiksa{' '}
          <strong className="text-blue-700">{deviceMetrics.inspectedCount}</strong> · Belum{' '}
          <strong>{deviceMetrics.belumDiperiksaCount}</strong>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2.5 w-full sm:w-auto">
          {isLocked ? (
            <button
              type="button"
              onClick={unlockForEdit}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Pemeriksaan</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleSave('Sedang Diperiksa')}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-sm transition flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Pemeriksaan</span>
              </button>
              <button
                type="button"
                onClick={confirmFinish}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold shadow-md shadow-blue-700/20 transition flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Selesaikan Pemeriksaan</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Modal: Kelola Jumlah & Jenis Perangkat (Req N.1–N.4) */}
      {managerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 my-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Kelola Jumlah &amp; Jenis Perangkat Laboratorium
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perubahan langsung tersinkronisasi dengan database Inventaris Lab Komputer dan
                  Riwayat Perubahan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagerOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 5 Labs Live Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {labs.map((l) => {
                const isActive = l.id === mgrLabId;
                const extraCount = appData.labUnits.filter(
                  (u) =>
                    u.labId === l.id &&
                    u.deviceType !== 'PC' &&
                    (u.unitStatus || 'Aktif') === 'Aktif'
                ).length;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setMgrLabId(l.id);
                      const countNow = appData.labUnits.filter(
                        (u) =>
                          u.labId === l.id &&
                          u.deviceType === mgrDeviceType &&
                          (u.unitStatus || 'Aktif') === 'Aktif'
                      ).length;
                      setMgrTargetCount(countNow);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      isActive
                        ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-300'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-slate-900 truncate">
                      {l.shortName}
                    </div>
                    <div className="text-xs font-extrabold text-blue-700 tabular-nums mt-0.5">
                      {l.count} PC
                    </div>
                    {extraCount > 0 && (
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        +{extraCount} non-PC
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Action Tabs */}
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setManagerMode('add')}
                className={`flex-1 py-2 px-3 rounded-lg font-semibold transition whitespace-nowrap ${
                  managerMode === 'add'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                + Tambah Perangkat
              </button>
              <button
                type="button"
                onClick={() => setManagerMode('reduce')}
                className={`flex-1 py-2 px-3 rounded-lg font-semibold transition whitespace-nowrap ${
                  managerMode === 'reduce'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                - Kurangi Perangkat
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagerMode('edit');
                  setMgrTargetCount(currentMgrCount);
                }}
                className={`flex-1 py-2 px-3 rounded-lg font-semibold transition whitespace-nowrap ${
                  managerMode === 'edit'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Edit Jumlah
              </button>
              <button
                type="button"
                onClick={() => setManagerMode('add-type')}
                className={`flex-1 py-2 px-3 rounded-lg font-semibold transition whitespace-nowrap ${
                  managerMode === 'add-type'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                + Jenis Perangkat
              </button>
            </div>

            <form onSubmit={handleManagerSubmit} className="space-y-4">
              {managerMode === 'add-type' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Jenis Perangkat Baru
                    </label>
                    <input
                      type="text"
                      required
                      value={newDeviceTypeInput}
                      onChange={(e) => setNewDeviceTypeInput(e.target.value)}
                      placeholder="Contoh: Router MikroTik, Switch Hub, Tablet, Access Point..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    Jenis perangkat tersedia:{' '}
                    <span className="text-slate-700 font-medium">
                      {appData.labDeviceTypes.join(', ')}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Laboratorium Target
                      </label>
                      <select
                        value={mgrLabId}
                        onChange={(e) => {
                          const nextLab = e.target.value as LabId;
                          setMgrLabId(nextLab);
                          const cnt = appData.labUnits.filter(
                            (u) =>
                              u.labId === nextLab &&
                              u.deviceType === mgrDeviceType &&
                              (u.unitStatus || 'Aktif') === 'Aktif'
                          ).length;
                          setMgrTargetCount(cnt);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                      >
                        {labs.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.shortName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Jenis Perangkat
                      </label>
                      <select
                        value={mgrDeviceType}
                        onChange={(e) => {
                          const nextType = e.target.value;
                          setMgrDeviceType(nextType);
                          const cnt = appData.labUnits.filter(
                            (u) =>
                              u.labId === mgrLabId &&
                              u.deviceType === nextType &&
                              (u.unitStatus || 'Aktif') === 'Aktif'
                          ).length;
                          setMgrTargetCount(cnt);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                      >
                        {appData.labDeviceTypes.map((dt) => (
                          <option key={dt} value={dt}>
                            {dt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      Jumlah aktif saat ini ({mgrDeviceType}):
                    </span>
                    <strong className="font-bold text-slate-900 tabular-nums">
                      {currentMgrCount} Unit
                    </strong>
                  </div>

                  {managerMode === 'add' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Jumlah Ditambahkan
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            required
                            value={mgrQty}
                            onChange={(e) =>
                              setMgrQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Merek (Opsional)
                          </label>
                          <input
                            type="text"
                            value={mgrBrand}
                            onChange={(e) => setMgrBrand(e.target.value)}
                            placeholder="Contoh: Logitech, Lenovo"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Tipe / Model
                          </label>
                          <input
                            type="text"
                            value={mgrModel}
                            onChange={(e) => setMgrModel(e.target.value)}
                            placeholder="Contoh: Core i5 / V100"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Spesifikasi Singkat
                        </label>
                        <input
                          type="text"
                          value={mgrSpecs}
                          onChange={(e) => setMgrSpecs(e.target.value)}
                          placeholder="Contoh: Intel Core i5, RAM 8GB, SSD 256GB..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                    </>
                  )}

                  {managerMode === 'reduce' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Jumlah Dikurangi
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, currentMgrCount)}
                          required
                          value={mgrQty}
                          onChange={(e) =>
                            setMgrQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Status Arsip Perangkat
                        </label>
                        <select
                          value={mgrReduceStatus}
                          onChange={(e) => setMgrReduceStatus(e.target.value as LabDeviceStatus)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                        >
                          <option value="Tidak Aktif">Tidak Aktif</option>
                          <option value="Dipindahkan">Dipindahkan</option>
                          <option value="Dihapus dari inventaris">
                            Dihapus dari inventaris
                          </option>
                        </select>
                      </div>
                    </div>
                  )}

                  {managerMode === 'edit' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Jumlah Perangkat Terbaru
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={300}
                          required
                          value={mgrTargetCount}
                          onChange={(e) =>
                            setMgrTargetCount(Math.max(0, parseInt(e.target.value, 10) || 0))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Status Bila Jumlah Berkurang
                        </label>
                        <select
                          value={mgrReduceStatus}
                          onChange={(e) => setMgrReduceStatus(e.target.value as LabDeviceStatus)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                        >
                          <option value="Tidak Aktif">Tidak Aktif</option>
                          <option value="Dipindahkan">Dipindahkan</option>
                          <option value="Dihapus dari inventaris">
                            Dihapus dari inventaris
                          </option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tanggal Perubahan
                      </label>
                      <input
                        type="date"
                        required
                        value={mgrDate}
                        onChange={(e) => setMgrDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Alasan Perubahan <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={mgrReason}
                        onChange={(e) => setMgrReason(e.target.value)}
                        placeholder="Contoh: Pengadaan 5 unit baru / 2 unit sudah tidak digunakan"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setManagerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm"
                >
                  {managerMode === 'add-type' ? 'Simpan Jenis Perangkat' : 'Simpan & Sinkronkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
