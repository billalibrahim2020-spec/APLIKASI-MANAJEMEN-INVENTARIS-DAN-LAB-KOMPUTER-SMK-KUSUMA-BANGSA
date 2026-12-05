import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { SchoolSettings, UniversalPrintDocument } from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { SchoolCrest } from './SchoolCrest';

interface PrintPreviewModalProps {
  doc: UniversalPrintDocument | null;
  schoolSettings: SchoolSettings;
  onClose: () => void;
  onConfirmPrint: (doc: UniversalPrintDocument) => void;
  onExportExcel?: () => void;
}

export function PrintPreviewModal({
  doc,
  schoolSettings,
  onClose,
  onConfirmPrint,
  onExportExcel,
}: PrintPreviewModalProps) {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(
    doc?.orientation || 'portrait'
  );

  if (!doc) return null;

  const activeDoc: UniversalPrintDocument = { ...doc, orientation };
  const todayFormatted = formatIndoDateFull(getTodayISO());
  const estimatedPages = Math.max(1, Math.ceil(activeDoc.rows.length / (orientation === 'landscape' ? 16 : 22)));

  return (
    <div className="no-print fixed inset-0 z-50 flex flex-col bg-slate-950/75 backdrop-blur-xs">
      {/* Toolbar */}
      <div className="bg-slate-900 text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <h3 className="font-bold text-sm sm:text-base">Preview Cetak Dokumen A4</h3>
          <span className="text-xs text-slate-400 tabular-nums">
            {activeDoc.rows.length} baris · Estimasi {estimatedPages} halaman
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-800 rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                orientation === 'portrait' ? 'bg-blue-700 text-white' : 'text-slate-300'
              }`}
            >
              Portrait
            </button>
            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                orientation === 'landscape' ? 'bg-blue-700 text-white' : 'text-slate-300'
              }`}
            >
              Landscape
            </button>
          </div>

          {onExportExcel && (
            <button
              type="button"
              onClick={onExportExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onConfirmPrint(activeDoc)}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Simpan PDF</span>
          </button>

          <button
            type="button"
            onClick={() => onConfirmPrint(activeDoc)}
            className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="Tutup preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Simulated A4 Paper Sheet */}
      <div className="flex-1 overflow-auto p-4 sm:p-8 flex justify-center">
        <div
          className={`bg-white text-slate-900 shadow-2xl border border-slate-300 p-8 sm:p-10 transition-all ${
            orientation === 'landscape'
              ? 'w-full max-w-[1080px] min-h-[720px]'
              : 'w-full max-w-[794px] min-h-[1040px]'
          }`}
        >
          {/* Official School Header */}
          <div className="flex items-center gap-4 border-b-2 border-slate-900 pb-4 mb-5">
            <SchoolCrest className="w-14 h-14 shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-900">
                {schoolSettings.schoolName}
              </p>
              <h1 className="text-lg font-extrabold text-slate-950 uppercase leading-tight">
                {activeDoc.title}
              </h1>
              {activeDoc.subtitle && (
                <p className="text-xs text-slate-600 mt-0.5">{activeDoc.subtitle}</p>
              )}
            </div>
            <div className="text-right text-[11px] text-slate-600 shrink-0">
              <p>
                Tanggal Cetak: <strong className="text-slate-900">{todayFormatted}</strong>
              </p>
              {activeDoc.periodLabel && (
                <p>
                  Periode: <strong className="text-slate-900">{activeDoc.periodLabel}</strong>
                </p>
              )}
              <p>
                Petugas: <strong className="text-slate-900">{activeDoc.officerName}</strong>
              </p>
            </div>
          </div>

          {/* Optional Summary Metrics */}
          {activeDoc.summaryPairs && activeDoc.summaryPairs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
              {activeDoc.summaryPairs.map((pair) => (
                <div
                  key={pair.label}
                  className="border border-slate-300 rounded-lg p-2.5 bg-slate-50"
                >
                  <p className="text-[10px] text-slate-500 font-semibold uppercase">
                    {pair.label}
                  </p>
                  <p className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {pair.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Data Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-blue-900 text-white">
                  {activeDoc.columns.map((col) => (
                    <th
                      key={col}
                      className="border border-slate-800 px-2.5 py-2 text-left font-bold"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeDoc.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={activeDoc.columns.length}
                      className="border border-slate-400 px-3 py-6 text-center text-slate-500"
                    >
                      Tidak ada data untuk filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  activeDoc.rows.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-slate-400 px-2.5 py-1.5">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Signature Block */}
          {activeDoc.signatureMode === 'three' ? (
            <div className="mt-10 grid grid-cols-3 gap-6 text-xs">
              <div className="text-center">
                <p>Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-16" />
                <p className="font-bold underline">{schoolSettings.principalName}</p>
                {schoolSettings.principalNip && schoolSettings.principalNip !== '-' && (
                  <p className="text-[11px] text-slate-600">NIP. {schoolSettings.principalNip}</p>
                )}
              </div>
              <div className="text-center">
                <p>Menyetujui,</p>
                <p className="font-semibold">Kepala Laboratorium</p>
                <div className="h-16" />
                <p className="font-bold underline">{schoolSettings.labHeadName}</p>
              </div>
              <div className="text-center">
                <p>{todayFormatted}</p>
                <p className="font-semibold">Petugas Pemeriksa</p>
                <div className="h-16" />
                <p className="font-bold underline">{activeDoc.officerName}</p>
              </div>
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-2 gap-8 text-xs">
              <div className="text-center">
                {activeDoc.includePrincipalSignature !== false && (
                  <>
                    <p>Mengetahui,</p>
                    <p className="font-semibold">Kepala {schoolSettings.schoolName}</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{schoolSettings.principalName}</p>
                    {schoolSettings.principalNip && schoolSettings.principalNip !== '-' && (
                      <p className="text-[11px] text-slate-600">NIP. {schoolSettings.principalNip}</p>
                    )}
                  </>
                )}
              </div>
              <div className="text-center">
                <p>{todayFormatted}</p>
                <p className="font-semibold">Petugas Pencetak,</p>
                <div className="h-16" />
                <p className="font-bold underline">{activeDoc.officerName}</p>
              </div>
            </div>
          )}

          <div className="mt-8 pt-3 border-t border-slate-300 flex justify-between text-[10px] text-slate-500">
            <span>{schoolSettings.schoolName} · Dokumen Resmi Inventaris &amp; Labkom</span>
            <span>Halaman 1 dari {estimatedPages}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
