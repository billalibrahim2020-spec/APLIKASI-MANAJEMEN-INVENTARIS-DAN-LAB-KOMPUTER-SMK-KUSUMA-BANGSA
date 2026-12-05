import { onAuthStateChanged, User } from 'firebase/auth';
import { ArrowLeft, CloudUpload, Home, PlusCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackupView } from './components/BackupView';
import { ConfirmModal, OfficerModal } from './components/ConfirmModal';
import { DashboardView } from './components/DashboardView';
import { DedicatedReportsView } from './components/DedicatedReportsView';
import { InspectionView } from './components/InspectionView';
import { InventoryChangeHistoryView } from './components/InventoryChangeHistoryView';
import { InventoryView } from './components/InventoryView';
import { ItemConditionsView } from './components/ItemConditionsView';
import { ItemLoansView } from './components/ItemLoansView';
import { LabLoansView } from './components/LabLoansView';
import { LoanHistoryView } from './components/LoanHistoryView';
import { LoginView } from './components/LoginView';
import { PrintArea, PrintJob } from './components/PrintArea';
import { PrintExportView } from './components/PrintExportView';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { QRCodeModal } from './components/QRCodeModal';
import { ReportsView } from './components/ReportsView';
import { ScheduleView } from './components/ScheduleView';
import {
  SettingsAppView,
  SettingsLabsView,
  SettingsListView,
} from './components/SettingsViews';
import { SchoolInventoryView } from './components/SchoolInventoryView';
import { NavigationShell } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LAB_COUNTS,
  DEFAULT_LAB_DEVICE_TYPES,
  DEFAULT_LAB_NAMES,
  DEFAULT_LAB_STATUSES,
  DEFAULT_LOCATIONS,
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_USER_ACCOUNTS,
  VIEW_META,
} from './constants';
import {
  addStaffInvite,
  CloudStaffAccess,
  deleteStaffInvite,
  resolveAndRegisterStaffAccess,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeStaffInvites,
  toggleStaffInvite,
} from './firebase/authService';
import { auth as firebaseAuth } from './firebase/config';
import {
  createEmptySyncTracker,
  RemoteSyncTracker,
  subscribeToCloudDatabase,
  syncAppDataDiffToFirestore,
  uploadFullDatabaseToFirestore,
} from './firebase/firestoreSync';
import {
  AppData,
  AppUserAccount,
  AssetCondition,
  AuthSession,
  ConfirmModalConfig,
  InspectionSession,
  InventoryChangeLog,
  InventoryDeviceType,
  InventoryLog,
  InventoryQuantityChangeLog,
  InventoryTransactionType,
  ItemLoan,
  ItemLoanStatus,
  LabAvailabilityStatus,
  LabDeviceStatus,
  LabDeviceUnit,
  LabId,
  LabLoan,
  LabLoanStatus,
  SchoolInventoryItem,
  SchoolSettings,
  StaffInviteRecord,
  ToastItem,
  UniversalPrintDocument,
  UserRole,
  ViewId,
} from './types';
import { detectSemester, formatIndoDateFull, getTodayISO } from './utils/dateUtils';
import {
  buildInitialLabUnits,
  buildLabsWithCounts,
  clearAuth,
  computeLabCountsFromUnits,
  createEmptyLabSession,
  generateInventoryCode,
  generateLabBookingNo,
  generateLabUnitCode,
  generateLoanTransactionNo,
  getBorrowedQtyForItem,
  getTotalSystemPCs,
  loadAuth,
  loadDatabase,
  saveAuth,
  saveDatabase,
} from './utils/labDataUtils';

