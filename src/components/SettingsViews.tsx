import { Building2, Cloud, FolderPlus, MapPin, Plus, Save, Shield, Trash2, Users } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  AppData,
  AppUserAccount,
  LabAvailabilityStatus,
  LabConfig,
  LabId,
  SchoolSettings,
  StaffAccountRecord,
  StaffInviteRecord,
  UserRole,
} from '../types';

interface SettingsLabsProps {
  labs: LabConfig[];
  onSaveLabConfig: (
    labId: LabId,
    updates: { name: string; count: number; status: LabAvailabilityStatus }
  ) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function SettingsLabsView({ labs, onSaveLabConfig, onNotify }: SettingsLabsProps) {
  const [drafts, setDrafts] = useState<
    Record<LabId, { name: string; count: number; status: LabAvailabilityStatus }>
  >(() => {
    const map = {} as Record<
      LabId,
      { name: string; count: number; status: LabAvailabilityStatus }
    >;
    labs.forEach((l) => {
      map[l.id] = { name: l.name, count: l.count, status: l.status };
    });
    return map;
  });

  useEffect(() => {
    const map = {} as Record<
      LabId,
      { name: string; count: number; status: LabAvailabilityStatus }
    >;
    labs.forEach((l) => {
      map[l.id] = { name: l.name, count: l.count, status: l.status };
    });
    setDrafts(map);
  }, [labs]);

  const handleSave = (labId: LabId) => {
    const d = drafts[labId];
    if (!d.name.trim()) {
      onNotify('Nama laboratorium tidak boleh kosong.', 'error');
      return;
    }
    if (d.count < 0) {
      onNotify('Jumlah komputer tidak boleh negatif.', 'error');
      return;
    }
    onSaveLabConfig(labId, {
      name: d.name.trim(),
      count: Number(d.count),
      status: d.status,
    });
  };

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-100">
          <Building2 className="w-5 h-5 text-blue-700" />
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Pengaturan Data 5 Laboratorium Komputer
            </h3>
            <p className="text-xs text-slate-500">
              Ubah jumlah unit komputer (termasuk Lab Komputer 1–5) dan status ketersediaan lab
              secara dinamis
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {labs.map((lab) => {
            const d = drafts[lab.id];
            return (
              <div
                key={lab.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Laboratorium
                  </label>
                  <input
                    type="text"
                    value={d.name}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [lab.id]: { ...prev[lab.id], name: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Jumlah Komputer (PC)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={d.count}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [lab.id]: {
                          ...prev[lab.id],
                          count: Math.max(0, parseInt(e.target.value, 10) || 0),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Status Operasional
                  </label>
                  <select
                    value={d.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [lab.id]: {
                          ...prev[lab.id],
                          status: e.target.value as LabAvailabilityStatus,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="Tersedia">Tersedia</option>
                    <option value="Tidak Dapat Digunakan">Tidak Dapat Digunakan</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => handleSave(lab.id)}
                    className="w-full py-2 px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

interface SettingsListProps {
  kind: 'categories' | 'locations';
  items: string[];
  onAdd: (val: string) => void;
  onDelete: (val: string) => void;
}

export function SettingsListView({ kind, items, onAdd, onDelete }: SettingsListProps) {
  const [newValue, setNewValue] = useState('');
  const isCat = kind === 'categories';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    onAdd(newValue.trim());
    setNewValue('');
  };

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          {isCat ? (
            <FolderPlus className="w-5 h-5 text-blue-700" />
          ) : (
            <MapPin className="w-5 h-5 text-blue-700" />
          )}
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {isCat ? 'Manajemen Kategori Barang' : 'Manajemen Lokasi Penempatan Barang'}
            </h3>
            <p className="text-xs text-slate-500">
              {isCat
                ? 'Tambahkan atau kelola kategori untuk pengelompokan Inventaris Sekolah'
                : 'Tambahkan atau kelola daftar ruangan/lokasi penempatan aset'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            required
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder={
              isCat
                ? 'Nama kategori baru (mis. Perangkat Audio Visual)...'
                : 'Nama lokasi baru (mis. Perpustakaan / Bengkel TKJ)...'
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah {isCat ? 'Kategori' : 'Lokasi'}</span>
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {items.map((item) => (
            <div
              key={item}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-800"
            >
              <span className="truncate">{item}</span>
              <button
                type="button"
                onClick={() => onDelete(item)}
                className="p-1 rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                title="Hapus"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface SettingsAppProps {
  appData: AppData;
  isCloudAdmin?: boolean;
  staffInvites?: StaffInviteRecord[];
  staffAccounts?: StaffAccountRecord[];
  onAddStaffInvite?: (email: string, fullName: string, role: UserRole) => Promise<void>;
  onToggleStaffInvite?: (inviteId: string, nextActive: boolean) => Promise<void>;
  onDeleteStaffInvite?: (inviteId: string) => Promise<void>;
  onCreateStaffAccount?: (payload: {
    username: string;
    password: string;
    fullName: string;
    role: UserRole;
  }) => Promise<boolean>;
  onToggleStaffAccount?: (account: StaffAccountRecord, nextActive: boolean) => Promise<void>;
  onDeleteStaffAccount?: (account: StaffAccountRecord) => Promise<void>;
  onUpdateSchoolSettings: (settings: SchoolSettings) => void;
  onAddUser: (user: Omit<AppUserAccount, 'id'>) => void;
  onToggleUser: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
  onNavigateBackup: () => void;
}

export function SettingsAppView({
  appData,
  isCloudAdmin = false,
  staffInvites = [],
  staffAccounts = [],
  onAddStaffInvite,
  onToggleStaffInvite,
  onDeleteStaffInvite,
  onCreateStaffAccount,
  onToggleStaffAccount,
  onDeleteStaffAccount,
  onUpdateSchoolSettings,
  onAddUser,
  onToggleUser,
  onDeleteUser,
  onNavigateBackup,
}: SettingsAppProps) {
  const [settings, setSettings] = useState<SchoolSettings>(appData.schoolSettings);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('Petugas Lab');
  const [accountSubmitting, setAccountSubmitting] = useState(false);

  // Cloud Google account invitation fields
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('Petugas Lab');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  useEffect(() => {
    setSettings(appData.schoolSettings);
  }, [appData.schoolSettings]);

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSchoolSettings(settings);
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password || !fullName.trim() || accountSubmitting) return;
    if (onCreateStaffAccount) {
      setAccountSubmitting(true);
      try {
        const ok = await onCreateStaffAccount({
          username: username.trim(),
          password,
          fullName: fullName.trim(),
          role,
        });
        if (ok) {
          setUsername('');
          setPassword('');
          setFullName('');
        }
      } finally {
        setAccountSubmitting(false);
      }
      return;
    }
    onAddUser({
      username: username.trim(),
      password,
      fullName: fullName.trim(),
      role,
      active: true,
    });
    setUsername('');
    setPassword('');
    setFullName('');
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim() || !onAddStaffInvite || inviteSubmitting) return;
    setInviteSubmitting(true);
    try {
      await onAddStaffInvite(inviteEmail.trim(), inviteName.trim(), inviteRole);
      setInviteEmail('');
      setInviteName('');
    } finally {
      setInviteSubmitting(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* School Identity */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <Shield className="w-5 h-5 text-blue-700" />
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Identitas Sekolah &amp; Pejabat Penandatangan Laporan
            </h3>
            <p className="text-xs text-slate-500">
              Informasi ini tampil otomatis pada kop dan footer setiap laporan A4 / PDF
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Sekolah
            </label>
            <input
              type="text"
              required
              value={settings.schoolName}
              onChange={(e) => setSettings((s) => ({ ...s, schoolName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subjudul Sistem
            </label>
            <input
              type="text"
              value={settings.schoolSubtitle}
              onChange={(e) => setSettings((s) => ({ ...s, schoolSubtitle: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Kepala Sekolah
            </label>
            <input
              type="text"
              value={settings.principalName}
              onChange={(e) => setSettings((s) => ({ ...s, principalName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NIP Kepala Sekolah
            </label>
            <input
              type="text"
              value={settings.principalNip}
              onChange={(e) => setSettings((s) => ({ ...s, principalNip: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Kepala Laboratorium Komputer
            </label>
            <input
              type="text"
              value={settings.labHeadName}
              onChange={(e) => setSettings((s) => ({ ...s, labHeadName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold"
          >
            Simpan Pengaturan Sekolah
          </button>
        </div>
      </form>

      {/* Cloud Authorized Google Accounts (Multi-Device Firebase Sync) */}
      {isCloudAdmin && onAddStaffInvite && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <Cloud className="w-5 h-5 text-blue-700" />
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Akun Google Terotorisasi (Sinkronisasi Multi-Perangkat)
              </h3>
              <p className="text-xs text-slate-500">
                Tambahkan email Google guru atau petugas agar dapat login di perangkat lain dengan
                sinkronisasi database real-time
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Nama lengkap petugas"
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            />
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Alamat email Google (@gmail.com)"
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRole)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
            >
              <option value="Admin">Admin</option>
              <option value="Petugas Lab">Petugas Lab</option>
              <option value="Viewer">Viewer (Hanya Lihat)</option>
            </select>
            <button
              type="submit"
              disabled={inviteSubmitting}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold"
            >
              {inviteSubmitting ? 'Menyimpan...' : '+ Tambah Email Google'}
            </button>
          </form>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Nama Petugas</th>
                  <th className="py-2.5 px-4">Email Google</th>
                  <th className="py-2.5 px-4">Hak Akses</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffInvites.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 px-4 text-center text-slate-400">
                      Belum ada email Google tambahan. Anda tetap bisa login menggunakan akun admin
                      utama pada perangkat lain.
                    </td>
                  </tr>
                ) : (
                  staffInvites.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 px-4 font-semibold">{inv.fullName}</td>
                      <td className="py-2.5 px-4 font-mono">{inv.email}</td>
                      <td className="py-2.5 px-4 font-semibold text-blue-800">{inv.role}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            inv.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {inv.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-1">
                        {onToggleStaffInvite && (
                          <button
                            type="button"
                            onClick={() => void onToggleStaffInvite(inv.id, !inv.active)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                          >
                            {inv.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        )}
                        {onDeleteStaffInvite && (
                          <button
                            type="button"
                            onClick={() => void onDeleteStaffInvite(inv.id)}
                            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold"
                          >
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User Access & Roles */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <Users className="w-5 h-5 text-blue-700" />
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Pengaturan Hak Akses Pengguna (Username &amp; Password)
            </h3>
            <p className="text-xs text-slate-500">
              Kelola akun petugas laboratorium untuk login lintas perangkat secara real-time (Admin,
              Petugas Lab, atau Viewer)
            </p>
          </div>
        </div>

        {onCreateStaffAccount && !isCloudAdmin ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Hanya akun dengan hak akses <strong>Admin</strong> yang dapat menambahkan,
            menonaktifkan, atau menghapus akun pengguna.
          </div>
        ) : (
          <>
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap"
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username login"
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min. 6 karakter)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
              >
                <option value="Admin">Admin</option>
                <option value="Petugas Lab">Petugas Lab</option>
                <option value="Viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={accountSubmitting}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {accountSubmitting ? 'Menyimpan...' : '+ Tambah Akun'}
              </button>
            </form>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4">Nama Lengkap</th>
                    <th className="py-2.5 px-4">Username</th>
                    <th className="py-2.5 px-4">Hak Akses</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {onCreateStaffAccount ? (
                    <>
                      {!staffAccounts.some((acc) => acc.username === 'labkom') && (
                        <tr>
                          <td className="py-2.5 px-4 font-semibold">Administrator Labkom</td>
                          <td className="py-2.5 px-4 font-mono">labkom</td>
                          <td className="py-2.5 px-4 font-semibold text-blue-800">Admin</td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              Aktif
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <span className="text-[11px] text-slate-400">Akun Utama</span>
                          </td>
                        </tr>
                      )}
                      {staffAccounts.map((acc) => (
                        <tr key={acc.uid}>
                          <td className="py-2.5 px-4 font-semibold">{acc.fullName}</td>
                          <td className="py-2.5 px-4 font-mono">{acc.username}</td>
                          <td className="py-2.5 px-4 font-semibold text-blue-800">{acc.role}</td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                acc.active
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {acc.active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right space-x-1">
                            {acc.username !== 'labkom' ? (
                              <>
                                {onToggleStaffAccount && (
                                  <button
                                    type="button"
                                    onClick={() => void onToggleStaffAccount(acc, !acc.active)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                                  >
                                    {acc.active ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                )}
                                {onDeleteStaffAccount && (
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteStaffAccount(acc)}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400">Akun Utama</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </>
                  ) : (
                    appData.userAccounts.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 px-4 font-semibold">{u.fullName}</td>
                        <td className="py-2.5 px-4 font-mono">{u.username}</td>
                        <td className="py-2.5 px-4 font-semibold text-blue-800">{u.role}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              u.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {u.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-1">
                          {u.username !== 'labkom' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onToggleUser(u.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                              >
                                {u.active ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteUser(u.id)}
                                className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold"
                              >
                                Hapus
                              </button>
                            </>
                          )}
                          {u.username === 'labkom' && (
                            <span className="text-[11px] text-slate-400">Akun Utama</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Quick Backup Link */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-slate-900 text-sm">
            Backup, Restore, Isi Data Contoh &amp; Reset Database
          </h4>
          <p className="text-xs text-slate-500">
            Cadangkan seluruh data inventaris, peminjaman, dan pemeriksaan ke file JSON.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateBackup}
          className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
        >
          Buka Backup &amp; Restore
        </button>
      </div>
    </section>
  );
}
