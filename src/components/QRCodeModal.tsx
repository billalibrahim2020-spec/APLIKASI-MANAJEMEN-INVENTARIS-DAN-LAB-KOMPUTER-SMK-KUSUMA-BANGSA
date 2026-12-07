import { Printer, QrCode, Search, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { AppData, SchoolInventoryItem, UnifiedSchoolInventoryItem } from '../types';
import { formatIndoDateFull } from '../utils/dateUtils';
import { getAvailableQtyForItem } from '../utils/labDataUtils';

interface QRCodeModalProps {
  item: UnifiedSchoolInventoryItem | SchoolInventoryItem | null;
  appData: AppData;
  onClose: () => void;
  onPrintLabel: (items: SchoolInventoryItem[]) => void;
  onSelectScannedCode: (code: string) => void;
}

export function QRCodeModal({
  item,
  appData,
  onClose,
  onPrintLabel,
  onSelectScannedCode,
}: QRCodeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scanInput, setScanInput] = useState<string>('');

  useEffect(() => {
    if (!item) return;
    const url = `${window.location.origin}${window.location.pathname}?qr=${encodeURIComponent(item.code)}`;
    QRCode.toDataURL(url, { width: 240, margin: 1 }).then(setQrDataUrl);
  }, [item]);

  if (!item) return null;

  const isLabSynced =
    'isLabSynced' in item ? Boolean(item.isLabSynced) : item.id.startsWith('unit_');
  const sourceLabel =
    'sourceType' in item
      ? item.sourceType
      : isLabSynced
        ? 'Laboratorium Komputer'
        : 'Inventaris Umum Sekolah';

  const available = getAvailableQtyForItem(item, appData.itemLoans);
  const itemHistory = appData.inventoryHistory
    .filter((h) => h.itemId === item.id || h.itemCode === item.code)
    .slice()
    .reverse();
  const itemLoans = appData.itemLoans
    .filter((l) => l.itemId === item.id || l.itemCode === item.code)
    .slice()
    .reverse();

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Detail &amp; QR Code Inventaris
              </h3>
              <p className="text-xs text-slate-500 font-mono">{item.code}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Quick QR Lookup */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (scanInput.trim()) onSelectScannedCode(scanInput.trim());
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Simulasi Scan QR: ketik kode inventaris (mis. LAB1-PC-001 / INV-KB-2026-0001)..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold whitespace-nowrap"
            >
              Pindai Kode
            </button>
          </form>

          {/* Main Item Card */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="sm:col-span-4 flex flex-col items-center justify-center bg-white p-3 rounded-xl border border-slate-200">
              {qrDataUrl && (
                <img src={qrDataUrl} alt={`QR ${item.code}`} className="w-36 h-36" />
              )}
              <span className="text-[11px] font-mono font-bold text-slate-700 mt-1">
                {item.code}
              </span>
            </div>

            <div className="sm:col-span-8 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">Nama Barang</p>
                  <p className="text-base font-extrabold text-slate-900">{item.name}</p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    isLabSynced
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {sourceLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500">Kategori:</span>{' '}
                  <strong className="text-slate-800">{item.category}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Lokasi:</span>{' '}
                  <strong className="text-slate-800">{item.location}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Kondisi:</span>{' '}
                  <strong className="text-blue-800">{item.condition}</strong>
                </div>
                <div className="tabular-nums">
                  <span className="text-slate-500">Stok Tersedia:</span>{' '}
                  <strong className="text-emerald-700">
                    {available} / {item.qty} {item.unit}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Merek/Model:</span>{' '}
                  <strong className="text-slate-800">
                    {item.brand || '-'} {item.model || ''}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">No. Seri:</span>{' '}
                  <strong className="font-mono text-slate-800">
                    {item.serialNumber || '-'}
                  </strong>
                </div>
              </div>
              {item.photoDataUrl && (
                <img
                  src={item.photoDataUrl}
                  alt={item.name}
                  className="w-24 h-16 object-cover rounded-lg border border-slate-200 mt-2"
                />
              )}
            </div>
          </div>

          {/* Riwayat Pemeriksaan / Perubahan Kondisi */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 mb-2">
              Riwayat Pemeriksaan &amp; Perubahan Kondisi ({itemHistory.length})
            </h4>
            {itemHistory.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada riwayat perubahan kondisi.</p>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Tanggal</th>
                      <th className="py-2 px-3">Aksi / Kondisi</th>
                      <th className="py-2 px-3">Petugas</th>
                      <th className="py-2 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {itemHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-3 tabular-nums">
                          {formatIndoDateFull(h.changedAt.slice(0, 10))}
                        </td>
                        <td className="py-2 px-3 font-semibold">
                          {h.previousCondition && h.newCondition
                            ? `${h.previousCondition} → ${h.newCondition}`
                            : h.action}
                        </td>
                        <td className="py-2 px-3">{h.officer}</td>
                        <td className="py-2 px-3 text-slate-600">{h.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Riwayat Peminjaman */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 mb-2">
              Riwayat Peminjaman Barang ({itemLoans.length})
            </h4>
            {itemLoans.length === 0 ? (
              <p className="text-xs text-slate-400">Barang ini belum pernah dipinjam.</p>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                    <tr>
                      <th className="py-2 px-3">No. Transaksi</th>
                      <th className="py-2 px-3">Peminjam</th>
                      <th className="py-2 px-3">Tgl Pinjam</th>
                      <th className="py-2 px-3">Jumlah</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {itemLoans.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 px-3 font-mono">{l.transactionNo}</td>
                        <td className="py-2 px-3 font-semibold">{l.borrowerName}</td>
                        <td className="py-2 px-3">{formatIndoDateFull(l.borrowDate)}</td>
                        <td className="py-2 px-3 tabular-nums">{l.qty}</td>
                        <td className="py-2 px-3 font-semibold">{l.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-between items-center gap-2">
          <button
            type="button"
            onClick={() => onPrintLabel([item])}
            className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Label QR Code</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
