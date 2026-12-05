import { Info, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmModalConfig } from '../types';

interface ConfirmModalProps {
  config: ConfirmModalConfig;
  onClose: () => void;
}

export function ConfirmModal({ config, onClose }: ConfirmModalProps) {
  if (!config.isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              config.isDanger ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-700'
            }`}
          >
            {config.isDanger ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <Info className="w-5 h-5" />
            )}
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">{config.title}</h3>
            <p className="text-xs text-slate-500">{config.subtitle}</p>
          </div>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-600 leading-relaxed">{config.message}</p>
        </div>
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = config.onConfirm;
              onClose();
              if (fn) fn();
            }}
            className={`px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm transition whitespace-nowrap ${
              config.isDanger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {config.confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

interface OfficerModalProps {
  isOpen: boolean;
  currentName: string;
  onClose: () => void;
  onSave: (newName: string) => void;
}

export function OfficerModal({ isOpen, currentName, onClose, onSave }: OfficerModalProps) {
  const [name, setName] = useState(currentName);

  useEffect(() => {
    if (isOpen) setName(currentName);
  }, [isOpen, currentName]);

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim();
          if (trimmed) onSave(trimmed);
          onClose();
        }}
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200"
      >
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Ubah Nama Petugas Aktif</h3>
            <p className="text-xs text-slate-500">Identitas Pemeriksa Laboratorium</p>
          </div>
        </div>
        <div className="p-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nama Lengkap Petugas
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 transition whitespace-nowrap"
          >
            Simpan Nama
          </button>
        </div>
      </form>
    </div>
  );
}
