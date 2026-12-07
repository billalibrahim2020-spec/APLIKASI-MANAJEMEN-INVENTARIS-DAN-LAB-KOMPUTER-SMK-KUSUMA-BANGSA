import {
  ArchiveRestore,
  ArrowDownCircle,
  ArrowRightLeft,
  ArrowUpCircle,
  Building2,
  CheckSquare,
  Edit3,
  Eye,
  History,
  Layers,
  MinusCircle,
  Monitor,
  PackagePlus,
  Plus,
  QrCode,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import { ASSET_CONDITIONS } from '../constants';
import {
  AppData,
  AssetCondition,
  InventoryTransactionType,
  LabConfig,
  SchoolInventoryItem,
  UnifiedSchoolInventoryItem,
  UniversalPrintDocument,
  ViewId,
} from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import {
  buildUnifiedSchoolInventory,
  getConditionBreakdown,
} from '../utils/inventoryIntegration';
import {
  exportGenericExcel,
  generateInventoryCode,
  getAvailableQtyForItem,
  getBorrowedQtyForItem,
} from '../utils/labDataUtils';
import { ReportActionBar } from './ReportActionBar';

interface SchoolInventoryViewProps {
  appData: AppData;
  labs: LabConfig[];
  activeOfficer: string;
  onSaveItem: (
    itemData: Omit<SchoolInventoryItem, 'id' | 'code' | 'createdAt' | 'updatedAt' | 'createdBy'>,
    editingId?: string
  ) => void;
  onDeleteItem: (itemId: string) => void;
  onRestoreItem: (itemId: string) => void;
  onAdjustItemQty: (payload: {
    itemId: string;
    newQty: number;
    changeDate: string;
    reason: string;
    officer: string;
  }) => void;
  onItemTransaction: (payload: {
    itemId: string;
    transactionType: InventoryTransactionType;
    amount: number;
    targetLocation?: string;
    changeDate: string;
    reason: string;
    officer: string;
  }) => void;
  onAddCategory: (category: string) => void;
  onAddLocation: (location: string) => void;
  onOpenQRModal: (item: UnifiedSchoolInventoryItem) => void;
  onPrintQRLabels: (items: UnifiedSchoolInventoryItem[]) => void;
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

const CONDITION_BADGE_MAP: Record<AssetCondition, string> = {
  Baik: 'bg-emerald-100 text-emerald-800',
  'Rusak Ringan': 'bg-amber-100 text-amber-800',
  'Rusak Berat': 'bg-red-100 text-red-800',
  'Dalam Perbaikan': 'bg-sky-100 text-sky-800',
  'Tidak Dapat Digunakan': 'bg-slate-200 text-slate-800',
};

export function SchoolInventoryView({
  appData,
  labs,
  activeOfficer,
  onSaveItem,
  onDeleteItem,
  onRestoreItem,
  onAdjustItemQty,
  onItemTransaction,
  onAddCategory,
  onAddLocation,
  onOpenQRModal,
  onPrintQRLabels,
  onNavigate,
  onOpenPreview,
  onDirectPrint,
  onNotify,
  onConfirmAction,
}: SchoolInventoryViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<UnifiedSchoolInventoryItem | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState(appData.categories[0] || 'Komputer PC');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [qty, setQty] = useState(1);
  const [unit, setUnit] = useState('Unit');
  const [purchaseDate, setPurchaseDate] = useState(getTodayISO());
  const [fundingSource, setFundingSource] = useState('Dana BOS');
  const [purchasePrice, setPurchasePrice] = useState<string>('');
  const [location, setLocation] = useState(appData.locations[0] || 'Lab Komputer 1');
  const [condition, setCondition] = useState<AssetCondition>('Baik');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [notes, setNotes] = useState('');

  // Quick add category / location
  const [newCatInput, setNewCatInput] = useState('');
  const [newLocInput, setNewLocInput] = useState('');

  // Filters & view state
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [filterLoc, setFilterLoc] = useState('all');
  const [filterCond, setFilterCond] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const activeUnifiedItems = useMemo(
    () => buildUnifiedSchoolInventory(appData, labs, { includeArchived: false }),
    [appData, labs]
  );

  const allUnifiedItems = useMemo(
    () => buildUnifiedSchoolInventory(appData, labs, { includeArchived: true }),
    [appData, labs]
  );

  const archivedCount = Math.max(0, allUnifiedItems.length - activeUnifiedItems.length);

  const locationOptions = useMemo(() => {
    const set = new Set<string>(appData.locations);
    labs.forEach((l) => set.add(l.shortName));
    return Array.from(set);
  }, [appData.locations, labs]);

  // Method A: Direct Qty Edit Modal
  const [qtyEditItem, setQtyEditItem] = useState<UnifiedSchoolInventoryItem | null>(null);
  const [qtyEditTarget, setQtyEditTarget] = useState<number>(0);
  const [qtyEditDate, setQtyEditDate] = useState<string>(getTodayISO());
  const [qtyEditReason, setQtyEditReason] = useState('');
  const [qtyEditOfficer, setQtyEditOfficer] = useState(activeOfficer);

  // Method B: Inventory Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<InventoryTransactionType>('Barang Masuk');
  const [txItemId, setTxItemId] = useState<string>(activeUnifiedItems[0]?.id || '');
  const [txAmount, setTxAmount] = useState<number>(1);
  const [txTargetLocation, setTxTargetLocation] = useState<string>(
    locationOptions[0] || 'Lab Komputer 1'
  );
  const [txDate, setTxDate] = useState<string>(getTodayISO());
  const [txReason, setTxReason] = useState('');
  const [txOfficer, setTxOfficer] = useState(activeOfficer);

  const previewCode = useMemo(
    () => (editingItem ? editingItem.code : generateInventoryCode(appData.schoolInventory)),
    [appData.schoolInventory, editingItem]
  );

  const openDirectQtyModal = (item: UnifiedSchoolInventoryItem) => {
    setQtyEditItem(item);
    setQtyEditTarget(item.qty);
    setQtyEditDate(getTodayISO());
    setQtyEditReason('');
    setQtyEditOfficer(activeOfficer);
  };

  const openTransactionModal = (
    type: InventoryTransactionType,
    presetItem?: UnifiedSchoolInventoryItem
  ) => {
    if (activeUnifiedItems.length === 0) {
      onNotify('Tambahkan minimal 1 barang inventaris terlebih dahulu.', 'info');
      return;
    }
    const chosen = presetItem || activeUnifiedItems[0];
    setTxType(type);
    setTxItemId(chosen.id);
    setTxAmount(1);
    const altLoc = locationOptions.find((l) => l !== chosen.location) || locationOptions[0];
    setTxTargetLocation(altLoc);
    setTxDate(getTodayISO());
    setTxReason('');
    setTxOfficer(activeOfficer);
    setTxModalOpen(true);
  };

  const handleSubmitDirectQty = (e: FormEvent) => {
    e.preventDefault();
    if (!qtyEditItem) return;
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, qtyEditItem.id);
    if (qtyEditTarget < 0) {
      onNotify('Jumlah barang tidak boleh bernilai negatif.', 'error');
      return;
    }
    if (qtyEditTarget < borrowed) {
      onNotify(
        `Tidak valid! Saat ini ${borrowed} unit sedang dipinjam sehingga jumlah tidak boleh kurang dari ${borrowed}.`,
        'error'
      );
      return;
    }
    if (!qtyEditReason.trim()) {
      onNotify('Alasan perubahan jumlah wajib diisi.', 'error');
      return;
    }
    if (qtyEditTarget === qtyEditItem.qty) {
      onNotify('Jumlah tidak berubah.', 'info');
      return;
    }
    onAdjustItemQty({
      itemId: qtyEditItem.id,
      newQty: qtyEditTarget,
      changeDate: qtyEditDate || getTodayISO(),
      reason: qtyEditReason.trim(),
      officer: qtyEditOfficer.trim() || activeOfficer,
    });
    setQtyEditItem(null);
  };

  const handleSubmitTransaction = (e: FormEvent) => {
    e.preventDefault();
    const item = activeUnifiedItems.find((i) => i.id === txItemId);
    if (!item) {
      onNotify('Pilih barang terlebih dahulu.', 'error');
      return;
    }
    if (!txAmount || txAmount < 1) {
      onNotify('Jumlah perubahan minimal 1 unit.', 'error');
      return;
    }
    if (!txReason.trim()) {
      onNotify('Alasan transaksi perubahan wajib diisi.', 'error');
      return;
    }
    const avail = getAvailableQtyForItem(item, appData.itemLoans);
    const isReduction =
      txType === 'Barang Keluar' ||
      txType === 'Pengurangan Barang' ||
      txType === 'Mutasi Antar-Lokasi';
    if (isReduction && txAmount > avail) {
      onNotify(
        `Jumlah ${txType.toLowerCase()} (${txAmount}) melebihi stok tersedia (${avail} unit).`,
        'error'
      );
      return;
    }
    if (txType === 'Mutasi Antar-Lokasi' && (!txTargetLocation || txTargetLocation === item.location)) {
      onNotify('Lokasi tujuan mutasi harus berbeda dengan lokasi asal.', 'error');
      return;
    }
    onItemTransaction({
      itemId: item.id,
      transactionType: txType,
      amount: txAmount,
      targetLocation: txType === 'Mutasi Antar-Lokasi' ? txTargetLocation : undefined,
      changeDate: txDate || getTodayISO(),
      reason: txReason.trim(),
      officer: txOfficer.trim() || activeOfficer,
    });
    setTxModalOpen(false);
  };

  const resetForm = () => {
    setEditingItem(null);
    setName('');
    setCategory(appData.categories[0] || 'Komputer PC');
    setBrand('');
    setModel('');
    setSerialNumber('');
    setQty(1);
    setUnit('Unit');
    setPurchaseDate(getTodayISO());
    setFundingSource('Dana BOS');
    setPurchasePrice('');
    setLocation(locationOptions[0] || 'Lab Komputer 1');
    setCondition('Baik');
    setPhotoDataUrl('');
    setNotes('');
  };

  const startCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const startEdit = (item: UnifiedSchoolInventoryItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setBrand(item.brand);
    setModel(item.model);
    setSerialNumber(item.serialNumber || '');
    setQty(Math.max(1, item.qty));
    setUnit(item.unit);
    setPurchaseDate(item.purchaseDate);
    setFundingSource(item.fundingSource);
    setPurchasePrice(item.purchasePrice ? String(item.purchasePrice) : '');
    setLocation(item.location);
    setCondition(item.condition);
    setPhotoDataUrl(item.photoDataUrl || '');
    setNotes(item.notes);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Ukuran file foto maksimal 5MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawUrl = String(ev.target?.result || '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL('image/jpeg', 0.78);
          setPhotoDataUrl(compressed);
        } else {
          setPhotoDataUrl(rawUrl.slice(0, 180000));
        }
      };
      img.onerror = () => {
        onNotify('Format gambar tidak valid.', 'error');
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('Nama barang wajib diisi.', 'error');
      return;
    }
    if (!qty || qty < 1) {
      onNotify('Jumlah barang minimal 1.', 'error');
      return;
    }
    onSaveItem(
      {
        name: name.trim(),
        category,
        brand: brand.trim() || '-',
        model: model.trim() || '-',
        serialNumber: serialNumber.trim() || undefined,
        qty: Number(qty),
        unit: unit.trim() || 'Unit',
        purchaseDate,
        fundingSource: fundingSource.trim() || '-',
        purchasePrice: purchasePrice ? Number(purchasePrice) : undefined,
        location,
        condition,
        photoDataUrl: photoDataUrl || undefined,
        notes: notes.trim(),
      },
      editingItem?.id
    );
    resetForm();
    setShowForm(false);
  };

  const handleQuickAddCategory = () => {
    const val = newCatInput.trim();
    if (!val) return;
    onAddCategory(val);
    setCategory(val);
    setNewCatInput('');
  };

  const handleQuickAddLocation = () => {
    const val = newLocInput.trim();
    if (!val) return;
    onAddLocation(val);
    setLocation(val);
    setNewLocInput('');
  };

  const conditionStats = useMemo(() => {
    const counts: Record<AssetCondition, number> = {
      Baik: 0,
      'Rusak Ringan': 0,
      'Rusak Berat': 0,
      'Dalam Perbaikan': 0,
      'Tidak Dapat Digunakan': 0,
    };
    let totalUnits = 0;
    let labUnitsCount = 0;
    let generalUnitsCount = 0;
    let labRecordsCount = 0;
    let generalRecordsCount = 0;
    const perLabCounts: Record<string, number> = {};
    labs.forEach((l) => {
      perLabCounts[l.shortName] = 0;
    });

    activeUnifiedItems.forEach((item) => {
      const q = Number(item.qty) || 0;
      totalUnits += q;
      counts[item.condition] = (counts[item.condition] || 0) + q;
      if (item.isLabSynced) {
        labUnitsCount += q;
        labRecordsCount += 1;
        perLabCounts[item.location] = (perLabCounts[item.location] || 0) + q;
      } else {
        generalUnitsCount += q;
        generalRecordsCount += 1;
      }
    });
    return {
      counts,
      totalUnits,
      totalRecords: activeUnifiedItems.length,
      labUnitsCount,
      generalUnitsCount,
      labRecordsCount,
      generalRecordsCount,
      perLabCounts,
    };
  }, [activeUnifiedItems, labs]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList = showArchived ? allUnifiedItems : activeUnifiedItems;
    return baseList.filter((item) => {
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      if (filterLoc === 'source:school' && item.isLabSynced) return false;
      else if (filterLoc === 'source:lab' && !item.isLabSynced) return false;
      else if (
        filterLoc !== 'all' &&
        filterLoc !== 'source:school' &&
        filterLoc !== 'source:lab' &&
        item.location !== filterLoc
      ) {
        return false;
      }
      if (filterCond !== 'all' && item.condition !== filterCond) return false;
      if (q) {
        const match =
          item.name.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          item.model.toLowerCase().includes(q) ||
          (item.serialNumber || '').toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          item.sourceType.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    activeUnifiedItems,
    allUnifiedItems,
    filterCat,
    filterCond,
    filterLoc,
    search,
    showArchived,
  ]);

  const groupedByCat = useMemo(() => {
    const map: Record<string, UnifiedSchoolInventoryItem[]> = {};
    filteredItems.forEach((item) => {
      if (!map[item.category]) map[item.category] = [];
      map[item.category].push(item);
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredItems]);

  const itemsToExportOrPrint = useMemo(() => {
    if (selectedIds.length > 0) {
      return filteredItems.filter((i) => selectedIds.includes(i.id));
    }
    return filteredItems;
  }, [filteredItems, selectedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((i) => i.id));
    }
  };

  const buildPrintDocument = (): UniversalPrintDocument => {
    const columns = [
      'No',
      'Kode Inventaris',
      'Nama Barang',
      'Sumber Barang',
      'Kategori',
      'Merek/Tipe',
      'Jumlah',
      'Baik',
      'Rusak Ringan',
      'Rusak Berat',
      'Lokasi',
      'Kondisi',
      'Keterangan',
    ];
    const rows = itemsToExportOrPrint.map((item, idx) => {
      const br = getConditionBreakdown(item);
      return [
        idx + 1,
        item.code,
        item.name,
        item.sourceType,
        item.category,
        `${item.brand} ${item.model !== '-' ? item.model : ''}`.trim(),
        `${item.qty} ${item.unit}`,
        br.baik,
        br.rusakRingan,
        br.rusakBerat,
        item.location,
        item.isArchived ? `${item.condition} (Arsip)` : item.condition,
        item.notes || '-',
      ];
    });
    const filterLocLabel =
      filterLoc === 'source:school'
        ? 'Sumber: Inventaris Umum Sekolah'
        : filterLoc === 'source:lab'
          ? 'Sumber: Laboratorium Komputer'
          : filterLoc !== 'all'
            ? `Lokasi: ${filterLoc}`
            : '';
    const filterInfo = [
      filterCat !== 'all' ? `Kategori: ${filterCat}` : '',
      filterLocLabel,
      filterCond !== 'all' ? `Kondisi: ${filterCond}` : '',
      selectedIds.length > 0 ? `${selectedIds.length} item dipilih` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      title: 'LAPORAN INVENTARIS SEKOLAH & LABORATORIUM KOMPUTER',
      subtitle: 'Daftar Terpadu Aset Sekolah dan Perangkat Laboratorium Komputer',
      orientation: 'landscape',
      periodLabel: filterInfo || 'Semua Data Inventaris Terpadu',
      columns,
      rows,
      summaryPairs: [
        { label: 'Data Tercatat', value: itemsToExportOrPrint.length },
        {
          label: 'Total Unit',
          value: itemsToExportOrPrint.reduce((s, i) => s + i.qty, 0),
        },
        { label: 'Kondisi Baik', value: conditionStats.counts.Baik },
        {
          label: 'Rusak Ringan / Berat',
          value:
            conditionStats.counts['Rusak Ringan'] +
            conditionStats.counts['Rusak Berat'],
        },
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
      `Inventaris_Sekolah_${getTodayISO()}.xlsx`
    );
    onNotify('File Excel Inventaris Sekolah berhasil diunduh.', 'success');
  };

  return (
    <section className="space-y-6">
      {/* Top Action Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base sm:text-lg">
              Inventaris Aset {appData.schoolSettings.schoolName}
            </h3>
            <p className="text-xs text-slate-500 tabular-nums">
              {conditionStats.totalRecords} data barang aktif ({conditionStats.totalUnits} total
              unit) · Umum Sekolah: <strong>{conditionStats.generalUnitsCount}</strong> · Labkom:{' '}
              <strong>{conditionStats.labUnitsCount}</strong>
              {selectedIds.length > 0 ? ` · ${selectedIds.length} item dipilih untuk cetak` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportActionBar
              onPreview={() => onOpenPreview(buildPrintDocument(), handleExportExcel)}
              onPrint={() => onDirectPrint(buildPrintDocument())}
              onDownloadPdf={() => onDirectPrint(buildPrintDocument())}
              onExportExcel={handleExportExcel}
            />
            {itemsToExportOrPrint.length > 0 && (
              <button
                type="button"
                onClick={() => onPrintQRLabels(itemsToExportOrPrint)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5 text-blue-700" />
                <span>Cetak Label QR</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (showForm ? setShowForm(false) : startCreate())}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{showForm ? 'Tutup Form' : 'Tambah Barang'}</span>
            </button>
          </div>
        </div>

        {/* Method B: Transaksi Pengelolaan Jumlah Barang */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 mr-1">Transaksi Jumlah:</span>
            <button
              type="button"
              onClick={() => openTransactionModal('Barang Masuk')}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowDownCircle className="w-3.5 h-3.5" />
              <span>Barang Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => openTransactionModal('Barang Keluar')}
              className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span>Barang Keluar</span>
            </button>
            <button
              type="button"
              onClick={() => openTransactionModal('Penambahan Barang')}
              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Penambahan Barang</span>
            </button>
            <button
              type="button"
              onClick={() => openTransactionModal('Pengurangan Barang')}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <MinusCircle className="w-3.5 h-3.5" />
              <span>Pengurangan Barang</span>
            </button>
            <button
              type="button"
              onClick={() => openTransactionModal('Mutasi Antar-Lokasi')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Mutasi Antar-Lokasi</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory-history')}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5 text-blue-700" />
            <span>Riwayat Perubahan Inventaris</span>
          </button>
        </div>
      </div>

      {/* Condition Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {ASSET_CONDITIONS.map((cond) => (
          <div key={cond} className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">{cond}</span>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
              {conditionStats.counts[cond]}{' '}
              <span className="text-xs font-normal text-slate-500">unit</span>
            </p>
          </div>
        ))}
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-blue-200 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  {editingItem
                    ? editingItem.isLabSynced
                      ? 'Edit Perangkat Terintegrasi Laboratorium Komputer'
                      : 'Edit Data Barang Inventaris'
                    : 'Tambah Barang Inventaris Baru'}
                </h4>
                <p className="text-xs text-slate-500">
                  Kode Inventaris:{' '}
                  <strong className="font-mono text-blue-800">{previewCode}</strong>
                  {editingItem?.isLabSynced && (
                    <span className="ml-2 text-indigo-700 font-semibold">
                      · Sinkron otomatis dengan menu Inventaris Lab Komputer
                    </span>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="text-xs text-slate-500 hover:text-slate-900 font-semibold"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Barang *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Proyektor Epson EB-X500"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kategori Barang *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              >
                {appData.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5 mt-1.5">
                <input
                  type="text"
                  value={newCatInput}
                  onChange={(e) => setNewCatInput(e.target.value)}
                  placeholder="+ Kategori baru"
                  className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleQuickAddCategory}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-semibold"
                >
                  Tambah
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lokasi Penempatan *
              </label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              >
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5 mt-1.5">
                <input
                  type="text"
                  value={newLocInput}
                  onChange={(e) => setNewLocInput(e.target.value)}
                  placeholder="+ Lokasi baru"
                  className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleQuickAddLocation}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-semibold"
                >
                  Tambah
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Merek</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Contoh: Epson / Asus / Logitech"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipe / Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Contoh: EB-X500"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor Seri (Opsional)
              </label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="SN-..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono bg-slate-50 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jumlah *</label>
                <input
                  type="number"
                  min={1}
                  required
                  disabled={Boolean(editingItem?.isLabSynced)}
                  value={qty}
                  onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
                  title={
                    editingItem?.isLabSynced
                      ? 'Gunakan tombol Jumlah atau Menu Lab Komputer untuk mengubah jumlah unit lab'
                      : undefined
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-slate-50 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Satuan *</label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Unit / Buah"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Pembelian
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sumber Dana
              </label>
              <input
                type="text"
                value={fundingSource}
                onChange={(e) => setFundingSource(e.target.value)}
                placeholder="Dana BOS / BOPD / Komite"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Harga Pembelian Rp (Opsional)
              </label>
              <input
                type="number"
                min={0}
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kondisi Barang *
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as AssetCondition)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-slate-50 focus:bg-white"
              >
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Foto Barang (Opsional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 border border-slate-300 rounded-xl p-1"
              />
              {photoDataUrl && (
                <div className="mt-2 flex items-center gap-2">
                  <img
                    src={photoDataUrl}
                    alt="Preview"
                    className="w-16 h-12 object-cover rounded-lg border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl('')}
                    className="text-[11px] text-red-600 underline"
                  >
                    Hapus foto
                  </button>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keterangan Tambahan
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan kelengkapan, garansi, atau kondisi..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold shadow-sm"
            >
              {editingItem ? 'Simpan Perubahan' : 'Simpan Barang Inventaris'}
            </button>
          </div>
        </form>
      )}

      {/* Lab Komputer Integration Strip & Quick Source Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterLoc('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition tabular-nums ${
                filterLoc === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Barang ({conditionStats.totalRecords})
            </button>
            <button
              type="button"
              onClick={() => setFilterLoc('source:lab')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition tabular-nums inline-flex items-center gap-1.5 ${
                filterLoc === 'source:lab'
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Dari Lab Komputer ({conditionStats.labRecordsCount} unit)</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterLoc('source:school')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition tabular-nums inline-flex items-center gap-1.5 ${
                filterLoc === 'source:school'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Inventaris Umum ({conditionStats.generalRecordsCount} data)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold inline-flex items-center gap-1.5 self-start lg:self-auto whitespace-nowrap"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Kelola di Inventaris Lab Komputer</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
          <span className="font-semibold text-slate-500 mr-1">
            Perangkat Labkom tercantum otomatis:
          </span>
          {labs.map((l) => {
            const countInLab = conditionStats.perLabCounts[l.shortName] || 0;
            const active = filterLoc === l.shortName;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setFilterLoc(active ? 'all' : l.shortName)}
                className={`px-2.5 py-1 rounded-lg border font-semibold transition tabular-nums ${
                  active
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {l.shortName}: {countInLab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang, kode inventaris, merek..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          </div>

          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          >
            <option value="all">Semua Kategori</option>
            {appData.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterLoc}
            onChange={(e) => setFilterLoc(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          >
            <option value="all">Semua Sumber &amp; Lokasi</option>
            <optgroup label="Filter Sumber Barang">
              <option value="source:school">Inventaris Umum Sekolah</option>
              <option value="source:lab">Laboratorium Komputer (Semua Lab 1–5)</option>
            </optgroup>
            <optgroup label="Filter Lokasi Ruangan">
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </optgroup>
          </select>

          <select
            value={filterCond}
            onChange={(e) => setFilterCond(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
          >
            <option value="all">Semua Kondisi</option>
            {ASSET_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="text-slate-500 tabular-nums">
            Menampilkan <strong>{filteredItems.length}</strong> data (
            {filteredItems.reduce((s, i) => s + i.qty, 0)} unit aktif)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {archivedCount > 0 && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Tampilkan Arsip ({archivedCount})</span>
              </label>
            )}
            <button
              type="button"
              onClick={() => setGroupByCategory((p) => !p)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                groupByCategory
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-slate-50 text-slate-700 border-slate-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{groupByCategory ? 'Tampilan Tabel Standar' : 'Kelompokkan per Kategori'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Grouped or Standard Table */}
      {groupByCategory ? (
        <div className="space-y-4">
          {groupedByCat.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
              Belum ada data barang inventaris sekolah yang sesuai filter.
            </div>
          ) : (
            groupedByCat.map(([catName, items]) => (
              <div
                key={catName}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
              >
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 text-sm">{catName}</h4>
                  <span className="text-xs font-semibold text-blue-800 tabular-nums">
                    {items.length} data · {items.reduce((s, i) => s + i.qty, 0)} unit
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                        <th className="py-2.5 px-4">Kode</th>
                        <th className="py-2.5 px-4">Nama Barang</th>
                        <th className="py-2.5 px-4">Sumber Barang</th>
                        <th className="py-2.5 px-4">Merek/Tipe</th>
                        <th className="py-2.5 px-4">Stok Tersedia</th>
                        <th className="py-2.5 px-4">Lokasi</th>
                        <th className="py-2.5 px-4">Kondisi</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item) => {
                        const avail = getAvailableQtyForItem(item, appData.itemLoans);
                        return (
                          <tr
                            key={item.id}
                            className={`hover:bg-slate-50 ${item.isArchived ? 'opacity-60 bg-slate-50/70' : ''}`}
                          >
                            <td className="py-2.5 px-4 font-mono font-bold text-blue-900 whitespace-nowrap">
                              {item.code}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">
                              {item.name}
                            </td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                                  item.isLabSynced
                                    ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/70'
                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                                }`}
                              >
                                {item.isLabSynced ? (
                                  <Monitor className="w-3 h-3" />
                                ) : (
                                  <Building2 className="w-3 h-3" />
                                )}
                                <span>{item.sourceType}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">
                              {item.brand} {item.model !== '-' ? item.model : ''}
                            </td>
                            <td className="py-2.5 px-4 tabular-nums">
                              <strong>{avail}</strong> / {item.qty} {item.unit}
                            </td>
                            <td className="py-2.5 px-4">{item.location}</td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                                  CONDITION_BADGE_MAP[item.condition]
                                }`}
                              >
                                {item.condition}
                              </span>
                              {item.isArchived && (
                                <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                  Arsip
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right space-x-1 whitespace-nowrap">
                              {!item.isArchived && (
                                <button
                                  type="button"
                                  onClick={() => openDirectQtyModal(item)}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold"
                                >
                                  Edit Jumlah
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenQRModal(item)}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                              >
                                Detail/QR
                              </button>
                              {!item.isArchived ? (
                                <button
                                  type="button"
                                  onClick={() => startEdit(item)}
                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold"
                                >
                                  Edit
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onRestoreItem(item.id)}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1"
                                >
                                  <ArchiveRestore className="w-3 h-3" />
                                  <span>Pulihkan</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  <th className="py-3.5 px-3 w-8">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      title="Pilih semua untuk cetak"
                      className="text-slate-600 hover:text-blue-700"
                    >
                      {selectedIds.length > 0 && selectedIds.length === filteredItems.length ? (
                        <CheckSquare className="w-4 h-4 text-blue-700" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3.5 px-3">Kode</th>
                  <th className="py-3.5 px-3">Nama Barang</th>
                  <th className="py-3.5 px-3">Sumber Barang</th>
                  <th className="py-3.5 px-3">Kategori</th>
                  <th className="py-3.5 px-3">Merek / Tipe</th>
                  <th className="py-3.5 px-3">Stok &amp; Kondisi (B / RR / RB)</th>
                  <th className="py-3.5 px-3">Lokasi</th>
                  <th className="py-3.5 px-3">Kondisi</th>
                  <th className="py-3.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400">
                      Belum ada barang inventaris sekolah yang sesuai filter. Klik{' '}
                      <strong>Tambah Barang</strong> atau tambahkan perangkat dari{' '}
                      <strong>Inventaris Lab Komputer</strong>.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const avail = getAvailableQtyForItem(item, appData.itemLoans);
                    const isChecked = selectedIds.includes(item.id);
                    const br = getConditionBreakdown(item);
                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-50 ${item.isArchived ? 'opacity-65 bg-slate-50/70' : ''}`}
                      >
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => toggleSelect(item.id)}
                            className="text-slate-500 hover:text-blue-700"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-blue-700" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-blue-900 whitespace-nowrap">
                          {item.code}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          <div>{item.name}</div>
                          {item.serialNumber && (
                            <div className="text-[10px] font-mono text-slate-400">
                              SN: {item.serialNumber}
                            </div>
                          )}
                          {item.notes && (
                            <div className="text-[10px] text-slate-500 font-normal truncate max-w-[220px]">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                              item.isLabSynced
                                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/70'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {item.isLabSynced ? (
                              <Monitor className="w-3 h-3" />
                            ) : (
                              <Building2 className="w-3 h-3" />
                            )}
                            <span>{item.sourceType}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600">{item.category}</td>
                        <td className="py-3 px-3 text-slate-600">
                          {item.brand} {item.model !== '-' ? item.model : ''}
                        </td>
                        <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                          <div>
                            <strong className={avail === 0 ? 'text-red-600' : 'text-emerald-700'}>
                              {avail}
                            </strong>{' '}
                            / {item.qty} {item.unit}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            B:{br.baik} · RR:{br.rusakRingan} · RB:{br.rusakBerat}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{item.location}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                              CONDITION_BADGE_MAP[item.condition]
                            }`}
                          >
                            {item.condition}
                          </span>
                          {item.isArchived && (
                            <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                              Diarsipkan ({item.unitStatus || 'Nonaktif'})
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                          {!item.isArchived && (
                            <>
                              <button
                                type="button"
                                onClick={() => openDirectQtyModal(item)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold inline-flex items-center gap-1"
                                title="Edit Jumlah Langsung"
                              >
                                <SlidersHorizontal className="w-3 h-3" />
                                <span>Jumlah</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openTransactionModal('Mutasi Antar-Lokasi', item)}
                                className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800"
                                title="Mutasi Antar-Lokasi"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5 inline" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenQRModal(item)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title="Detail & QR Code"
                          >
                            <Eye className="w-3.5 h-3.5 inline" />
                          </button>
                          {!item.isArchived ? (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700"
                                title="Edit"
                              >
                                <Edit3 className="w-3.5 h-3.5 inline" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const borrowed = getBorrowedQtyForItem(appData.itemLoans, item.id);
                                  if (borrowed > 0) {
                                    onNotify(
                                      `Barang tidak dapat diarsipkan karena ${borrowed} unit sedang dipinjam.`,
                                      'error'
                                    );
                                    return;
                                  }
                                  onConfirmAction({
                                    title: 'Arsipkan / Keluarkan Barang Inventaris?',
                                    subtitle: `${item.code} · ${item.name} (${item.sourceType})`,
                                    message: item.isLabSynced
                                      ? 'Perangkat lab ini akan ditandai nonaktif ("Dihapus dari inventaris") dan diarsipkan tanpa menghapus riwayat pemeriksaan maupun riwayat stok.'
                                      : 'Barang ini akan diarsipkan dari daftar inventaris aktif tanpa menghapus riwayat pemeriksaan maupun perubahan stoknya.',
                                    confirmText: 'Ya, Arsipkan',
                                    isDanger: true,
                                    onConfirm: () => onDeleteItem(item.id),
                                  });
                                }}
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"
                                title="Arsipkan / Hapus dari Inventaris Aktif"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRestoreItem(item.id)}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1"
                              title="Aktifkan Kembali"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" />
                              <span>Pulihkan</span>
                            </button>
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
      )}

      {/* Recent Change History */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h4 className="font-bold text-slate-900 text-sm">
            Riwayat Perubahan Data Inventaris Sekolah
          </h4>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="py-2.5 px-4">Tanggal</th>
                <th className="py-2.5 px-4">Kode &amp; Barang</th>
                <th className="py-2.5 px-4">Aksi</th>
                <th className="py-2.5 px-4">Lokasi</th>
                <th className="py-2.5 px-4">Petugas</th>
                <th className="py-2.5 px-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {appData.inventoryHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    Belum ada riwayat perubahan data barang.
                  </td>
                </tr>
              ) : (
                appData.inventoryHistory
                  .slice()
                  .reverse()
                  .slice(0, 25)
                  .map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 px-4 text-slate-600">
                        {formatIndoDateFull(h.changedAt.slice(0, 10))}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span className="font-mono text-blue-900">{h.itemCode}</span> · {h.itemName}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{h.action}</td>
                      <td className="py-2.5 px-4">{h.location}</td>
                      <td className="py-2.5 px-4">{h.officer}</td>
                      <td className="py-2.5 px-4 text-slate-600">{h.notes}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Method A: Edit Jumlah Langsung */}
      {qtyEditItem && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSubmitDirectQty}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-slate-900 text-base">Edit Jumlah Barang</h4>
                <p className="text-xs text-slate-500">
                  <span className="font-mono">{qtyEditItem.code}</span> · {qtyEditItem.name} (
                  {qtyEditItem.location})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQtyEditItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs tabular-nums">
              <div>
                <span className="text-slate-500">Saat Ini</span>
                <p className="font-bold text-slate-900 text-base">{qtyEditItem.qty}</p>
              </div>
              <div>
                <span className="text-slate-500">Sedang Dipinjam</span>
                <p className="font-bold text-amber-700 text-base">
                  {getBorrowedQtyForItem(appData.itemLoans, qtyEditItem.id)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Jumlah Baru</span>
                <p className="font-bold text-blue-800 text-base">{qtyEditTarget}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Akhir ({qtyEditItem.unit}) *
                </label>
                <input
                  type="number"
                  min={getBorrowedQtyForItem(appData.itemLoans, qtyEditItem.id)}
                  required
                  value={qtyEditTarget}
                  onChange={(e) => setQtyEditTarget(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Perubahan *
                </label>
                <input
                  type="date"
                  required
                  value={qtyEditDate}
                  onChange={(e) => setQtyEditDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Petugas *</label>
              <input
                type="text"
                required
                value={qtyEditOfficer}
                onChange={(e) => setQtyEditOfficer(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Perubahan Jumlah (Wajib) *
              </label>
              <textarea
                rows={2}
                required
                value={qtyEditReason}
                onChange={(e) => setQtyEditReason(e.target.value)}
                placeholder="Contoh: Stock opname / pembelian unit tambahan / penghapusan barang rusak..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQtyEditItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Method B: Transaksi Barang Masuk / Keluar / Penambahan / Pengurangan / Mutasi */}
      {txModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSubmitTransaction}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  Transaksi Perubahan Inventaris: {txType}
                </h4>
                <p className="text-xs text-slate-500">
                  Mencatat mutasi &amp; perubahan stok ke Riwayat Perubahan Inventaris
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jenis Transaksi *</label>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as InventoryTransactionType)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold"
                >
                  <option value="Barang Masuk">Barang Masuk</option>
                  <option value="Barang Keluar">Barang Keluar</option>
                  <option value="Penambahan Barang">Penambahan Barang</option>
                  <option value="Pengurangan Barang">Pengurangan Barang</option>
                  <option value="Mutasi Antar-Lokasi">Mutasi Barang Antar-Lokasi</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal *</label>
                <input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Pilih Barang *</label>
              <select
                value={txItemId}
                onChange={(e) => {
                  setTxItemId(e.target.value);
                  const found = activeUnifiedItems.find((i) => i.id === e.target.value);
                  if (found) {
                    const alt = locationOptions.find((l) => l !== found.location) || found.location;
                    setTxTargetLocation(alt);
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold"
              >
                {activeUnifiedItems.map((it) => {
                  const avail = getAvailableQtyForItem(it, appData.itemLoans);
                  return (
                    <option key={it.id} value={it.id}>
                      {it.code} — {it.name} ({it.location}) · {it.sourceType} · Tersedia: {avail}/
                      {it.qty} {it.unit}
                    </option>
                  );
                })}
              </select>
            </div>

            {(() => {
              const selected = activeUnifiedItems.find((i) => i.id === txItemId);
              if (!selected) return null;
              const avail = getAvailableQtyForItem(selected, appData.itemLoans);
              const isIncrease = txType === 'Barang Masuk' || txType === 'Penambahan Barang';
              const estFinal = isIncrease
                ? selected.qty + (Number(txAmount) || 0)
                : Math.max(0, selected.qty - (Number(txAmount) || 0));

              return (
                <>
                  <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500">Total Awal</span>
                      <p className="font-bold text-slate-900">{selected.qty}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Tersedia</span>
                      <p className="font-bold text-emerald-700">{avail}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Perubahan</span>
                      <p className={`font-bold ${isIncrease ? 'text-blue-700' : 'text-red-700'}`}>
                        {isIncrease ? `+${txAmount}` : `-${txAmount}`}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Estimasi Akhir</span>
                      <p className="font-bold text-slate-900">{estFinal}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Jumlah Unit ({selected.unit}) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={isIncrease ? 1000 : Math.max(1, avail)}
                        required
                        value={txAmount}
                        onChange={(e) => setTxAmount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Petugas *</label>
                      <input
                        type="text"
                        required
                        value={txOfficer}
                        onChange={(e) => setTxOfficer(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  {txType === 'Mutasi Antar-Lokasi' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Lokasi Asal
                        </label>
                        <input
                          type="text"
                          disabled
                          value={selected.location}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-700"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Lokasi Tujuan Mutasi *
                        </label>
                        <select
                          value={txTargetLocation}
                          onChange={(e) => setTxTargetLocation(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold"
                        >
                          {locationOptions
                            .filter((loc) => loc !== selected.location)
                            .map((loc) => (
                              <option key={loc} value={loc}>
                                {loc}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Transaksi Perubahan (Wajib) *
              </label>
              <textarea
                rows={2}
                required
                value={txReason}
                onChange={(e) => setTxReason(e.target.value)}
                placeholder="Contoh: Pengadaan baru / distribusi ke Ruang Kelas / barang rusak dikeluarkan..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Simpan Transaksi
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