export default function App() {
  const [auth, setAuth] = useState<AuthSession | null>(() => loadAuth());
  const [appData, setAppData] = useState<AppData>(() => loadDatabase());
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [viewHistory, setViewHistory] = useState<ViewId[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Inspection selection state
  const [inspLabId, setInspLabId] = useState<LabId>('lab1');
  const [inspDate, setInspDate] = useState<string>(() => getTodayISO());

  // Modals & Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [officerModalOpen, setOfficerModalOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmModalConfig>({
    isOpen: false,
    title: '',
    subtitle: '',
    message: '',
    confirmText: 'Ya, Lanjutkan',
  });

  // Print, Preview & QR state
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);
  const [previewState, setPreviewState] = useState<{
    doc: UniversalPrintDocument;
    onExcel?: () => void;
  } | null>(null);
  const [qrModalItem, setQrModalItem] = useState<SchoolInventoryItem | null>(null);

  // Firebase Auth & Real-time Firestore state
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudAccess, setCloudAccess] = useState<CloudStaffAccess | null>(null);
  const [pendingCloudEmail, setPendingCloudEmail] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [cloudConfigExists, setCloudConfigExists] = useState<boolean | null>(null);
  const [cloudUploading, setCloudUploading] = useState(false);
  const [staffInvites, setStaffInvites] = useState<StaffInviteRecord[]>([]);

  const appDataRef = useRef<AppData>(appData);
  appDataRef.current = appData;
  const authRef = useRef<AuthSession | null>(auth);
  authRef.current = auth;
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const cloudAccessRef = useRef<CloudStaffAccess | null>(cloudAccess);
  cloudAccessRef.current = cloudAccess;
  const cloudConfigExistsRef = useRef<boolean | null>(cloudConfigExists);
  cloudConfigExistsRef.current = cloudConfigExists;
  const pendingOfficerOverrideRef = useRef<string | null>(null);
  const syncTrackerRef = useRef<RemoteSyncTracker>(createEmptySyncTracker());

  const labs = useMemo(
    () => buildLabsWithCounts(appData.labCounts, appData.labStatuses, appData.labNames),
    [appData.labCounts, appData.labStatuses, appData.labNames]
  );
  const totalPCs = useMemo(() => getTotalSystemPCs(labs), [labs]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const persistAppData = useCallback(
    (updater: (prev: AppData) => AppData) => {
      if (authRef.current?.role === 'Viewer') {
        notify('Akun dengan hak akses Viewer hanya dapat melihat data.', 'error');
        return;
      }
      const prev = appDataRef.current;
      const next = updater(prev);
      appDataRef.current = next;
      setAppData(next);
      const ok = saveDatabase(next);
      if (!ok) {
        notify('Gagal menyimpan ke penyimpanan browser. Memori mungkin penuh.', 'error');
      }

      const activeCloudUser = firebaseUserRef.current;
      const activeAccess = cloudAccessRef.current;
      if (activeCloudUser && activeAccess?.authorized) {
        void syncAppDataDiffToFirestore(
          prev,
          next,
          activeCloudUser.uid,
          syncTrackerRef.current
        ).catch((err) => {
          console.error('Sinkronisasi Firestore gagal:', err);
          notify('Perubahan tersimpan lokal, namun gagal sinkron ke cloud.', 'error');
        });
      }
    },
    [notify]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudAccess(null);
        setPendingCloudEmail(null);
        setCloudConfigExists(null);
        setStaffInvites([]);
        syncTrackerRef.current = createEmptySyncTracker();
        setAuth((prev) => {
          if (prev?.isCloudAuth) {
            clearAuth();
            return null;
          }
          return prev;
        });
        setFirebaseReady(true);
        return;
      }

      try {
        const access = await resolveAndRegisterStaffAccess(user);
        setCloudAccess(access);
        if (access.authorized) {
          setPendingCloudEmail(null);
          const resolvedOfficer =
            pendingOfficerOverrideRef.current ||
            (authRef.current?.isCloudAuth ? authRef.current.officerName : undefined) ||
            access.displayName;
          pendingOfficerOverrideRef.current = null;
          const session: AuthSession = {
            loggedIn: true,
            username: access.email,
            officerName: resolvedOfficer,
            role: access.role,
            loginTime: new Date().toISOString(),
            uid: access.uid,
            email: access.email,
            isCloudAuth: true,
          };
          saveAuth(session);
          setAuth(session);
        } else {
          setPendingCloudEmail(access.email || user.email || 'Akun Google');
          setAuth((prev) => {
            if (prev?.isCloudAuth) {
              clearAuth();
              return null;
            }
            return prev;
          });
        }
      } catch (err) {
        console.error('Gagal memverifikasi akses Google Firebase:', err);
        setCloudAccess(null);
      } finally {
        setFirebaseReady(true);
      }
    });
    return unsub;
  }, []);

  // Real-time Firestore database listeners (active only when auth is ready & authorized)
  useEffect(() => {
    if (!firebaseReady || !firebaseUser || !cloudAccess?.authorized) return;

    const applyRemoteUpdate = (mutator: (prev: AppData) => AppData) => {
      setAppData((prev) => {
        const next = mutator(prev);
        appDataRef.current = next;
        saveDatabase(next);
        return next;
      });
    };

    const unsubscribe = subscribeToCloudDatabase(firebaseUser.uid, syncTrackerRef.current, {
      onConfigSnapshot: (exists, partial) => {
        setCloudConfigExists(exists);
        cloudConfigExistsRef.current = exists;
        if (exists && partial) {
          applyRemoteUpdate((prev) => ({
            ...prev,
            ...partial,
          }));
        }
      },
      onLabUnitsSnapshot: (units) => {
        if (!cloudConfigExistsRef.current && units.length === 0) return;
        applyRemoteUpdate((prev) => ({
          ...prev,
          labUnits: units,
          labCounts:
            units.length > 0 ? computeLabCountsFromUnits(units, prev.labCounts) : prev.labCounts,
        }));
      },
      onSessionsSnapshot: (sessions) => {
        if (!cloudConfigExistsRef.current && Object.keys(sessions).length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, sessions }));
      },
      onSchoolInventorySnapshot: (schoolInventory) => {
        if (!cloudConfigExistsRef.current && schoolInventory.length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, schoolInventory }));
      },
      onInventoryLogsSnapshot: (inventoryLogs) => {
        if (!cloudConfigExistsRef.current && inventoryLogs.length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, inventoryLogs }));
      },
      onInventoryHistorySnapshot: (inventoryHistory) => {
        if (!cloudConfigExistsRef.current && inventoryHistory.length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, inventoryHistory }));
      },
      onQuantityChangeLogsSnapshot: (quantityChangeLogs) => {
        if (!cloudConfigExistsRef.current && quantityChangeLogs.length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, quantityChangeLogs }));
      },
      onItemLoansSnapshot: (itemLoans) => {
        if (!cloudConfigExistsRef.current && itemLoans.length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, itemLoans }));
      },
      onLabLoansSnapshot: (labLoans) => {
        if (!cloudConfigExistsRef.current && labLoans.length === 0) return;
        applyRemoteUpdate((prev) => ({ ...prev, labLoans }));
      },
      onSyncReady: () => {
        // Real-time snapshots ready
      },
    });

    return unsubscribe;
  }, [firebaseReady, firebaseUser, cloudAccess]);

  // Admin listener for staff_invites
  useEffect(() => {
    if (!firebaseReady || !firebaseUser || !cloudAccess?.authorized || cloudAccess.role !== 'Admin') {
      return;
    }
    return subscribeStaffInvites((list) => {
      setStaffInvites(list);
    });
  }, [firebaseReady, firebaseUser, cloudAccess]);

  // Handle ?qr=<CODE> deep link lookup after login
  useEffect(() => {
    if (!auth) return;
    const params = new URLSearchParams(window.location.search);
    const qrCode = params.get('qr');
    if (!qrCode) return;
    const match = appData.schoolInventory.find(
      (i) => i.code.toLowerCase() === qrCode.trim().toLowerCase()
    );
    if (match) {
      setActiveView((current) => {
        if (current !== 'school-inventory') {
          setViewHistory((prev) => [...prev.slice(-19), current]);
        }
        return 'school-inventory';
      });
      setQrModalItem(match);
      notify(`QR Code ditemukan: ${match.code} — ${match.name}`, 'info');
    } else {
      notify(`Kode QR "${qrCode}" tidak ditemukan di Inventaris Sekolah.`, 'error');
    }
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [auth, appData.schoolInventory, notify]);

  // Trigger window.print() after PrintArea updates in DOM
  useEffect(() => {
    if (!printJob) return;
    const delay = printJob.kind === 'qr-labels' ? 220 : 80;
    const timer = setTimeout(() => {
      window.print();
    }, delay);
    return () => clearTimeout(timer);
  }, [printJob]);

  const handleOpenPreview = useCallback((doc: UniversalPrintDocument, onExcel?: () => void) => {
    setPreviewState({ doc, onExcel });
  }, []);

  const handleDirectPrint = useCallback((doc: UniversalPrintDocument) => {
    setPrintJob({ kind: 'universal', doc });
  }, []);

  const handleGoogleLogin = async (officerNameOverride?: string) => {
    setGoogleLoading(true);
    pendingOfficerOverrideRef.current = officerNameOverride || null;
    try {
      await signInWithGooglePopup();
    } catch (err) {
      pendingOfficerOverrideRef.current = null;
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        notify('Login Google gagal atau dibatalkan.', 'error');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignOutCloud = async () => {
    try {
      await signOutFirebase();
      setPendingCloudEmail(null);
      clearAuth();
      setAuth(null);
    } catch {
      notify('Gagal keluar dari akun Google.', 'error');
    }
  };

  const handleUploadLocalToCloud = async () => {
    if (!firebaseUser || !cloudAccess?.authorized) return;
    setCloudUploading(true);
    try {
      await uploadFullDatabaseToFirestore(
        appDataRef.current,
        firebaseUser.uid,
        syncTrackerRef.current
      );
      setCloudConfigExists(true);
      notify('Data awal & inventaris lokal berhasil disinkronkan ke Firebase!', 'success');
    } catch (err) {
      console.error('Upload cloud gagal:', err);
      notify('Gagal menyinkronkan data ke Firebase.', 'error');
    } finally {
      setCloudUploading(false);
    }
  };

  const handleLoginSuccess = (username: string, officerName: string, role: UserRole) => {
    const session: AuthSession = {
      loggedIn: true,
      username,
      officerName,
      role,
      loginTime: new Date().toISOString(),
      isCloudAuth: false,
    };
    saveAuth(session);
    setAuth(session);
    notify(`Selamat datang, ${officerName} (Mode Lokal)!`, 'success');
  };

  const handleUpdateOfficer = (newName: string) => {
    if (!auth) return;
    const updated: AuthSession = { ...auth, officerName: newName };
    saveAuth(updated);
    setAuth(updated);
    notify('Nama petugas diperbarui.', 'success');
  };

  const handleLogout = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Keluar dari Sistem?',
      subtitle: 'Sesi Autentikasi',
      message: auth?.isCloudAuth
        ? 'Anda akan keluar dari akun Google dan menghentikan sinkronisasi cloud di perangkat ini. Seluruh data di Firebase tetap tersimpan aman.'
        : 'Seluruh data inventaris, pemeriksaan, dan peminjaman tersimpan aman di penyimpanan lokal. Anda perlu login kembali untuk masuk.',
      confirmText: 'Ya, Keluar',
      isDanger: true,
      onConfirm: () => {
        const wasCloud = Boolean(auth?.isCloudAuth || firebaseUser);
        clearAuth();
        setAuth(null);
        setViewHistory([]);
        setActiveView('dashboard');
        if (wasCloud) {
          void signOutFirebase();
        }
      },
    });
  };

  const handleNavigate = (view: ViewId) => {
    if (view !== activeView) {
      setViewHistory((prev) => [...prev.slice(-19), activeView]);
    }
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setMobileMenuOpen(false);
    if (viewHistory.length > 0) {
      const prevView = viewHistory[viewHistory.length - 1];
      setViewHistory((prev) => prev.slice(0, -1));
      setActiveView(prevView);
    } else if (activeView !== 'dashboard') {
      setActiveView('dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLabInspection = (labId: LabId, dateStr: string) => {
    setInspLabId(labId);
    setInspDate(dateStr);
    handleNavigate('inspection');
  };

  const handleSaveInspectionSession = (session: InspectionSession) => {
    persistAppData((prev) => ({
      ...prev,
      sessions: {
        ...prev.sessions,
        [session.sessionKey]: JSON.parse(JSON.stringify(session)),
      },
    }));
  };

  const handleDeleteSession = (sessionKey: string) => {
    persistAppData((prev) => {
      const nextSessions = { ...prev.sessions };
      delete nextSessions[sessionKey];
      return { ...prev, sessions: nextSessions };
    });
    notify('Riwayat pemeriksaan berhasil dihapus.', 'info');
  };

  // Labkom Inventory & Unit Management handlers
  const handleAddInventory = (payload: {
    labId: LabId;
    deviceType: InventoryDeviceType;
    qty: number;
    dateStr: string;
    specs: string;
    brand: string;
    model: string;
    reason: string;
    officer: string;
  }) => {
    const { labId, deviceType, qty, dateStr, specs, brand, model, reason, officer } = payload;
    const lab = labs.find((l) => l.id === labId);
    if (!lab) return;
    if (!Number.isInteger(qty) || qty < 1) {
      notify('Jumlah perangkat minimal 1 unit.', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan penambahan perangkat wajib diisi.', 'error');
      return;
    }
    const now = new Date().toISOString();

    persistAppData((prev) => {
      const prevTypeCount = prev.labUnits.filter(
        (u) =>
          u.labId === labId &&
          u.deviceType === deviceType &&
          (u.unitStatus || 'Aktif') === 'Aktif'
      ).length;
      const nextUnits = [...prev.labUnits];
      const createdUnits: LabDeviceUnit[] = [];

      for (let i = 0; i < qty; i++) {
        const code = generateLabUnitCode(labId, deviceType, nextUnits);
        const maxUnitNum = nextUnits
          .filter((u) => u.labId === labId && u.deviceType === deviceType)
          .reduce((max, u) => Math.max(max, u.unitNumber), 0);
        const unitNum = maxUnitNum + 1;
        const unitLabel =
          deviceType === 'PC'
            ? `Komputer PC ${String(unitNum).padStart(2, '0')}`
            : `${deviceType} ${String(unitNum).padStart(2, '0')}`;
        const newUnit: LabDeviceUnit = {
          id: `unit_${labId}_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          code,
          unitNumber: unitNum,
          name: unitLabel,
          deviceType,
          labId,
          brand: brand.trim() || 'Standar Sekolah',
          model: model.trim() || deviceType,
          specs:
            specs.trim() ||
            (deviceType === 'PC'
              ? 'Unit PC lengkap (7 komponen standar)'
              : `Perangkat ${deviceType}`),
          condition: 'Baik',
          unitStatus: 'Aktif',
          notes: cleanReason,
          createdAt: now,
          updatedAt: now,
        };
        nextUnits.push(newUnit);
        createdUnits.push(newUnit);
      }

      const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
      const nextTypeCount = prevTypeCount + qty;

      const newLog: InventoryLog = {
        id: `${deviceType === 'PC' ? 'inv' : 'dev'}_${Date.now()}`,
        category: deviceType === 'PC' ? 'Unit PC Baru' : 'Perangkat Tambahan',
        deviceType,
        labId: lab.id,
        labShortName: lab.shortName,
        qty,
        startIndex: deviceType === 'PC' ? prevTypeCount + 1 : undefined,
        endIndex: deviceType === 'PC' ? nextTypeCount : undefined,
        detailRange:
          deviceType === 'PC'
            ? qty === 1
              ? `PC ${String(prevTypeCount + 1).padStart(2, '0')} (+1 Unit)`
              : `PC ${String(prevTypeCount + 1).padStart(2, '0')} – PC ${String(nextTypeCount).padStart(2, '0')} (+${qty} Unit)`
            : `+${qty} Unit ${deviceType}`,
        date: dateStr,
        specs: specs.trim() || `Penambahan inventaris ${deviceType}`,
        officer,
        createdAt: now,
      };

      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Lab Komputer',
        itemId: createdUnits[0]?.id || lab.id,
        itemCode:
          createdUnits.length === 1
            ? createdUnits[0].code
            : `${createdUnits[0]?.code || 'UNIT'} (+${qty})`,
        itemName: deviceType === 'PC' ? `Komputer ${lab.shortName}` : `${deviceType} ${lab.shortName}`,
        transactionType: 'Penambahan Barang',
        location: lab.shortName,
        previousQty: prevTypeCount,
        deltaQty: qty,
        finalQty: nextTypeCount,
        changeDate: dateStr,
        reason: cleanReason,
        officer,
        createdAt: now,
      };

      return {
        ...prev,
        labCounts: nextLabCounts,
        labUnits: nextUnits,
        inventoryLogs: [...prev.inventoryLogs, newLog],
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(`Berhasil menambahkan ${qty} unit ${deviceType} ke ${lab.shortName}.`, 'success');
  };

  const handleAdjustLabPCCount = (payload: {
    labId: LabId;
    targetCount: number;
    dateStr: string;
    reason: string;
    officer: string;
  }) => {
    const { labId, targetCount, dateStr, reason, officer } = payload;
    const lab = labs.find((l) => l.id === labId);
    if (!lab) return;
    if (!Number.isInteger(targetCount) || targetCount < 0) {
      notify('Jumlah komputer tidak boleh bernilai negatif.', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan perubahan jumlah komputer wajib diisi.', 'error');
      return;
    }
    const currentCount = appData.labUnits.filter(
      (u) =>
        u.labId === labId &&
        u.deviceType === 'PC' &&
        (u.unitStatus || 'Aktif') === 'Aktif'
    ).length;
    const delta = targetCount - currentCount;
    if (delta === 0) {
      notify('Jumlah komputer tidak mengalami perubahan.', 'info');
      return;
    }

    const now = new Date().toISOString();
    persistAppData((prev) => {
      let nextUnits = [...prev.labUnits];
      const labPCs = nextUnits
        .filter(
          (u) =>
            u.labId === labId &&
            u.deviceType === 'PC' &&
            (u.unitStatus || 'Aktif') === 'Aktif'
        )
        .sort((a, b) => a.unitNumber - b.unitNumber);

      if (delta > 0) {
        let maxUnitNum = nextUnits
          .filter((u) => u.labId === labId && u.deviceType === 'PC')
          .reduce((max, u) => Math.max(max, u.unitNumber), 0);
        for (let i = 0; i < delta; i++) {
          maxUnitNum += 1;
          const code = generateLabUnitCode(labId, 'PC', nextUnits);
          nextUnits.push({
            id: `unit_${labId}_adj_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            code,
            unitNumber: maxUnitNum,
            name: `Komputer PC ${String(maxUnitNum).padStart(2, '0')}`,
            deviceType: 'PC',
            labId,
            brand: 'Standar Sekolah',
            model: 'Workstation Desktop',
            specs: 'Paket PC Standar (CPU, Monitor, Mouse, Keyboard, Kabel)',
            condition: 'Baik',
            unitStatus: 'Aktif',
            notes: cleanReason,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else {
        const removeCount = Math.abs(delta);
        const idsToArchive = new Set(labPCs.slice(-removeCount).map((u) => u.id));
        nextUnits = nextUnits.map((u) =>
          idsToArchive.has(u.id)
            ? {
                ...u,
                unitStatus: 'Dihapus dari inventaris',
                notes: `${cleanReason}`,
                updatedAt: now,
              }
            : u
        );
      }

      const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Lab Komputer',
        itemId: labId,
        itemCode: `LAB${labId.replace('lab', '')}-PC`,
        itemName: `Komputer ${lab.shortName}`,
        transactionType: 'Penyesuaian Langsung',
        location: lab.shortName,
        previousQty: currentCount,
        deltaQty: delta,
        finalQty: targetCount,
        changeDate: dateStr,
        reason: cleanReason,
        officer,
        createdAt: now,
      };

      return {
        ...prev,
        labUnits: nextUnits,
        labCounts: nextLabCounts,
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(
      `Jumlah komputer ${lab.shortName} diperbarui dari ${currentCount} menjadi ${targetCount} unit.`,
      'success'
    );
  };

  // Menu Periksa integrated device management handlers (Single source of truth: labUnits)
  const handleAddLabDevicesFromInspection = (payload: {
    labId: LabId;
    deviceType: string;
    qty: number;
    dateStr: string;
    brand?: string;
    model?: string;
    specs?: string;
    reason: string;
    officer: string;
  }) => {
    handleAddInventory({
      labId: payload.labId,
      deviceType: payload.deviceType,
      qty: payload.qty,
      dateStr: payload.dateStr,
      brand: payload.brand || 'Standar Sekolah',
      model: payload.model || payload.deviceType,
      specs: payload.specs || '',
      reason: payload.reason,
      officer: payload.officer,
    });
  };

  const handleReduceLabDevicesFromInspection = (payload: {
    labId: LabId;
    deviceType: string;
    qty: number;
    targetStatus: LabDeviceStatus;
    dateStr: string;
    reason: string;
    officer: string;
  }) => {
    const { labId, deviceType, qty, targetStatus, dateStr, reason, officer } = payload;
    const lab = labs.find((l) => l.id === labId);
    if (!lab) return;
    if (!Number.isInteger(qty) || qty < 1) {
      notify('Jumlah pengurangan minimal 1 unit.', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan pengurangan perangkat wajib diisi.', 'error');
      return;
    }
    const activeMatching = appData.labUnits
      .filter(
        (u) =>
          u.labId === labId &&
          u.deviceType === deviceType &&
          (u.unitStatus || 'Aktif') === 'Aktif'
      )
      .sort((a, b) => a.unitNumber - b.unitNumber);

    if (qty > activeMatching.length) {
      notify(
        `Pengurangan (${qty}) melebihi jumlah perangkat aktif (${activeMatching.length}).`,
        'error'
      );
      return;
    }

    const now = new Date().toISOString();
    const prevQty = activeMatching.length;
    const finalQty = prevQty - qty;
    const targetIds = new Set(activeMatching.slice(-qty).map((u) => u.id));

    persistAppData((prev) => {
      const nextUnits = prev.labUnits.map((u) =>
        targetIds.has(u.id)
          ? {
              ...u,
              unitStatus: targetStatus,
              notes: `${cleanReason} (${targetStatus})`,
              updatedAt: now,
            }
          : u
      );
      const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Lab Komputer',
        itemId: labId,
        itemCode: `LAB${labId.replace('lab', '')}-${deviceType.slice(0, 3).toUpperCase()}`,
        itemName:
          deviceType === 'PC'
            ? `Komputer ${lab.shortName}`
            : `${deviceType} ${lab.shortName}`,
        transactionType: 'Pengurangan Barang',
        location: lab.shortName,
        previousQty: prevQty,
        deltaQty: -qty,
        finalQty,
        changeDate: dateStr,
        reason: `${cleanReason} (${targetStatus})`,
        officer,
        createdAt: now,
      };
      return {
        ...prev,
        labUnits: nextUnits,
        labCounts: nextLabCounts,
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(
      `${qty} unit ${deviceType} di ${lab.shortName} ditandai "${targetStatus}". Riwayat pemeriksaan terdahulu tetap tersimpan sebagai arsip.`,
      'success'
    );
  };

  const handleAdjustLabDeviceCountFromInspection = (payload: {
    labId: LabId;
    deviceType: string;
    targetCount: number;
    reduceStatus: LabDeviceStatus;
    dateStr: string;
    reason: string;
    officer: string;
  }) => {
    const { labId, deviceType, targetCount, reduceStatus, dateStr, reason, officer } = payload;
    const activeCount = appData.labUnits.filter(
      (u) =>
        u.labId === labId &&
        u.deviceType === deviceType &&
        (u.unitStatus || 'Aktif') === 'Aktif'
    ).length;
    const delta = targetCount - activeCount;
    if (delta === 0) {
      notify('Jumlah perangkat tidak mengalami perubahan.', 'info');
      return;
    }
    if (delta > 0) {
      handleAddInventory({
        labId,
        deviceType,
        qty: delta,
        dateStr,
        brand: 'Standar Sekolah',
        model: deviceType,
        specs: `Penyesuaian langsung (+${delta} unit ${deviceType})`,
        reason,
        officer,
      });
    } else {
      handleReduceLabDevicesFromInspection({
        labId,
        deviceType,
        qty: Math.abs(delta),
        targetStatus: reduceStatus,
        dateStr,
        reason,
        officer,
      });
    }
  };

  const handleAddLabDeviceType = (deviceType: string) => {
    const trimmed = deviceType.trim();
    if (!trimmed) return;
    if (appData.labDeviceTypes.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      notify(`Jenis perangkat "${trimmed}" sudah tersedia.`, 'info');
      return;
    }
    persistAppData((prev) => ({
      ...prev,
      labDeviceTypes: [...prev.labDeviceTypes, trimmed],
    }));
    notify(`Jenis perangkat "${trimmed}" berhasil ditambahkan ke daftar lab.`, 'success');
  };

  const handleUpdateLabUnitStatus = (payload: {
    unitId: string;
    status: LabDeviceStatus;
    dateStr: string;
    reason: string;
    officer: string;
  }) => {
    const { unitId, status, dateStr, reason, officer } = payload;
    const target = appData.labUnits.find((u) => u.id === unitId);
    if (!target) return;
    const prevStatus: LabDeviceStatus = target.unitStatus || 'Aktif';
    if (prevStatus === status) return;
    const lab = labs.find((l) => l.id === target.labId);
    const now = new Date().toISOString();

    persistAppData((prev) => {
      const prevActiveCount = prev.labUnits.filter(
        (u) =>
          u.labId === target.labId &&
          u.deviceType === target.deviceType &&
          (u.unitStatus || 'Aktif') === 'Aktif'
      ).length;
      const nextUnits = prev.labUnits.map((u) =>
        u.id === unitId
          ? { ...u, unitStatus: status, notes: reason, updatedAt: now }
          : u
      );
      const nextActiveCount = nextUnits.filter(
        (u) =>
          u.labId === target.labId &&
          u.deviceType === target.deviceType &&
          (u.unitStatus || 'Aktif') === 'Aktif'
      ).length;
      const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
      const deltaQty = nextActiveCount - prevActiveCount;
      const nextQtyLogs = [...prev.quantityChangeLogs];
      if (deltaQty !== 0) {
        nextQtyLogs.push({
          id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          targetScope: 'Lab Komputer',
          itemId: target.id,
          itemCode: target.code,
          itemName: `${target.name} (${lab?.shortName || target.labId})`,
          transactionType: 'Penyesuaian Langsung',
          location: lab?.shortName || target.labId,
          previousQty: prevActiveCount,
          deltaQty,
          finalQty: nextActiveCount,
          changeDate: dateStr,
          reason: `Status perangkat diubah: ${prevStatus} → ${status}`,
          officer,
          createdAt: now,
        });
      }
      return {
        ...prev,
        labUnits: nextUnits,
        labCounts: nextLabCounts,
        quantityChangeLogs: nextQtyLogs,
      };
    });
    notify(`Status ${target.code} diperbarui menjadi "${status}".`, 'info');
  };

  const handleUpdateLabUnit = (updatedUnit: LabDeviceUnit) => {
    persistAppData((prev) => ({
      ...prev,
      labUnits: prev.labUnits.map((u) =>
        u.id === updatedUnit.id ? { ...updatedUnit, updatedAt: new Date().toISOString() } : u
      ),
    }));
    notify(`Identitas perangkat ${updatedUnit.code} berhasil diperbarui.`, 'success');
  };

  const handleMoveLabUnit = (payload: {
    unitId: string;
    targetLabId: LabId;
    dateStr: string;
    reason: string;
    officer: string;
  }) => {
    const { unitId, targetLabId, dateStr, reason, officer } = payload;
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan pemindahan perangkat wajib diisi.', 'error');
      return;
    }
    const targetUnit = appData.labUnits.find((u) => u.id === unitId);
    if (!targetUnit) return;
    if (targetUnit.labId === targetLabId) {
      notify('Laboratorium tujuan harus berbeda dari laboratorium asal.', 'error');
      return;
    }
    const srcLab = labs.find((l) => l.id === targetUnit.labId);
    const dstLab = labs.find((l) => l.id === targetLabId);
    if (!srcLab || !dstLab) return;
    const now = new Date().toISOString();

    persistAppData((prev) => {
      const existingInTarget = prev.labUnits.filter(
        (u) => u.labId === targetLabId && u.deviceType === targetUnit.deviceType
      );
      const nextUnitNumber =
        existingInTarget.reduce((m, u) => Math.max(m, u.unitNumber), 0) + 1;
      const srcCountBefore = prev.labUnits.filter(
        (u) => u.labId === targetUnit.labId && u.deviceType === targetUnit.deviceType
      ).length;

      const nextUnits = prev.labUnits.map((u) =>
        u.id === unitId
          ? {
              ...u,
              labId: targetLabId,
              unitNumber: nextUnitNumber,
              notes: `${cleanReason} (Dipindah dari ${srcLab.shortName})`,
              updatedAt: now,
            }
          : u
      );

      const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Lab Komputer',
        itemId: targetUnit.id,
        itemCode: targetUnit.code,
        itemName: `${targetUnit.name} (${targetUnit.deviceType})`,
        transactionType: 'Mutasi Antar-Lokasi',
        location: srcLab.shortName,
        targetLocation: dstLab.shortName,
        previousQty: srcCountBefore,
        deltaQty: -1,
        finalQty: Math.max(0, srcCountBefore - 1),
        changeDate: dateStr,
        reason: `${cleanReason} (Dipindah ke ${dstLab.shortName})`,
        officer,
        createdAt: now,
      };

      return {
        ...prev,
        labUnits: nextUnits,
        labCounts: nextLabCounts,
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(
      `Perangkat ${targetUnit.code} dipindahkan dari ${srcLab.shortName} ke ${dstLab.shortName}.`,
      'success'
    );
  };

  const handleDeleteLabUnit = (payload: {
    unitId: string;
    dateStr: string;
    reason: string;
    officer: string;
  }) => {
    const { unitId, dateStr, reason, officer } = payload;
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan penghapusan perangkat wajib diisi.', 'error');
      return;
    }
    const targetUnit = appData.labUnits.find((u) => u.id === unitId);
    if (!targetUnit) return;
    const srcLab = labs.find((l) => l.id === targetUnit.labId);
    const now = new Date().toISOString();

    persistAppData((prev) => {
      const prevCount = prev.labUnits.filter(
        (u) => u.labId === targetUnit.labId && u.deviceType === targetUnit.deviceType
      ).length;
      const nextUnits = prev.labUnits.filter((u) => u.id !== unitId);
      const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);

      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Lab Komputer',
        itemId: targetUnit.id,
        itemCode: targetUnit.code,
        itemName: `${targetUnit.name} (${srcLab?.shortName || targetUnit.labId})`,
        transactionType: 'Penghapusan Unit',
        location: srcLab?.shortName || targetUnit.labId,
        previousQty: prevCount,
        deltaQty: -1,
        finalQty: Math.max(0, prevCount - 1),
        changeDate: dateStr,
        reason: cleanReason,
        officer,
        createdAt: now,
      };

      return {
        ...prev,
        labUnits: nextUnits,
        labCounts: nextLabCounts,
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(`Perangkat ${targetUnit.code} berhasil dihapus dari inventaris lab.`, 'info');
  };

  const handleDeleteInventoryLog = (logId: string) => {
    persistAppData((prev) => ({
      ...prev,
      inventoryLogs: prev.inventoryLogs.filter((l) => l.id !== logId),
    }));
    notify('Catatan log riwayat pengadaan berhasil dihapus.', 'info');
  };

  // School Inventory handlers
  const handleSaveSchoolItem = (
    itemData: Omit<SchoolInventoryItem, 'id' | 'code' | 'createdAt' | 'updatedAt' | 'createdBy'>,
    editingId?: string
  ) => {
    const officer = auth?.officerName || 'Petugas Labkom';
    const now = new Date().toISOString();
    const todayStr = getTodayISO();

    if (editingId) {
      const borrowed = getBorrowedQtyForItem(appData.itemLoans, editingId);
      if (itemData.qty < borrowed) {
        notify(
          `Jumlah barang tidak boleh kurang dari unit yang sedang dipinjam (${borrowed}).`,
          'error'
        );
        return;
      }
    }

    persistAppData((prev) => {
      if (editingId) {
        const existing = prev.schoolInventory.find((i) => i.id === editingId);
        if (!existing) return prev;
        const updatedItem: SchoolInventoryItem = {
          ...existing,
          ...itemData,
          updatedAt: now,
        };
        const conditionChanged = existing.condition !== itemData.condition;
        const qtyDelta = updatedItem.qty - existing.qty;
        const log: InventoryChangeLog = {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: existing.id,
          itemCode: existing.code,
          itemName: updatedItem.name,
          action: conditionChanged ? 'Perubahan Kondisi' : 'Edit',
          previousCondition: existing.condition,
          newCondition: itemData.condition,
          location: updatedItem.location,
          officer,
          notes: conditionChanged
            ? `Edit data & kondisi diubah dari ${existing.condition} menjadi ${itemData.condition}`
            : `Perubahan data aset (${updatedItem.qty} ${updatedItem.unit} · ${updatedItem.location})`,
          changedAt: now,
        };

        const nextQtyLogs = [...prev.quantityChangeLogs];
        if (qtyDelta !== 0) {
          nextQtyLogs.push({
            id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            targetScope: 'Inventaris Sekolah',
            itemId: existing.id,
            itemCode: existing.code,
            itemName: updatedItem.name,
            transactionType: 'Penyesuaian Langsung',
            location: updatedItem.location,
            previousQty: existing.qty,
            deltaQty: qtyDelta,
            finalQty: updatedItem.qty,
            changeDate: todayStr,
            reason: 'Pembaruan data melalui Form Edit Barang',
            officer,
            createdAt: now,
          });
        }

        return {
          ...prev,
          schoolInventory: prev.schoolInventory.map((i) => (i.id === editingId ? updatedItem : i)),
          inventoryHistory: [...prev.inventoryHistory, log],
          quantityChangeLogs: nextQtyLogs,
        };
      }

      const newCode = generateInventoryCode(prev.schoolInventory);
      const newItem: SchoolInventoryItem = {
        ...itemData,
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: newCode,
        createdAt: now,
        updatedAt: now,
        createdBy: officer,
      };
      const log: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: newItem.id,
        itemCode: newItem.code,
        itemName: newItem.name,
        action: 'Tambah',
        newCondition: newItem.condition,
        location: newItem.location,
        officer,
        notes: `Penambahan barang baru (${newItem.qty} ${newItem.unit}, dana ${newItem.fundingSource})`,
        changedAt: now,
      };
      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Inventaris Sekolah',
        itemId: newItem.id,
        itemCode: newItem.code,
        itemName: newItem.name,
        transactionType: 'Penambahan Barang',
        location: newItem.location,
        previousQty: 0,
        deltaQty: newItem.qty,
        finalQty: newItem.qty,
        changeDate: todayStr,
        reason: `Pendataan barang baru (${newItem.fundingSource})`,
        officer,
        createdAt: now,
      };
      return {
        ...prev,
        schoolInventory: [...prev.schoolInventory, newItem],
        inventoryHistory: [...prev.inventoryHistory, log],
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(
      editingId
        ? 'Data barang inventaris berhasil diperbarui.'
        : 'Barang baru berhasil ditambahkan ke Inventaris Sekolah.',
      'success'
    );
  };

  const handleDeleteSchoolItem = (itemId: string) => {
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, itemId);
    if (borrowed > 0) {
      notify(
        `Barang ini sedang dipinjam (${borrowed} unit) dan tidak dapat dihapus dari inventaris.`,
        'error'
      );
      return;
    }

    const officer = auth?.officerName || 'Petugas Labkom';
    const now = new Date().toISOString();
    const todayStr = getTodayISO();
    persistAppData((prev) => {
      const target = prev.schoolInventory.find((i) => i.id === itemId);
      if (!target) return prev;
      const log: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: target.id,
        itemCode: target.code,
        itemName: target.name,
        action: 'Hapus',
        previousCondition: target.condition,
        location: target.location,
        officer,
        notes: 'Barang dihapus dari daftar Inventaris Sekolah',
        changedAt: now,
      };
      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Inventaris Sekolah',
        itemId: target.id,
        itemCode: target.code,
        itemName: target.name,
        transactionType: 'Penghapusan Unit',
        location: target.location,
        previousQty: target.qty,
        deltaQty: -target.qty,
        finalQty: 0,
        changeDate: todayStr,
        reason: 'Penghapusan barang dari daftar Inventaris Sekolah',
        officer,
        createdAt: now,
      };
      return {
        ...prev,
        schoolInventory: prev.schoolInventory.filter((i) => i.id !== itemId),
        inventoryHistory: [...prev.inventoryHistory, log],
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });
    notify('Barang inventaris berhasil dihapus.', 'info');
  };

  const handleAdjustItemQty = (payload: {
    itemId: string;
    newQty: number;
    changeDate: string;
    reason: string;
    officer: string;
  }) => {
    const { itemId, newQty, changeDate, reason, officer } = payload;
    const target = appData.schoolInventory.find((i) => i.id === itemId);
    if (!target) return;
    if (!Number.isInteger(newQty) || newQty < 0) {
      notify('Jumlah barang tidak boleh bernilai negatif.', 'error');
      return;
    }
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, itemId);
    if (newQty < borrowed) {
      notify(
        `Jumlah tidak boleh kurang dari unit yang sedang dipinjam (${borrowed} ${target.unit}).`,
        'error'
      );
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan perubahan jumlah wajib diisi.', 'error');
      return;
    }
    const delta = newQty - target.qty;
    if (delta === 0) {
      notify('Jumlah barang tidak mengalami perubahan.', 'info');
      return;
    }

    const now = new Date().toISOString();
    persistAppData((prev) => {
      const current = prev.schoolInventory.find((i) => i.id === itemId);
      if (!current) return prev;
      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Inventaris Sekolah',
        itemId: current.id,
        itemCode: current.code,
        itemName: current.name,
        transactionType: 'Penyesuaian Langsung',
        location: current.location,
        previousQty: current.qty,
        deltaQty: newQty - current.qty,
        finalQty: newQty,
        changeDate,
        reason: cleanReason,
        officer,
        createdAt: now,
      };
      const histLog: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: current.id,
        itemCode: current.code,
        itemName: current.name,
        action: 'Edit',
        previousCondition: current.condition,
        newCondition: current.condition,
        location: current.location,
        officer,
        notes: `Edit jumlah langsung: ${current.qty} → ${newQty} ${current.unit}. Alasan: ${cleanReason}`,
        changedAt: now,
      };
      return {
        ...prev,
        schoolInventory: prev.schoolInventory.map((i) =>
          i.id === itemId ? { ...i, qty: newQty, updatedAt: now } : i
        ),
        inventoryHistory: [...prev.inventoryHistory, histLog],
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(
      `Jumlah ${target.name} diperbarui dari ${target.qty} menjadi ${newQty} ${target.unit}.`,
      'success'
    );
  };

  const handleItemTransaction = (payload: {
    itemId: string;
    transactionType: InventoryTransactionType;
    amount: number;
    targetLocation?: string;
    changeDate: string;
    reason: string;
    officer: string;
  }) => {
    const { itemId, transactionType, amount, targetLocation, changeDate, reason, officer } =
      payload;
    const target = appData.schoolInventory.find((i) => i.id === itemId);
    if (!target) return;
    if (!Number.isInteger(amount) || amount < 1) {
      notify('Jumlah perubahan minimal 1 unit.', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan perubahan transaksi wajib diisi.', 'error');
      return;
    }
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, itemId);
    const availableQty = Math.max(0, target.qty - borrowed);
    const isAddition =
      transactionType === 'Barang Masuk' || transactionType === 'Penambahan Barang';
    const isMutation = transactionType === 'Mutasi Antar-Lokasi';

    if (!isAddition && amount > availableQty) {
      notify(
        `Pengurangan melebihi stok tersedia (${availableQty} ${target.unit}; ${borrowed} sedang dipinjam).`,
        'error'
      );
      return;
    }

    if (isMutation && (!targetLocation || targetLocation === target.location)) {
      notify('Lokasi tujuan mutasi harus berbeda dari lokasi asal.', 'error');
      return;
    }

    const now = new Date().toISOString();
    persistAppData((prev) => {
      const source = prev.schoolInventory.find((i) => i.id === itemId);
      if (!source) return prev;
      const deltaQty = isAddition ? amount : -amount;
      const finalQty = Math.max(0, source.qty + deltaQty);

      let nextInventory = prev.schoolInventory.map((i) =>
        i.id === itemId ? { ...i, qty: finalQty, updatedAt: now } : i
      );

      if (isMutation && targetLocation) {
        const existingDest = nextInventory.find(
          (i) =>
            i.id !== source.id &&
            i.location === targetLocation &&
            i.name.toLowerCase() === source.name.toLowerCase() &&
            i.brand.toLowerCase() === source.brand.toLowerCase() &&
            i.model.toLowerCase() === source.model.toLowerCase() &&
            i.condition === source.condition
        );
        if (existingDest) {
          nextInventory = nextInventory.map((i) =>
            i.id === existingDest.id ? { ...i, qty: i.qty + amount, updatedAt: now } : i
          );
        } else {
          const newCode = generateInventoryCode(nextInventory);
          const movedItem: SchoolInventoryItem = {
            ...source,
            id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            code: newCode,
            qty: amount,
            location: targetLocation,
            notes: `${source.notes ? `${source.notes} · ` : ''}Mutasi dari ${source.location} (${cleanReason})`,
            createdAt: now,
            updatedAt: now,
            createdBy: officer,
          };
          nextInventory = [...nextInventory, movedItem];
        }
      }

      const qtyLog: InventoryQuantityChangeLog = {
        id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetScope: 'Inventaris Sekolah',
        itemId: source.id,
        itemCode: source.code,
        itemName: source.name,
        transactionType,
        location: source.location,
        targetLocation: isMutation ? targetLocation : undefined,
        previousQty: source.qty,
        deltaQty,
        finalQty,
        changeDate,
        reason: cleanReason,
        officer,
        createdAt: now,
      };

      const histLog: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: source.id,
        itemCode: source.code,
        itemName: source.name,
        action: 'Edit',
        previousCondition: source.condition,
        newCondition: source.condition,
        location:
          isMutation && targetLocation
            ? `${source.location} → ${targetLocation}`
            : source.location,
        officer,
        notes: `${transactionType} (${deltaQty > 0 ? `+${deltaQty}` : deltaQty} ${source.unit}) · ${cleanReason}`,
        changedAt: now,
      };

      return {
        ...prev,
        schoolInventory: nextInventory,
        inventoryHistory: [...prev.inventoryHistory, histLog],
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    });

    notify(
      isMutation
        ? `Mutasi ${amount} ${target.unit} ${target.name} ke ${targetLocation} berhasil dicatat.`
        : `Transaksi ${transactionType} untuk ${target.name} berhasil dicatat.`,
      'success'
    );
  };

  const handleUpdateItemCondition = (payload: {
    itemId: string;
    newCondition: AssetCondition;
    officer: string;
    notes: string;
    dateStr: string;
  }) => {
    persistAppData((prev) => {
      const target = prev.schoolInventory.find((i) => i.id === payload.itemId);
      if (!target) return prev;
      const changedAt = `${payload.dateStr}T${new Date().toTimeString().slice(0, 8)}`;
      const log: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: target.id,
        itemCode: target.code,
        itemName: target.name,
        action: 'Perubahan Kondisi',
        previousCondition: target.condition,
        newCondition: payload.newCondition,
        location: target.location,
        officer: payload.officer,
        notes: payload.notes || `Kondisi diperbarui menjadi ${payload.newCondition}`,
        changedAt,
      };
      return {
        ...prev,
        schoolInventory: prev.schoolInventory.map((i) =>
          i.id === target.id
            ? {
                ...i,
                condition: payload.newCondition,
                notes: payload.notes ? `${payload.notes}` : i.notes,
                updatedAt: new Date().toISOString(),
              }
            : i
        ),
        inventoryHistory: [...prev.inventoryHistory, log],
      };
    });
    notify('Kondisi barang & riwayat pemeriksaan berhasil diperbarui.', 'success');
  };

  // Item Loans handlers
  const handleCreateItemLoan = (
    payload: Omit<ItemLoan, 'id' | 'transactionNo' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    persistAppData((prev) => {
      const txNo = generateLoanTransactionNo(prev.itemLoans);
      const loan: ItemLoan = {
        ...payload,
        id: `iloan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        transactionNo: txNo,
        createdAt: now,
        updatedAt: now,
      };
      const item = prev.schoolInventory.find((i) => i.id === payload.itemId);
      const log: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: payload.itemId,
        itemCode: payload.itemCode,
        itemName: payload.itemName,
        action: 'Peminjaman',
        location: item?.location || '-',
        officer: payload.servedBy,
        notes: `Dipinjam oleh ${payload.borrowerName} (${payload.qty} unit) · ${txNo}`,
        changedAt: now,
      };
      return {
        ...prev,
        itemLoans: [...prev.itemLoans, loan],
        inventoryHistory: [...prev.inventoryHistory, log],
      };
    });
    notify(`Transaksi peminjaman barang untuk ${payload.borrowerName} berhasil dicatat.`, 'success');
  };

  const handleUpdateItemLoanStatus = (loanId: string, status: ItemLoanStatus) => {
    persistAppData((prev) => ({
      ...prev,
      itemLoans: prev.itemLoans.map((l) =>
        l.id === loanId ? { ...l, status, updatedAt: new Date().toISOString() } : l
      ),
    }));
    notify(`Status peminjaman diperbarui menjadi "${status}".`, 'info');
  };

  const handleReturnItemLoan = (payload: {
    loanId: string;
    actualReturnDate: string;
    conditionAfter: AssetCondition;
    damageNote: string;
    receivedBy: string;
    returnNotes: string;
  }) => {
    const now = new Date().toISOString();
    persistAppData((prev) => {
      const loan = prev.itemLoans.find((l) => l.id === payload.loanId);
      if (!loan) return prev;
      const updatedLoan: ItemLoan = {
        ...loan,
        actualReturnDate: payload.actualReturnDate,
        conditionAfter: payload.conditionAfter,
        damageNote: payload.damageNote,
        receivedBy: payload.receivedBy,
        returnNotes: payload.returnNotes,
        status: 'Sudah Dikembalikan',
        updatedAt: now,
      };

      const targetItem = prev.schoolInventory.find((i) => i.id === loan.itemId);
      const hasDamage = payload.conditionAfter !== 'Baik';

      const nextInventory = prev.schoolInventory.map((item) => {
        if (item.id !== loan.itemId) return item;
        if (!hasDamage) return item;
        return {
          ...item,
          condition: payload.conditionAfter,
          notes: payload.damageNote
            ? `${item.notes ? `${item.notes} | ` : ''}Catatan kembali: ${payload.damageNote}`
            : item.notes,
          updatedAt: now,
        };
      });

      const log: InventoryChangeLog = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: loan.itemId,
        itemCode: loan.itemCode,
        itemName: loan.itemName,
        action: hasDamage ? 'Perubahan Kondisi' : 'Pengembalian',
        previousCondition: targetItem?.condition || loan.conditionBefore,
        newCondition: payload.conditionAfter,
        location: targetItem?.location || '-',
        officer: payload.receivedBy,
        notes: `Dikembalikan oleh ${loan.borrowerName} (${loan.transactionNo})${
          payload.damageNote ? ` · Kerusakan: ${payload.damageNote}` : ''
        }`,
        changedAt: now,
      };

      return {
        ...prev,
        itemLoans: prev.itemLoans.map((l) => (l.id === loan.id ? updatedLoan : l)),
        schoolInventory: nextInventory,
        inventoryHistory: [...prev.inventoryHistory, log],
      };
    });

    notify(
      payload.conditionAfter === 'Baik'
        ? 'Barang berhasil dikembalikan dan stok tersedia bertambah kembali.'
        : `Barang dikembalikan. Kondisi aset otomatis diperbarui ke "${payload.conditionAfter}".`,
      'success'
    );
  };

  // Lab Loans handlers
  const handleCreateLabLoan = (
    payload: Omit<LabLoan, 'id' | 'bookingNo' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    persistAppData((prev) => {
      const bookingNo = generateLabBookingNo(prev.labLoans);
      const booking: LabLoan = {
        ...payload,
        id: `lloan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        bookingNo,
        createdAt: now,
        updatedAt: now,
      };
      return {
        ...prev,
        labLoans: [...prev.labLoans, booking],
      };
    });
    notify(`Peminjaman ${payload.labName} pada ${formatIndoDateFull(payload.useDate)} berhasil disimpan.`, 'success');
  };

  const handleUpdateLabLoanStatus = (bookingId: string, status: LabLoanStatus) => {
    persistAppData((prev) => ({
      ...prev,
      labLoans: prev.labLoans.map((b) =>
        b.id === bookingId ? { ...b, status, updatedAt: new Date().toISOString() } : b
      ),
    }));
    notify(`Status peminjaman lab diperbarui menjadi "${status}".`, 'info');
  };

  // Settings handlers
  const handleSaveLabConfig = (
    labId: LabId,
    updates: { name: string; count: number; status: LabAvailabilityStatus }
  ) => {
    const officer = auth?.officerName || 'Petugas Labkom';
    const now = new Date().toISOString();
    const todayStr = getTodayISO();

    persistAppData((prev) => {
      let nextUnits = [...prev.labUnits];
      const labPCs = nextUnits
        .filter((u) => u.labId === labId && u.deviceType === 'PC')
        .sort((a, b) => a.unitNumber - b.unitNumber);
      const prevCount = labPCs.length;
      const delta = updates.count - prevCount;
      const nextQtyLogs = [...prev.quantityChangeLogs];

      if (delta > 0) {
        let maxUnitNum = labPCs.reduce((max, u) => Math.max(max, u.unitNumber), 0);
        for (let i = 0; i < delta; i++) {
          maxUnitNum += 1;
          const code = generateLabUnitCode(labId, 'PC', nextUnits);
          nextUnits.push({
            id: `unit_${labId}_cfg_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            code,
            unitNumber: maxUnitNum,
            name: `Komputer PC ${String(maxUnitNum).padStart(2, '0')}`,
            deviceType: 'PC',
            labId,
            brand: 'Standar Sekolah',
            model: 'Workstation Desktop',
            specs: 'Paket PC Standar (CPU, Monitor, Mouse, Keyboard, Kabel)',
            condition: 'Baik',
            notes: 'Penyesuaian kapasitas melalui Pengaturan Laboratorium',
            createdAt: now,
            updatedAt: now,
          });
        }
      } else if (delta < 0) {
        const removeCount = Math.abs(delta);
        const idsToRemove = new Set(labPCs.slice(-removeCount).map((u) => u.id));
        nextUnits = nextUnits.filter((u) => !idsToRemove.has(u.id));
      }

      if (delta !== 0) {
        nextQtyLogs.push({
          id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          targetScope: 'Lab Komputer',
          itemId: labId,
          itemCode: `LAB${labId.replace('lab', '')}-PC`,
          itemName: `Komputer ${updates.name}`,
          transactionType: 'Penyesuaian Langsung',
          location: updates.name,
          previousQty: prevCount,
          deltaQty: delta,
          finalQty: updates.count,
          changeDate: todayStr,
          reason: 'Pembaruan kapasitas melalui Pengaturan Laboratorium',
          officer,
          createdAt: now,
        });
      }

      const nextCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);

      return {
        ...prev,
        labNames: { ...prev.labNames, [labId]: updates.name },
        labCounts: nextCounts,
        labStatuses: { ...prev.labStatuses, [labId]: updates.status },
        labUnits: nextUnits,
        quantityChangeLogs: nextQtyLogs,
      };
    });
    notify(`Konfigurasi ${updates.name} (${updates.count} PC · ${updates.status}) disimpan.`, 'success');
  };

  const handleAddCategory = (category: string) => {
    const trimmed = category.trim();
    if (!trimmed) return;
    if (appData.categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      notify(`Kategori "${trimmed}" sudah ada.`, 'info');
      return;
    }
    persistAppData((prev) => ({ ...prev, categories: [...prev.categories, trimmed] }));
    notify(`Kategori "${trimmed}" berhasil ditambahkan.`, 'success');
  };

  const handleDeleteCategory = (category: string) => {
    persistAppData((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c !== category),
    }));
    notify(`Kategori "${category}" dihapus.`, 'info');
  };

  const handleAddLocation = (location: string) => {
    const trimmed = location.trim();
    if (!trimmed) return;
    if (appData.locations.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      notify(`Lokasi "${trimmed}" sudah ada.`, 'info');
      return;
    }
    persistAppData((prev) => ({ ...prev, locations: [...prev.locations, trimmed] }));
    notify(`Lokasi "${trimmed}" berhasil ditambahkan.`, 'success');
  };

  const handleDeleteLocation = (location: string) => {
    persistAppData((prev) => ({
      ...prev,
      locations: prev.locations.filter((l) => l !== location),
    }));
    notify(`Lokasi "${location}" dihapus.`, 'info');
  };

  const handleUpdateSchoolSettings = (settings: SchoolSettings) => {
    persistAppData((prev) => ({ ...prev, schoolSettings: settings }));
    notify('Identitas sekolah & penandatangan laporan berhasil disimpan.', 'success');
  };

  const handleAddUser = (user: Omit<AppUserAccount, 'id'>) => {
    if (
      user.username === 'labkom' ||
      appData.userAccounts.some((u) => u.username.toLowerCase() === user.username.toLowerCase())
    ) {
      notify(`Username "${user.username}" sudah digunakan.`, 'error');
      return;
    }
    const newAccount: AppUserAccount = {
      ...user,
      id: `usr_${Date.now()}`,
    };
    persistAppData((prev) => ({
      ...prev,
      userAccounts: [...prev.userAccounts, newAccount],
    }));
    notify(`Akun "${newAccount.username}" (${newAccount.role}) berhasil ditambahkan.`, 'success');
  };

  const handleToggleUser = (userId: string) => {
    persistAppData((prev) => ({
      ...prev,
      userAccounts: prev.userAccounts.map((u) =>
        u.id === userId ? { ...u, active: !u.active } : u
      ),
    }));
    notify('Status aktif pengguna diperbarui.', 'info');
  };

  const handleDeleteUser = (userId: string) => {
    persistAppData((prev) => ({
      ...prev,
      userAccounts: prev.userAccounts.filter((u) => u.id !== userId),
    }));
    notify('Akun pengguna berhasil dihapus.', 'info');
  };

  // Backup, Seed & Reset
  const handleRestoreData = (incoming: Partial<AppData>): number => {
    const incomingSessions = incoming.sessions || {};
    const keys = Object.keys(incomingSessions);

    persistAppData((prev) => {
      const nextSessions = { ...prev.sessions, ...incomingSessions };
      const nextLabCounts = { ...prev.labCounts };

      if (incoming.labCounts && typeof incoming.labCounts === 'object') {
        (Object.keys(incoming.labCounts) as LabId[]).forEach((labId) => {
          const val = Number(incoming.labCounts?.[labId]);
          if (Number.isFinite(val) && val >= 0) {
            nextLabCounts[labId] = val;
          }
        });
      }

      const mergeById = <T extends { id: string }>(current: T[], added?: T[]) => {
        if (!Array.isArray(added)) return current;
        const existingIds = new Set(current.map((x) => x.id));
        const merged = [...current];
        added.forEach((item) => {
          if (item && !existingIds.has(item.id)) merged.push(item);
        });
        return merged;
      };

      const mergeStrings = (current: string[], added?: string[]) => {
        if (!Array.isArray(added)) return current;
        const set = new Set([...current, ...added]);
        return Array.from(set);
      };

      const nextUnits =
        Array.isArray(incoming.labUnits) && incoming.labUnits.length > 0
          ? mergeById(prev.labUnits, incoming.labUnits)
          : prev.labUnits;

      const computedCounts =
        Array.isArray(incoming.labUnits) && incoming.labUnits.length > 0
          ? computeLabCountsFromUnits(nextUnits, nextLabCounts)
          : nextLabCounts;

      return {
        sessions: nextSessions,
        labCounts: computedCounts,
        labStatuses: { ...prev.labStatuses, ...(incoming.labStatuses || {}) },
        labNames: { ...prev.labNames, ...(incoming.labNames || {}) },
        labUnits: nextUnits,
        inventoryLogs: mergeById(prev.inventoryLogs, incoming.inventoryLogs),
        schoolInventory: mergeById(prev.schoolInventory, incoming.schoolInventory),
        inventoryHistory: mergeById(prev.inventoryHistory, incoming.inventoryHistory),
        quantityChangeLogs: mergeById(prev.quantityChangeLogs, incoming.quantityChangeLogs),
        categories: mergeStrings(prev.categories, incoming.categories),
        locations: mergeStrings(prev.locations, incoming.locations),
        labDeviceTypes: mergeStrings(prev.labDeviceTypes, incoming.labDeviceTypes),
        itemLoans: mergeById(prev.itemLoans, incoming.itemLoans),
        labLoans: mergeById(prev.labLoans, incoming.labLoans),
        schoolSettings: incoming.schoolSettings
          ? { ...prev.schoolSettings, ...incoming.schoolSettings }
          : prev.schoolSettings,
        userAccounts: mergeById(prev.userAccounts, incoming.userAccounts),
      };
    });

    return keys.length;
  };

  const handleSeedDemoData = () => {
    const today = getTodayISO();
    const sem = detectSemester(today);
    const officer = auth?.officerName || 'Petugas Labkom';
    const year = new Date().getFullYear();
    const now = new Date().toISOString();

    persistAppData((prev) => {
      // 1. Seed 5 lab inspections linked to active labUnits
      const nextSessions = { ...prev.sessions };
      labs.forEach((lab, idx) => {
        const sess = createEmptyLabSession(today, sem, lab.id, labs, officer, prev.labUnits);
        sess.status = idx === 4 ? 'Sedang Diperiksa' : 'Selesai';
        sess.generalNotes = `Kondisi ruangan ${lab.shortName} rapi, kelistrikan stabil.`;
        sess.pcs = sess.pcs.map((pc) => ({
          ...pc,
          inspected: true,
          overallCondition: 'Baik',
        }));

        if (sess.pcs[0]) {
          sess.pcs[0].components.mouse = 'Rusak';
          sess.pcs[0].overallCondition = 'Rusak Berat';
          sess.pcs[0].note = 'Klik kiri mouse macet, perlu penggantian unit baru.';
        }
        if (sess.pcs[3] && lab.id !== 'lab5') {
          sess.pcs[3].components.vga = 'Perbaikan';
          sess.pcs[3].overallCondition = 'Rusak Ringan';
          sess.pcs[3].note = 'Tampilan monitor berkedip, kabel VGA sedang dicek.';
        }
        if (sess.pcs[6] && (lab.id === 'lab2' || lab.id === 'lab4')) {
          sess.pcs[6].components.keyboard = 'Tidak Ada / Hilang';
          sess.pcs[6].overallCondition = 'Rusak Berat';
          sess.pcs[6].note = 'Keyboard dipinjam sementara untuk ruang guru.';
        }
        if (sess.pcs[9] && lab.id === 'lab3') {
          sess.pcs[9].components.monitor = 'Dipindah';
          sess.pcs[9].overallCondition = 'Rusak Ringan';
          sess.pcs[9].note = 'Monitor dipindahkan ke meja operator lab.';
        }

        nextSessions[sess.sessionKey] = sess;
      });

      // 2. Seed school inventory sample items if not duplicated
      const demoItems: SchoolInventoryItem[] =
        prev.schoolInventory.length > 0
          ? prev.schoolInventory
          : [
              {
                id: 'demo_ast_1',
                code: `INV-KB-${year}-0001`,
                name: 'Proyektor Epson EB-X500',
                category: 'Proyektor',
                brand: 'Epson',
                model: 'EB-X500 XGA',
                serialNumber: 'EPS-2025-8812',
                qty: 4,
                unit: 'Unit',
                purchaseDate: `${year}-01-15`,
                fundingSource: 'Dana BOS',
                purchasePrice: 6500000,
                location: 'Ruang TU',
                condition: 'Baik',
                notes: 'Digunakan bergantian untuk pembelajaran kelas & rapat',
                createdAt: now,
                updatedAt: now,
                createdBy: officer,
              },
              {
                id: 'demo_ast_2',
                code: `INV-KB-${year}-0002`,
                name: 'Laptop ASUS ExpertBook B1',
                category: 'Laptop',
                brand: 'ASUS',
                model: 'B1402CBA i5',
                serialNumber: 'ASN-900124',
                qty: 6,
                unit: 'Unit',
                purchaseDate: `${year}-02-04`,
                fundingSource: 'Bantuan Pemerintah',
                purchasePrice: 9200000,
                location: 'Ruang Guru',
                condition: 'Baik',
                notes: 'Laptop operasional guru & uji kompetensi',
                createdAt: now,
                updatedAt: now,
                createdBy: officer,
              },
              {
                id: 'demo_ast_3',
                code: `INV-KB-${year}-0003`,
                name: 'Router MikroTik RB4011',
                category: 'Router dan perangkat jaringan',
                brand: 'MikroTik',
                model: 'RB4011iGS+RM',
                serialNumber: 'MTK-4011-77',
                qty: 3,
                unit: 'Unit',
                purchaseDate: `${year}-01-22`,
                fundingSource: 'Dana Komite',
                purchasePrice: 3400000,
                location: 'Lab Komputer 3',
                condition: 'Baik',
                notes: 'Core router jaringan antar lab TKJ',
                createdAt: now,
                updatedAt: now,
                createdBy: officer,
              },
              {
                id: 'demo_ast_4',
                code: `INV-KB-${year}-0004`,
                name: 'Printer Epson EcoTank L3210',
                category: 'Printer',
                brand: 'Epson',
                model: 'L3210',
                serialNumber: 'EPL-3210-44',
                qty: 2,
                unit: 'Unit',
                purchaseDate: `${year}-01-10`,
                fundingSource: 'Dana BOS',
                purchasePrice: 2450000,
                location: 'Ruang TU',
                condition: 'Rusak Ringan',
                notes: 'Roller penarik kertas perlu pembersihan berkala',
                createdAt: now,
                updatedAt: now,
                createdBy: officer,
              },
              {
                id: 'demo_ast_5',
                code: `INV-KB-${year}-0005`,
                name: 'UPS APC BX1100LI-MS',
                category: 'UPS',
                brand: 'APC',
                model: '1100VA',
                serialNumber: 'APC-1100-19',
                qty: 5,
                unit: 'Unit',
                purchaseDate: `${year}-02-10`,
                fundingSource: 'Dana BOS',
                purchasePrice: 1650000,
                location: 'Lab Komputer 4',
                condition: 'Dalam Perbaikan',
                notes: '1 baterai lemah sedang diganti teknisi',
                createdAt: now,
                updatedAt: now,
                createdBy: officer,
              },
            ];

      const demoHistory: InventoryChangeLog[] =
        prev.inventoryHistory.length > 0
          ? prev.inventoryHistory
          : demoItems.map((it, idx) => ({
              id: `demo_hist_${idx + 1}`,
              itemId: it.id,
              itemCode: it.code,
              itemName: it.name,
              action: 'Tambah',
              newCondition: it.condition,
              location: it.location,
              officer,
              notes: `Pendataan awal aset (${it.qty} ${it.unit})`,
              changedAt: now,
            }));

      const demoItemLoans: ItemLoan[] =
        prev.itemLoans.length > 0
          ? prev.itemLoans
          : [
              {
                id: 'demo_iloan_1',
                transactionNo: `PJM-BRG-${year}-0001`,
                borrowerName: 'Budi Santoso, S.Pd',
                borrowerIdNo: '198704122015031002',
                borrowerRole: 'Guru Produktif TKJ',
                itemId: demoItems[0].id,
                itemCode: demoItems[0].code,
                itemName: demoItems[0].name,
                qty: 1,
                borrowDate: today,
                plannedReturnDate: today,
                purpose: 'Presentasi Praktik Jaringan Dasar Kelas XI TKJ 1',
                conditionBefore: 'Baik',
                servedBy: officer,
                notes: 'Disertai kabel HDMI 5 meter dan tas proyektor',
                status: 'Dipinjam',
                createdAt: now,
                updatedAt: now,
              },
            ];

      const demoLabLoans: LabLoan[] =
        prev.labLoans.length > 0
          ? prev.labLoans
          : [
              {
                id: 'demo_lloan_1',
                bookingNo: `PJM-LAB-${year}-0001`,
                borrowerName: 'Siti Aminah, S.Kom',
                borrowerIdNo: '199006152019032004',
                borrowerRole: 'Guru RPL / Kelas XII RPL 1',
                labId: 'lab4',
                labName: prev.labNames.lab4 || 'Lab Komputer 4',
                useDate: today,
                startTime: '07:30',
                endTime: '09:30',
                participantCount: 28,
                subjectOrActivity: 'Pemrograman Web & Basis Data',
                purpose: 'Uji Coba Aplikasi Laravel & MySQL',
                approvedBy: officer,
                notes: 'Pastikan layanan XAMPP aktif di seluruh PC',
                status: 'Sedang Digunakan',
                createdAt: now,
                updatedAt: now,
              },
              {
                id: 'demo_lloan_2',
                bookingNo: `PJM-LAB-${year}-0002`,
                borrowerName: 'Ahmad Fauzi, S.T',
                borrowerIdNo: '198811202014021001',
                borrowerRole: 'Guru TKJ / Kelas XI TKJ 2',
                labId: 'lab3',
                labName: prev.labNames.lab3 || 'Lab Komputer 3',
                useDate: today,
                startTime: '10:00',
                endTime: '12:00',
                participantCount: 26,
                subjectOrActivity: 'Administrasi Infrastruktur Jaringan',
                purpose: 'Simulasi Routing Statis & VLAN',
                approvedBy: officer,
                notes: 'Menggunakan Cisco Packet Tracer',
                status: 'Sudah Dipesan',
                createdAt: now,
                updatedAt: now,
              },
            ];

      return {
        ...prev,
        sessions: nextSessions,
        schoolInventory: demoItems,
        inventoryHistory: demoHistory,
        itemLoans: demoItemLoans,
        labLoans: demoLabLoans,
      };
    });

    notify('Data contoh 5 lab, inventaris sekolah, dan peminjaman berhasil ditambahkan!', 'success');
  };

  const handleResetAllData = () => {
    persistAppData(() => ({
      sessions: {},
      labCounts: { ...DEFAULT_LAB_COUNTS },
      labStatuses: { ...DEFAULT_LAB_STATUSES },
      labNames: { ...DEFAULT_LAB_NAMES },
      labUnits: buildInitialLabUnits(DEFAULT_LAB_COUNTS),
      inventoryLogs: [],
      schoolInventory: [],
      inventoryHistory: [],
      quantityChangeLogs: [],
      categories: [...DEFAULT_CATEGORIES],
      locations: [...DEFAULT_LOCATIONS],
      labDeviceTypes: [...DEFAULT_LAB_DEVICE_TYPES],
      itemLoans: [],
      labLoans: [],
      schoolSettings: { ...DEFAULT_SCHOOL_SETTINGS },
      userAccounts: [...DEFAULT_USER_ACCOUNTS],
    }));
    notify('Seluruh database aplikasi telah direset ke kondisi awal.', 'info');
  };

  const openConfirmModal = (opts: Omit<ConfirmModalConfig, 'isOpen'>) => {
    setConfirmConfig({ ...opts, isOpen: true });
  };

  const handleSelectScannedCode = (code: string) => {
    const match = appData.schoolInventory.find(
      (i) => i.code.toLowerCase() === code.trim().toLowerCase()
    );
    if (match) {
      setQrModalItem(match);
      notify(`Menampilkan detail ${match.code} — ${match.name}`, 'success');
    } else {
      notify(`Kode inventaris "${code}" tidak ditemukan.`, 'error');
    }
  };

  const todayISO = getTodayISO();
  const activeMeta = VIEW_META[activeView];

  if (!auth) {
    return (
      <>
        <ToastContainer toasts={toasts} />
        <LoginView
          schoolName={appData.schoolSettings.schoolName}
          userAccounts={appData.userAccounts}
          firebaseReady={firebaseReady}
          googleLoading={googleLoading}
          pendingCloudEmail={pendingCloudEmail}
          onGoogleLogin={handleGoogleLogin}
          onSignOutCloud={handleSignOutCloud}
          onLoginSuccess={handleLoginSuccess}
        />
      </>
    );
  }

  return (
    <>
      <ToastContainer toasts={toasts} />
      <ConfirmModal
        config={confirmConfig}
        onClose={() => setConfirmConfig((prev) => ({ ...prev, isOpen: false }))}
      />
      <OfficerModal
        isOpen={officerModalOpen}
        currentName={auth.officerName}
        onClose={() => setOfficerModalOpen(false)}
        onSave={handleUpdateOfficer}
      />
      <PrintPreviewModal
        doc={previewState?.doc || null}
        schoolSettings={appData.schoolSettings}
        onClose={() => setPreviewState(null)}
        onConfirmPrint={(doc) => {
          setPreviewState(null);
          setPrintJob({ kind: 'universal', doc });
        }}
        onExportExcel={previewState?.onExcel}
      />
      <QRCodeModal
        item={qrModalItem}
        appData={appData}
        onClose={() => setQrModalItem(null)}
        onPrintLabel={(items) => {
          setQrModalItem(null);
          setPrintJob({ kind: 'qr-labels', items, officerName: auth.officerName });
        }}
        onSelectScannedCode={handleSelectScannedCode}
      />

      <div className="no-print min-h-screen flex flex-col lg:flex-row">
        <NavigationShell
          activeView={activeView}
          schoolName={appData.schoolSettings.schoolName}
          totalPCs={totalPCs}
          officerName={auth.officerName}
          userRole={auth.role}
          mobileMenuOpen={mobileMenuOpen}
          onToggleMobileMenu={setMobileMenuOpen}
          onNavigate={handleNavigate}
          onChangeOfficer={() => setOfficerModalOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-8">
          {/* Desktop Top Context Bar */}
          <div className="hidden lg:flex items-center justify-between bg-white border-b border-slate-200 px-8 py-4 sticky top-0 z-20 gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {(activeView !== 'dashboard' || viewHistory.length > 0) && (
                <button
                  type="button"
                  onClick={handleBack}
                  title={
                    viewHistory.length > 0
                      ? `Kembali ke ${VIEW_META[viewHistory[viewHistory.length - 1]].title}`
                      : 'Kembali ke Dashboard Utama'
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 text-xs font-semibold transition flex items-center gap-1.5 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Kembali</span>
                </button>
              )}
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 truncate">{activeMeta.title}</h2>
                <p className="text-xs text-slate-500 truncate">{activeMeta.subtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-800">
                  {formatIndoDateFull(todayISO)}
                </p>
                <p className="text-[11px] font-medium text-blue-700">
                  Semester {detectSemester(todayISO)} · Tahun Ajaran {new Date().getFullYear()}
                </p>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <button
                type="button"
                onClick={() => handleNavigate('inspection')}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Mulai Pemeriksaan</span>
              </button>
            </div>
          </div>

          {/* Mobile Back & Context Bar */}
          {(activeView !== 'dashboard' || viewHistory.length > 0) && (
            <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBack}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition flex items-center gap-1.5 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
              {activeView !== 'dashboard' && (
                <button
                  type="button"
                  onClick={() => handleNavigate('dashboard')}
                  className="px-2.5 py-1.5 rounded-xl text-blue-700 hover:bg-blue-50 text-xs font-semibold transition flex items-center gap-1 shrink-0"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </button>
              )}
            </div>
          )}

          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
            {auth.isCloudAuth && cloudConfigExists === false && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs sm:text-sm font-bold text-blue-950">
                    Akun Firebase Terhubung · Sinkronkan Data Awal ke Cloud
                  </p>
                  <p className="text-xs text-blue-800 mt-0.5">
                    Database cloud masih kosong. Unggah data inventaris awal agar langsung terbaca
                    secara real-time di perangkat lain.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cloudUploading}
                  onClick={() => void handleUploadLocalToCloud()}
                  className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>{cloudUploading ? 'Mengunggah...' : 'Sinkronkan ke Cloud'}</span>
                </button>
              </div>
            )}
            {activeView === 'dashboard' && (
              <DashboardView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onNavigate={handleNavigate}
                onOpenLabInspection={handleOpenLabInspection}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'inventory' && (
              <InventoryView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onAddInventory={handleAddInventory}
                onAdjustLabPCCount={handleAdjustLabPCCount}
                onUpdateLabUnit={handleUpdateLabUnit}
                onMoveLabUnit={handleMoveLabUnit}
                onDeleteLabUnit={handleDeleteLabUnit}
                onDeleteInventoryLog={handleDeleteInventoryLog}
                onNavigate={handleNavigate}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
                onConfirmAction={openConfirmModal}
              />
            )}

            {activeView === 'school-inventory' && (
              <SchoolInventoryView
                appData={appData}
                activeOfficer={auth.officerName}
                onSaveItem={handleSaveSchoolItem}
                onDeleteItem={handleDeleteSchoolItem}
                onAdjustItemQty={handleAdjustItemQty}
                onItemTransaction={handleItemTransaction}
                onAddCategory={handleAddCategory}
                onAddLocation={handleAddLocation}
                onOpenQRModal={(item) => setQrModalItem(item)}
                onPrintQRLabels={(items) =>
                  setPrintJob({ kind: 'qr-labels', items, officerName: auth.officerName })
                }
                onNavigate={handleNavigate}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
                onConfirmAction={openConfirmModal}
              />
            )}

            {activeView === 'inventory-history' && (
              <InventoryChangeHistoryView
                appData={appData}
                activeOfficer={auth.officerName}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'item-conditions' && (
              <ItemConditionsView
                appData={appData}
                activeOfficer={auth.officerName}
                onUpdateCondition={handleUpdateItemCondition}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'inspection' && (
              <InspectionView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                selectedLabId={inspLabId}
                selectedDate={inspDate}
                onChangeLabId={setInspLabId}
                onChangeDate={setInspDate}
                onSaveSession={handleSaveInspectionSession}
                onAddLabDevices={handleAddLabDevicesFromInspection}
                onReduceLabDevices={handleReduceLabDevicesFromInspection}
                onAdjustLabDeviceCount={handleAdjustLabDeviceCountFromInspection}
                onAddLabDeviceType={handleAddLabDeviceType}
                onUpdateLabUnitStatus={handleUpdateLabUnitStatus}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
                onConfirmAction={openConfirmModal}
              />
            )}

            {activeView === 'schedule' && (
              <ScheduleView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onOpenLabInspection={handleOpenLabInspection}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'item-loans' && (
              <ItemLoansView
                appData={appData}
                activeOfficer={auth.officerName}
                onCreateLoan={handleCreateItemLoan}
                onUpdateLoanStatus={handleUpdateItemLoanStatus}
                onReturnLoan={handleReturnItemLoan}
                onPrintBeritaAcara={(loan) =>
                  setPrintJob({
                    kind: 'berita-acara-item',
                    loan,
                    officerName: auth.officerName,
                  })
                }
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'lab-loans' && (
              <LabLoansView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onCreateLabLoan={handleCreateLabLoan}
                onUpdateLabLoanStatus={handleUpdateLabLoanStatus}
                onPrintBeritaAcara={(booking) =>
                  setPrintJob({
                    kind: 'berita-acara-lab',
                    booking,
                    officerName: auth.officerName,
                  })
                }
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'loan-history' && (
              <LoanHistoryView
                appData={appData}
                activeOfficer={auth.officerName}
                onPrintItemBeritaAcara={(loan) =>
                  setPrintJob({
                    kind: 'berita-acara-item',
                    loan,
                    officerName: auth.officerName,
                  })
                }
                onPrintLabBeritaAcara={(booking) =>
                  setPrintJob({
                    kind: 'berita-acara-lab',
                    booking,
                    officerName: auth.officerName,
                  })
                }
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {(activeView === 'report-inventory' ||
              activeView === 'report-item-loans' ||
              activeView === 'report-lab-loans') && (
              <DedicatedReportsView
                mode={activeView}
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'reports' && (
              <ReportsView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onOpenSession={(sess) => handleOpenLabInspection(sess.labId, sess.date)}
                onPrintSession={(sess) =>
                  setPrintJob({
                    kind: 'inspection',
                    sessions: [sess],
                    isBlankChecklist: false,
                    officerName: auth.officerName,
                  })
                }
                onDeleteSession={handleDeleteSession}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
                onConfirmAction={openConfirmModal}
              />
            )}

            {activeView === 'print-export' && (
              <PrintExportView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                onTriggerPrint={(sessions, isBlankChecklist) =>
                  setPrintJob({
                    kind: 'inspection',
                    sessions,
                    isBlankChecklist,
                    officerName: auth.officerName,
                  })
                }
                onNotify={notify}
              />
            )}

            {activeView === 'settings-labs' && (
              <SettingsLabsView
                labs={labs}
                onSaveLabConfig={handleSaveLabConfig}
                onNotify={notify}
              />
            )}

            {activeView === 'settings-categories' && (
              <SettingsListView
                kind="categories"
                items={appData.categories}
                onAdd={handleAddCategory}
                onDelete={handleDeleteCategory}
              />
            )}

            {activeView === 'settings-locations' && (
              <SettingsListView
                kind="locations"
                items={appData.locations}
                onAdd={handleAddLocation}
                onDelete={handleDeleteLocation}
              />
            )}

            {activeView === 'settings-app' && (
              <SettingsAppView
                appData={appData}
                isCloudAdmin={Boolean(cloudAccess?.authorized && cloudAccess.role === 'Admin')}
                staffInvites={staffInvites}
                onAddStaffInvite={async (email, fullName, role) => {
                  if (!firebaseUser) return;
                  await addStaffInvite({
                    email,
                    fullName,
                    role,
                    adminUid: firebaseUser.uid,
                  });
                  notify(`Email Google "${email}" berhasil diotorisasi (${role}).`, 'success');
                }}
                onToggleStaffInvite={async (inviteId, nextActive) => {
                  if (!firebaseUser) return;
                  await toggleStaffInvite(inviteId, nextActive, firebaseUser.uid);
                  notify('Status akses email Google diperbarui.', 'info');
                }}
                onDeleteStaffInvite={async (inviteId) => {
                  await deleteStaffInvite(inviteId);
                  notify('Undangan email Google dihapus.', 'info');
                }}
                onUpdateSchoolSettings={handleUpdateSchoolSettings}
                onAddUser={handleAddUser}
                onToggleUser={handleToggleUser}
                onDeleteUser={handleDeleteUser}
                onNavigateBackup={() => handleNavigate('backup')}
              />
            )}

            {activeView === 'backup' && (
              <BackupView
                appData={appData}
                onRestoreData={handleRestoreData}
                onSeedDemoData={handleSeedDemoData}
                onResetAllData={handleResetAllData}
                onNotify={notify}
                onConfirmAction={openConfirmModal}
              />
            )}
          </div>
        </main>
      </div>

      <PrintArea job={printJob} schoolSettings={appData.schoolSettings} />
    </>
  );
}
