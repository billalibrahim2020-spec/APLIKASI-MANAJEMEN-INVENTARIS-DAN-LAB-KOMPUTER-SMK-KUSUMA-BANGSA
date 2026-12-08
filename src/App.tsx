import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Home,
  Loader2,
  PlusCircle,
} from 'lucide-react';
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
import { AdminSuggestionsView } from './components/AdminSuggestionsView';
import { PrintArea, PrintJob } from './components/PrintArea';
import { PrintExportView } from './components/PrintExportView';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { PublicSuggestionView } from './components/PublicSuggestionView';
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
  MIGRATION_DONE_KEY,
  STORAGE_KEY,
  VIEW_META,
} from './constants';
import {
  addStaffInvite,
  checkGoogleRedirectResult,
  CloudStaffAccess,
  createUsernameStaffAccount,
  deleteStaffAccount,
  deleteStaffInvite,
  resolveAndRegisterStaffAccess,
  signInWithGooglePopup,
  signInWithUsernamePassword,
  signOutFirebase,
  subscribeStaffAccounts,
  subscribeStaffInvites,
  toggleStaffAccount,
  toggleStaffInvite,
} from './firebase/authService';
import { auth as firebaseAuth } from './firebase/config';
import { getFirebaseErrorMessage } from './firebase/errors';
import {
  computeUnmigratedLocalSummary,
  createEmptySyncTracker,
  mergeLocalDataIntoFirestore,
  RemoteSyncTracker,
  subscribeToCloudDatabase,
  syncAppDataDiffToFirestore,
  UnmigratedLocalSummary,
  uploadFullDatabaseToFirestore,
} from './firebase/firestoreSync';
import {
  subscribeUserSuggestions,
  syncPublicLabCatalog,
} from './firebase/suggestionsService';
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
  StaffAccountRecord,
  StaffInviteRecord,
  ToastItem,
  UniversalPrintDocument,
  UserRole,
  UserSuggestionReport,
  ViewId,
} from './types';
import { detectSemester, formatIndoDateFull, getTodayISO } from './utils/dateUtils';
import {
  buildUnifiedSchoolInventory,
  isLabUnitArchived,
  mapCategoryToLabDeviceType,
  mapLabDeviceTypeToCategory,
  mapLabIdToLocationName,
  mapLocationNameToLabId,
  reconcileLabUnitsWithCounts,
  syncLabUnitsFromInspectionSession,
} from './utils/inventoryIntegration';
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
  readLegacyLocalDatabase,
  saveAuth,
  saveDatabase,
} from './utils/labDataUtils';

export default function App() {
  const [auth, setAuth] = useState<AuthSession | null>(() => loadAuth());
  const [unauthMode, setUnauthMode] = useState<'saran-pengguna' | 'login'>(() => {
    if (typeof window === 'undefined') return 'saran-pengguna';
    const params = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname.toLowerCase();
    if (
      params.has('login') ||
      params.has('admin') ||
      params.has('qr') ||
      pathname.endsWith('/admin') ||
      pathname.endsWith('/login')
    ) {
      return 'login';
    }
    return 'saran-pengguna';
  });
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
  const [pendingCloudReason, setPendingCloudReason] = useState<
    'not_verified' | 'not_invited' | 'inactive' | null
  >(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [cloudConfigExists, setCloudConfigExists] = useState<boolean | null>(null);
  const [cloudSyncReady, setCloudSyncReady] = useState(false);
  const [cloudListenerError, setCloudListenerError] = useState<string | null>(null);
  const [cloudUploading, setCloudUploading] = useState(false);
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [migrationDismissed, setMigrationDismissed] = useState(false);
  const [cloudSaveState, setCloudSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);
  const [staffInvites, setStaffInvites] = useState<StaffInviteRecord[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccountRecord[]>([]);
  const [userSuggestions, setUserSuggestions] = useState<UserSuggestionReport[]>([]);
  const suggestionsLoadedRef = useRef(false);
  const knownSuggestionIdsRef = useRef<Set<string>>(new Set());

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
  const cloudConfiguredLabCountsRef = useRef<Record<LabId, number> | null>(null);
  const rawCloudLabUnitsRef = useRef<LabDeviceUnit[] | null>(null);
  const autoBackfillKeyRef = useRef<string | null>(null);
  const pendingOfficerOverrideRef = useRef<string | null>(null);
  const syncTrackerRef = useRef<RemoteSyncTracker>(createEmptySyncTracker());
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const inFlightWritesRef = useRef(0);
  const savedResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preCloudLocalDataRef = useRef<AppData | null>(null);
  const preCloudLoadedRef = useRef(false);
  if (!preCloudLoadedRef.current) {
    preCloudLoadedRef.current = true;
    try {
      if (typeof window !== 'undefined' && localStorage.getItem(MIGRATION_DONE_KEY) !== 'true') {
        preCloudLocalDataRef.current = readLegacyLocalDatabase();
      }
    } catch {
      preCloudLocalDataRef.current = null;
    }
  }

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
    }, 3600);
  }, []);

  const beginCloudWrite = useCallback(() => {
    inFlightWritesRef.current += 1;
    if (savedResetTimerRef.current) {
      clearTimeout(savedResetTimerRef.current);
      savedResetTimerRef.current = null;
    }
    setCloudSaveState('saving');
    setCloudSaveError(null);
  }, []);

  const finishCloudWrite = useCallback((errorMsg?: string) => {
    inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
    if (errorMsg) {
      setCloudSaveState('error');
      setCloudSaveError(errorMsg);
      return;
    }
    if (inFlightWritesRef.current === 0) {
      setCloudSaveState('saved');
      setCloudSaveError(null);
      if (savedResetTimerRef.current) clearTimeout(savedResetTimerRef.current);
      savedResetTimerRef.current = setTimeout(() => {
        setCloudSaveState((curr) => (curr === 'saved' ? 'idle' : curr));
      }, 3600);
    }
  }, []);

  const persistAppData = useCallback(
    (
      updater: (prev: AppData) => AppData,
      options?: {
        successMessage?: string;
        successType?: 'success' | 'info';
      }
    ): Promise<boolean> => {
      if (authRef.current?.role === 'Viewer') {
        notify('Akun dengan hak akses Viewer hanya dapat melihat data.', 'error');
        return Promise.resolve(false);
      }

      const executeWrite = async (): Promise<boolean> => {
        const prev = appDataRef.current;
        const next = updater(prev);
        if (next === prev) {
          return true;
        }

        if (authRef.current?.isCloudAuth) {
          const activeCloudUser = firebaseUserRef.current;
          const activeAccess = cloudAccessRef.current;
          if (!activeCloudUser || !activeAccess?.authorized) {
            const msg =
              'Koneksi akun Google Firebase belum siap. Silakan muat ulang atau login ulang.';
            setCloudSaveState('error');
            setCloudSaveError(msg);
            notify(msg, 'error');
            return false;
          }

          beginCloudWrite();
          try {
            await syncAppDataDiffToFirestore(
              prev,
              next,
              activeCloudUser.uid,
              syncTrackerRef.current
            );
            appDataRef.current = next;
            setAppData(next);
            setCloudConfigExists(true);
            cloudConfigExistsRef.current = true;
            if (!preCloudLocalDataRef.current) {
              saveDatabase(next);
            }
            finishCloudWrite();
            if (options?.successMessage) {
              notify(options.successMessage, options.successType || 'success');
            }
            return true;
          } catch (err) {
            console.error('Sinkronisasi Firestore gagal:', err);
            const friendly = getFirebaseErrorMessage(err);
            finishCloudWrite(friendly);
            notify(`Gagal menyimpan ke Firebase: ${friendly}`, 'error');
            return false;
          }
        }

        // Mode Offline Sementara (hanya browser ini)
        appDataRef.current = next;
        setAppData(next);
        const ok = saveDatabase(next);
        if (!ok) {
          notify('Gagal menyimpan ke penyimpanan browser. Memori mungkin penuh.', 'error');
          return false;
        }
        if (options?.successMessage) {
          notify(options.successMessage, options.successType || 'success');
        }
        return true;
      };

      const queued = writeQueueRef.current.then(executeWrite, executeWrite);
      writeQueueRef.current = queued.then(
        () => undefined,
        () => undefined
      );
      return queued;
    },
    [beginCloudWrite, finishCloudWrite, notify]
  );

  // Firebase Auth listener & redirect completion
  useEffect(() => {
    void checkGoogleRedirectResult().catch((err) => {
      const msg = getFirebaseErrorMessage(err);
      setAuthError(msg);
      notify(msg, 'error');
    });

    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudAccess(null);
        setPendingCloudEmail(null);
        setPendingCloudReason(null);
        setCloudConfigExists(null);
        setCloudSyncReady(false);
        setCloudListenerError(null);
        setStaffInvites([]);
        setStaffAccounts([]);
        cloudConfiguredLabCountsRef.current = null;
        rawCloudLabUnitsRef.current = null;
        autoBackfillKeyRef.current = null;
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
        setAuthError(null);
        if (access.authorized) {
          setPendingCloudEmail(null);
          setPendingCloudReason(null);
          const resolvedOfficer =
            pendingOfficerOverrideRef.current ||
            (authRef.current?.isCloudAuth ? authRef.current.officerName : undefined) ||
            access.displayName;
          pendingOfficerOverrideRef.current = null;
          const session: AuthSession = {
            loggedIn: true,
            username: access.username || access.email,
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
          setPendingCloudEmail(access.username || access.email || user.email || 'Akun');
          setPendingCloudReason(access.reason || 'not_invited');
          setAuth((prev) => {
            if (prev?.isCloudAuth) {
              clearAuth();
              return null;
            }
            return prev;
          });
        }
      } catch (err) {
        console.error('Gagal memverifikasi akses Firebase:', err);
        setCloudAccess(null);
        setAuthError(getFirebaseErrorMessage(err));
      } finally {
        setFirebaseReady(true);
      }
    });
    return unsub;
  }, [notify]);

  const activeCloudUid = firebaseUser?.uid || null;
  const activeCloudAuthorized = Boolean(cloudAccess?.authorized);
  const activeCloudRole = cloudAccess?.role || null;

  // Real-time Firestore database listeners (single subscription per authenticated session)
  useEffect(() => {
    if (!firebaseReady || !activeCloudUid || !activeCloudAuthorized || !auth?.isCloudAuth) {
      return;
    }

    setCloudSyncReady(false);
    setCloudListenerError(null);
    cloudConfiguredLabCountsRef.current = null;
    rawCloudLabUnitsRef.current = null;
    autoBackfillKeyRef.current = null;

    const applyRemoteUpdate = (mutator: (prev: AppData) => AppData) => {
      setAppData((prev) => {
        const next = mutator(prev);
        appDataRef.current = next;
        // Preserve legacy localStorage snapshot until migration check finishes
        if (!preCloudLocalDataRef.current || migrationDismissed) {
          saveDatabase(next);
        }
        return next;
      });
    };

    const unsubscribe = subscribeToCloudDatabase(activeCloudUid, syncTrackerRef.current, {
      onConfigSnapshot: (exists, partial) => {
        setCloudConfigExists(exists);
        cloudConfigExistsRef.current = exists;
        if (exists && partial?.labCounts) {
          cloudConfiguredLabCountsRef.current = { ...partial.labCounts };
        } else if (!exists) {
          cloudConfiguredLabCountsRef.current = null;
        }
        if (exists && partial) {
          applyRemoteUpdate((prev) => {
            const targetCounts = partial.labCounts || prev.labCounts;
            const rawUnits = rawCloudLabUnitsRef.current;
            if (rawUnits !== null) {
              const reconciled = reconcileLabUnitsWithCounts(
                rawUnits,
                targetCounts,
                prev.inventoryLogs,
                prev.quantityChangeLogs,
                prev.inventoryHistory
              );
              return {
                ...prev,
                ...partial,
                labUnits: reconciled,
                labCounts: computeLabCountsFromUnits(reconciled, targetCounts),
              };
            }
            return {
              ...prev,
              ...partial,
            };
          });
        }
      },
      onLabUnitsSnapshot: (units) => {
        rawCloudLabUnitsRef.current = units;
        applyRemoteUpdate((prev) => {
          const refCounts = cloudConfiguredLabCountsRef.current || prev.labCounts;
          const reconciled = reconcileLabUnitsWithCounts(
            units,
            refCounts,
            prev.inventoryLogs,
            prev.quantityChangeLogs,
            prev.inventoryHistory
          );
          return {
            ...prev,
            labUnits: reconciled,
            labCounts:
              reconciled.length > 0 || cloudConfigExistsRef.current
                ? computeLabCountsFromUnits(reconciled, refCounts)
                : prev.labCounts,
          };
        });
      },
      onSessionsSnapshot: (sessions) => {
        applyRemoteUpdate((prev) => ({ ...prev, sessions }));
      },
      onSchoolInventorySnapshot: (schoolInventory) => {
        applyRemoteUpdate((prev) => ({ ...prev, schoolInventory }));
      },
      onInventoryLogsSnapshot: (inventoryLogs) => {
        applyRemoteUpdate((prev) => {
          if (rawCloudLabUnitsRef.current !== null) {
            const refCounts = cloudConfiguredLabCountsRef.current || prev.labCounts;
            const reconciled = reconcileLabUnitsWithCounts(
              rawCloudLabUnitsRef.current,
              refCounts,
              inventoryLogs,
              prev.quantityChangeLogs,
              prev.inventoryHistory
            );
            if (reconciled.length > prev.labUnits.length) {
              return {
                ...prev,
                inventoryLogs,
                labUnits: reconciled,
                labCounts: computeLabCountsFromUnits(reconciled, refCounts),
              };
            }
          }
          return { ...prev, inventoryLogs };
        });
      },
      onInventoryHistorySnapshot: (inventoryHistory) => {
        applyRemoteUpdate((prev) => ({ ...prev, inventoryHistory }));
      },
      onQuantityChangeLogsSnapshot: (quantityChangeLogs) => {
        applyRemoteUpdate((prev) => ({ ...prev, quantityChangeLogs }));
      },
      onItemLoansSnapshot: (itemLoans) => {
        applyRemoteUpdate((prev) => ({ ...prev, itemLoans }));
      },
      onLabLoansSnapshot: (labLoans) => {
        applyRemoteUpdate((prev) => ({ ...prev, labLoans }));
      },
      onSyncReady: () => {
        setCloudSyncReady(true);
        setCloudListenerError(null);
      },
      onListenerError: (err, path) => {
        const friendly = getFirebaseErrorMessage(err);
        setCloudListenerError(`Gagal sinkronisasi real-time (${path}): ${friendly}`);
        setCloudSyncReady(true);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [firebaseReady, activeCloudUid, activeCloudAuthorized, auth?.isCloudAuth]);

  // One-time cloud backfill if app_config/main or legacy inventory_logs exist while lab_units in Firestore is missing baseline unit docs
  useEffect(() => {
    if (
      !auth?.isCloudAuth ||
      !cloudSyncReady ||
      cloudConfigExists !== true ||
      auth.role === 'Viewer' ||
      !activeCloudUid ||
      !activeCloudAuthorized
    ) {
      return;
    }

    const rawUnits = rawCloudLabUnitsRef.current;
    if (rawUnits === null) return;

    const trackedCount = syncTrackerRef.current.labUnits.size;
    const refCounts = cloudConfiguredLabCountsRef.current || appData.labCounts;
    const reconciled = reconcileLabUnitsWithCounts(
      rawUnits,
      refCounts,
      appData.inventoryLogs,
      appData.quantityChangeLogs,
      appData.inventoryHistory
    );
    const hasUntrackedReconciled = reconciled.some((u) => !syncTrackerRef.current.labUnits.has(u.id));

    if (!hasUntrackedReconciled || reconciled.length <= trackedCount) {
      return;
    }

    const backfillKey = `${activeCloudUid}:${trackedCount}:${reconciled.length}`;
    if (autoBackfillKeyRef.current === backfillKey) return;
    autoBackfillKeyRef.current = backfillKey;

    void persistAppData((prev) => {
      const latestRaw = rawCloudLabUnitsRef.current || [];
      const latestCounts = cloudConfiguredLabCountsRef.current || prev.labCounts;
      const latestReconciled = reconcileLabUnitsWithCounts(
        latestRaw,
        latestCounts,
        prev.inventoryLogs,
        prev.quantityChangeLogs,
        prev.inventoryHistory
      );
      const needsSync = latestReconciled.some((u) => !syncTrackerRef.current.labUnits.has(u.id));
      if (!needsSync) return prev;
      return {
        ...prev,
        labUnits: latestReconciled,
        labCounts: computeLabCountsFromUnits(latestReconciled, latestCounts),
      };
    });
  }, [
    auth?.isCloudAuth,
    auth?.role,
    cloudSyncReady,
    cloudConfigExists,
    activeCloudUid,
    activeCloudAuthorized,
    appData.labUnits.length,
    appData.inventoryLogs.length,
    appData.quantityChangeLogs.length,
    appData.inventoryHistory.length,
    persistAppData,
  ]);

  // Same-browser cross-tab storage fallback only for Offline Mode Lokal
  useEffect(() => {
    if (!auth || auth.isCloudAuth) return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const reloaded = loadDatabase();
        appDataRef.current = reloaded;
        setAppData(reloaded);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [auth]);

  // Admin listeners for staff_invites and staff_accounts
  useEffect(() => {
    if (!firebaseReady || !activeCloudUid || !activeCloudAuthorized || activeCloudRole !== 'Admin') {
      return;
    }
    const unsubInvites = subscribeStaffInvites(
      (list) => {
        setStaffInvites(list);
      },
      (err) => {
        notify(`Gagal memuat daftar akun Google terotorisasi: ${getFirebaseErrorMessage(err)}`, 'error');
      }
    );
    const unsubAccounts = subscribeStaffAccounts(
      (list) => {
        setStaffAccounts(list);
      },
      (err) => {
        notify(`Gagal memuat daftar akun pengguna: ${getFirebaseErrorMessage(err)}`, 'error');
      }
    );
    return () => {
      unsubInvites();
      unsubAccounts();
    };
  }, [firebaseReady, activeCloudUid, activeCloudAuthorized, activeCloudRole, notify]);

  // Admin realtime listener for Saran Pengguna
  useEffect(() => {
    if (
      !firebaseReady ||
      !activeCloudUid ||
      !activeCloudAuthorized ||
      activeCloudRole !== 'Admin' ||
      !auth?.isCloudAuth
    ) {
      suggestionsLoadedRef.current = false;
      knownSuggestionIdsRef.current = new Set();
      setUserSuggestions([]);
      return;
    }

    const unsubSuggestions = subscribeUserSuggestions(
      (list) => {
        if (suggestionsLoadedRef.current) {
          const newlyWaiting = list.filter(
            (r) =>
              !knownSuggestionIdsRef.current.has(r.id) &&
              r.status === 'Menunggu Pemeriksaan'
          );
          if (newlyWaiting.length === 1) {
            const r = newlyWaiting[0];
            notify(
              `Laporan Saran Pengguna baru dari ${r.namaPengguna} (${r.laboratorium}).`,
              'info'
            );
          } else if (newlyWaiting.length > 1) {
            notify(
              `${newlyWaiting.length} laporan Saran Pengguna baru masuk.`,
              'info'
            );
          }
        }
        suggestionsLoadedRef.current = true;
        knownSuggestionIdsRef.current = new Set(list.map((r) => r.id));
        setUserSuggestions(list);
      },
      (err) => {
        notify(`Gagal memuat Saran Pengguna: ${getFirebaseErrorMessage(err)}`, 'error');
      }
    );

    return () => {
      unsubSuggestions();
    };
  }, [firebaseReady, activeCloudUid, activeCloudAuthorized, activeCloudRole, auth?.isCloudAuth, notify]);

  // Keep non-sensitive public lab device catalog synced for teacher/student dropdown
  useEffect(() => {
    if (
      !auth?.isCloudAuth ||
      !cloudSyncReady ||
      auth.role === 'Viewer' ||
      !activeCloudUid ||
      !activeCloudAuthorized
    ) {
      return;
    }
    void syncPublicLabCatalog(
      appData.schoolSettings.schoolName,
      appData.labUnits,
      appData.labCounts,
      activeCloudUid
    );
  }, [
    auth?.isCloudAuth,
    auth?.role,
    cloudSyncReady,
    activeCloudUid,
    activeCloudAuthorized,
    appData.schoolSettings.schoolName,
    appData.labUnits,
    appData.labCounts,
  ]);

  // Handle ?qr=<CODE> deep link lookup after login
  useEffect(() => {
    if (!auth) return;
    const params = new URLSearchParams(window.location.search);
    const qrCode = params.get('qr');
    if (!qrCode) return;
    const unified = buildUnifiedSchoolInventory(appData, labs, { includeArchived: true });
    const match = unified.find((i) => i.code.toLowerCase() === qrCode.trim().toLowerCase());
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
  }, [auth, appData, labs, notify]);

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

  const handleUsernameLogin = async (
    username: string,
    password: string,
    officerNameOverride?: string
  ) => {
    setUsernameLoading(true);
    setAuthError(null);
    pendingOfficerOverrideRef.current = officerNameOverride || null;
    try {
      await signInWithUsernamePassword(username, password);
    } catch (err) {
      pendingOfficerOverrideRef.current = null;
      const friendly = getFirebaseErrorMessage(err);
      setAuthError(friendly);
      notify(friendly, 'error');
    } finally {
      setUsernameLoading(false);
    }
  };

  const handleGoogleLogin = async (officerNameOverride?: string) => {
    setGoogleLoading(true);
    setAuthError(null);
    pendingOfficerOverrideRef.current = officerNameOverride || null;
    try {
      await signInWithGooglePopup();
    } catch (err) {
      pendingOfficerOverrideRef.current = null;
      const rawMsg = err instanceof Error ? err.message : '';
      if (!rawMsg.includes('popup-closed-by-user') && !rawMsg.includes('cancelled-popup-request')) {
        const friendly = getFirebaseErrorMessage(err);
        setAuthError(friendly);
        notify(friendly, 'error');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignOutCloud = async () => {
    try {
      await signOutFirebase();
      setPendingCloudEmail(null);
      setPendingCloudReason(null);
      setAuthError(null);
      clearAuth();
      setAuth(null);
    } catch {
      notify('Gagal keluar dari sesi autentikasi.', 'error');
    }
  };

  const unmigratedSummary: UnmigratedLocalSummary | null = useMemo(() => {
    if (
      !auth?.isCloudAuth ||
      !cloudSyncReady ||
      cloudConfigExists !== true ||
      migrationDismissed ||
      !preCloudLocalDataRef.current
    ) {
      return null;
    }
    return computeUnmigratedLocalSummary(preCloudLocalDataRef.current, appData);
  }, [auth?.isCloudAuth, cloudSyncReady, cloudConfigExists, migrationDismissed, appData]);

  useEffect(() => {
    if (
      auth?.isCloudAuth &&
      cloudSyncReady &&
      cloudConfigExists === true &&
      unmigratedSummary &&
      unmigratedSummary.total === 0
    ) {
      try {
        localStorage.setItem(MIGRATION_DONE_KEY, 'true');
      } catch {
        // ignore storage write errors
      }
      preCloudLocalDataRef.current = null;
      saveDatabase(appDataRef.current);
    }
  }, [auth?.isCloudAuth, cloudSyncReady, cloudConfigExists, unmigratedSummary]);

  const handleUploadLocalToCloud = async () => {
    if (!firebaseUser || !cloudAccess?.authorized) return;
    setCloudUploading(true);
    beginCloudWrite();
    try {
      await uploadFullDatabaseToFirestore(
        appDataRef.current,
        firebaseUser.uid,
        syncTrackerRef.current
      );
      setCloudConfigExists(true);
      cloudConfigExistsRef.current = true;
      try {
        localStorage.setItem(MIGRATION_DONE_KEY, 'true');
      } catch {
        // ignore
      }
      preCloudLocalDataRef.current = null;
      saveDatabase(appDataRef.current);
      finishCloudWrite();
      notify('Data awal & inventaris lokal berhasil disinkronkan ke Firebase!', 'success');
    } catch (err) {
      console.error('Upload cloud gagal:', err);
      const friendly = getFirebaseErrorMessage(err);
      finishCloudWrite(friendly);
      notify(`Gagal menyinkronkan ke Firebase: ${friendly}`, 'error');
    } finally {
      setCloudUploading(false);
    }
  };

  const handleMigrateLocalToCloud = async () => {
    if (!firebaseUser || !cloudAccess?.authorized || !preCloudLocalDataRef.current) return;
    setMigratingLegacy(true);
    beginCloudWrite();
    try {
      const { mergedData, migratedCount } = await mergeLocalDataIntoFirestore(
        preCloudLocalDataRef.current,
        appDataRef.current,
        firebaseUser.uid,
        syncTrackerRef.current
      );
      appDataRef.current = mergedData;
      setAppData(mergedData);
      try {
        localStorage.setItem(MIGRATION_DONE_KEY, 'true');
      } catch {
        // ignore
      }
      preCloudLocalDataRef.current = null;
      saveDatabase(mergedData);
      finishCloudWrite();
      notify(
        migratedCount > 0
          ? `${migratedCount} data lokal lama berhasil dimigrasikan ke Firebase!`
          : 'Seluruh data lokal sudah tersinkron di Firebase.',
        'success'
      );
    } catch (err) {
      console.error('Migrasi data ke Firebase gagal:', err);
      const friendly = getFirebaseErrorMessage(err);
      finishCloudWrite(friendly);
      notify(`Gagal memigrasikan data lama: ${friendly}`, 'error');
    } finally {
      setMigratingLegacy(false);
    }
  };

  const handleDismissMigration = () => {
    try {
      localStorage.setItem(MIGRATION_DONE_KEY, 'true');
    } catch {
      // ignore
    }
    preCloudLocalDataRef.current = null;
    setMigrationDismissed(true);
    saveDatabase(appDataRef.current);
    notify('Migrasi data lokal diabaikan. Menggunakan database Firebase aktif.', 'info');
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
        ? 'Anda akan keluar dari akun dan menghentikan sinkronisasi real-time di perangkat ini. Seluruh data di Firebase tetap tersimpan aman.'
        : 'Seluruh data inventaris, pemeriksaan, dan peminjaman tersimpan aman. Anda perlu login kembali untuk masuk.',
      confirmText: 'Ya, Keluar',
      isDanger: true,
      onConfirm: () => {
        const wasCloud = Boolean(auth?.isCloudAuth || firebaseUser);
        clearAuth();
        setAuth(null);
        setUnauthMode('login');
        setViewHistory([]);
        setActiveView('dashboard');
        if (wasCloud) {
          void signOutFirebase();
        }
      },
    });
  };

  const handleNavigate = (view: ViewId) => {
    if (view === 'saran-pengguna' && authRef.current?.role !== 'Admin') {
      notify('Menu Saran Pengguna hanya dapat diakses oleh Admin.', 'error');
      return;
    }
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

  const handleSaveInspectionSession = (session: InspectionSession): Promise<boolean> => {
    const now = new Date().toISOString();
    return persistAppData((prev) => {
      const clonedSession: InspectionSession = JSON.parse(JSON.stringify(session));
      const { nextUnits, conditionLogs } = syncLabUnitsFromInspectionSession(
        prev.labUnits,
        clonedSession,
        labs,
        now
      );
      const nextCounts =
        nextUnits !== prev.labUnits
          ? computeLabCountsFromUnits(nextUnits, prev.labCounts)
          : prev.labCounts;

      return {
        ...prev,
        sessions: {
          ...prev.sessions,
          [clonedSession.sessionKey]: clonedSession,
        },
        labUnits: nextUnits,
        labCounts: nextCounts,
        inventoryHistory:
          conditionLogs.length > 0
            ? [...prev.inventoryHistory, ...conditionLogs]
            : prev.inventoryHistory,
      };
    });
  };

  const handleDeleteSession = (sessionKey: string) => {
    void persistAppData(
      (prev) => {
        const nextSessions = { ...prev.sessions };
        delete nextSessions[sessionKey];
        return { ...prev, sessions: nextSessions };
      },
      { successMessage: 'Riwayat pemeriksaan berhasil dihapus.', successType: 'info' }
    );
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
          purchaseDate: dateStr,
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

      const histLogs: InventoryChangeLog[] = createdUnits.map((u, idx) => ({
        id: `hist_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: u.id,
        itemCode: u.code,
        itemName: u.name,
        action: 'Tambah',
        newCondition: u.condition,
        location: lab.shortName,
        officer,
        notes: `Penambahan unit lab (${u.deviceType}) · ${cleanReason}`,
        changedAt: now,
      }));

      return {
        ...prev,
        labCounts: nextLabCounts,
        labUnits: nextUnits,
        inventoryLogs: [...prev.inventoryLogs, newLog],
        inventoryHistory: [...prev.inventoryHistory, ...histLogs],
        quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
      };
    },
    {
      successMessage: `Berhasil menambahkan ${qty} unit ${deviceType} ke ${lab.shortName}.`,
      successType: 'success',
    });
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
            purchaseDate: dateStr,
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
    },
    {
      successMessage: `Jumlah komputer ${lab.shortName} diperbarui dari ${currentCount} menjadi ${targetCount} unit.`,
      successType: 'success',
    });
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
    },
    {
      successMessage: `${qty} unit ${deviceType} di ${lab.shortName} ditandai "${targetStatus}". Riwayat pemeriksaan terdahulu tetap tersimpan sebagai arsip.`,
      successType: 'success',
    });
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
    persistAppData(
      (prev) => ({
        ...prev,
        labDeviceTypes: [...prev.labDeviceTypes, trimmed],
      }),
      {
        successMessage: `Jenis perangkat "${trimmed}" berhasil ditambahkan ke daftar lab.`,
        successType: 'success',
      }
    );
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

    void persistAppData(
      (prev) => {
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
      },
      {
        successMessage: `Status ${target.code} diperbarui menjadi "${status}".`,
        successType: 'info',
      }
    );
  };

  const handleUpdateLabUnit = (updatedUnit: LabDeviceUnit) => {
    const officer = auth?.officerName || 'Petugas Labkom';
    const now = new Date().toISOString();
    void persistAppData(
      (prev) => {
        const previous = prev.labUnits.find((u) => u.id === updatedUnit.id);
        const nextUnits = prev.labUnits.map((u) =>
          u.id === updatedUnit.id ? { ...updatedUnit, updatedAt: now } : u
        );
        const nextCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
        const nextHistory = [...prev.inventoryHistory];
        if (previous) {
          const condChanged = previous.condition !== updatedUnit.condition;
          nextHistory.push({
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: updatedUnit.id,
            itemCode: updatedUnit.code,
            itemName: updatedUnit.name,
            action: condChanged ? 'Perubahan Kondisi' : 'Edit',
            previousCondition: previous.condition,
            newCondition: updatedUnit.condition,
            location: mapLabIdToLocationName(updatedUnit.labId, labs),
            officer,
            notes: condChanged
              ? `Kondisi diperbarui dari ${previous.condition} menjadi ${updatedUnit.condition}`
              : `Perubahan identitas perangkat lab (${updatedUnit.name})`,
            changedAt: now,
          });
        }
        return {
          ...prev,
          labUnits: nextUnits,
          labCounts: nextCounts,
          inventoryHistory: nextHistory,
        };
      },
      {
        successMessage: `Identitas perangkat ${updatedUnit.code} berhasil diperbarui.`,
        successType: 'success',
      }
    );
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
    },
    {
      successMessage: `Perangkat ${targetUnit.code} dipindahkan dari ${srcLab.shortName} ke ${dstLab.shortName}.`,
      successType: 'success',
    });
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
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, unitId);
    if (borrowed > 0) {
      notify(
        `Perangkat ${targetUnit.code} sedang dipinjam (${borrowed} unit) dan tidak dapat dinonaktifkan.`,
        'error'
      );
      return;
    }
    const srcLab = labs.find((l) => l.id === targetUnit.labId);
    const now = new Date().toISOString();

    void persistAppData(
      (prev) => {
        const prevCount = prev.labUnits.filter(
          (u) =>
            u.labId === targetUnit.labId &&
            u.deviceType === targetUnit.deviceType &&
            !isLabUnitArchived(u)
        ).length;
        const nextUnits = prev.labUnits.map((u) =>
          u.id === unitId
            ? {
                ...u,
                unitStatus: 'Dihapus dari inventaris' as LabDeviceStatus,
                notes: `${cleanReason} (Diarsipkan dari inventaris aktif)`,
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

        const histLog: InventoryChangeLog = {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: targetUnit.id,
          itemCode: targetUnit.code,
          itemName: targetUnit.name,
          action: 'Hapus',
          previousCondition: targetUnit.condition,
          location: srcLab?.shortName || targetUnit.labId,
          officer,
          notes: `Perangkat diarsipkan / dikeluarkan dari inventaris aktif · ${cleanReason}`,
          changedAt: now,
        };

        return {
          ...prev,
          labUnits: nextUnits,
          labCounts: nextLabCounts,
          inventoryHistory: [...prev.inventoryHistory, histLog],
          quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
        };
      },
      {
        successMessage: `Perangkat ${targetUnit.code} diarsipkan dari inventaris aktif (riwayat tetap tersimpan).`,
        successType: 'info',
      }
    );
  };

  const handleDeleteInventoryLog = (logId: string) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        inventoryLogs: prev.inventoryLogs.filter((l) => l.id !== logId),
      }),
      { successMessage: 'Catatan log riwayat pengadaan berhasil dihapus.', successType: 'info' }
    );
  };

  // School Inventory handlers (Bidirectional sync with Lab Komputer units)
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
        const existingLabUnit = prev.labUnits.find((u) => u.id === editingId);
        if (existingLabUnit) {
          const prevLoc = mapLabIdToLocationName(existingLabUnit.labId, labs);
          const mappedLabId = mapLocationNameToLabId(itemData.location, labs);
          const nextDeviceType = mapCategoryToLabDeviceType(
            itemData.category,
            existingLabUnit.deviceType
          );
          const movedOutsideLab = mappedLabId === null;
          const nextLabId = mappedLabId || existingLabUnit.labId;
          const nextUnitStatus: LabDeviceStatus = movedOutsideLab
            ? 'Dipindahkan'
            : existingLabUnit.unitStatus === 'Dipindahkan'
              ? 'Aktif'
              : existingLabUnit.unitStatus || 'Aktif';

          const updatedUnit: LabDeviceUnit = {
            ...existingLabUnit,
            name: itemData.name,
            deviceType: nextDeviceType,
            labId: nextLabId,
            brand: itemData.brand,
            model: itemData.model,
            serialNumber: itemData.serialNumber,
            purchaseDate: itemData.purchaseDate || existingLabUnit.purchaseDate,
            condition: itemData.condition,
            unitStatus: nextUnitStatus,
            notes: movedOutsideLab
              ? `${itemData.notes ? `${itemData.notes} · ` : ''}Dipindahkan ke ${itemData.location}`
              : itemData.notes,
            updatedAt: now,
          };

          const nextUnits = prev.labUnits.map((u) => (u.id === editingId ? updatedUnit : u));
          const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
          const conditionChanged = existingLabUnit.condition !== itemData.condition;
          const log: InventoryChangeLog = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: existingLabUnit.id,
            itemCode: existingLabUnit.code,
            itemName: updatedUnit.name,
            action: conditionChanged ? 'Perubahan Kondisi' : 'Edit',
            previousCondition: existingLabUnit.condition,
            newCondition: itemData.condition,
            location:
              prevLoc !== itemData.location
                ? `${prevLoc} → ${itemData.location}`
                : itemData.location,
            officer,
            notes: conditionChanged
              ? `Edit via Inventaris Sekolah & kondisi diubah: ${existingLabUnit.condition} → ${itemData.condition}`
              : `Pembaruan data unit lab via Inventaris Sekolah (${itemData.location})`,
            changedAt: now,
          };

          return {
            ...prev,
            labUnits: nextUnits,
            labCounts: nextLabCounts,
            inventoryHistory: [...prev.inventoryHistory, log],
          };
        }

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
    },
    {
      successMessage: editingId
        ? 'Data barang inventaris berhasil diperbarui.'
        : 'Barang baru berhasil ditambahkan ke Inventaris Sekolah.',
      successType: 'success',
    });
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
    void persistAppData(
      (prev) => {
        const labTarget = prev.labUnits.find((u) => u.id === itemId);
        if (labTarget) {
          const srcLoc = mapLabIdToLocationName(labTarget.labId, labs);
          const prevCount = prev.labUnits.filter(
            (u) =>
              u.labId === labTarget.labId &&
              u.deviceType === labTarget.deviceType &&
              !isLabUnitArchived(u)
          ).length;
          const nextUnits = prev.labUnits.filter((u) => u.id !== itemId);
          const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);
          const log: InventoryChangeLog = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: labTarget.id,
            itemCode: labTarget.code,
            itemName: labTarget.name,
            action: 'Hapus',
            previousCondition: labTarget.condition,
            location: srcLoc,
            officer,
            notes: 'Unit lab dihapus permanen melalui Inventaris Sekolah',
            changedAt: now,
          };
          const qtyLog: InventoryQuantityChangeLog = {
            id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            targetScope: 'Lab Komputer',
            itemId: labTarget.id,
            itemCode: labTarget.code,
            itemName: `${labTarget.name} (${srcLoc})`,
            transactionType: 'Penghapusan Unit',
            location: srcLoc,
            previousQty: prevCount,
            deltaQty: -1,
            finalQty: Math.max(0, prevCount - 1),
            changeDate: todayStr,
            reason: 'Dihapus permanen dari daftar Inventaris Sekolah',
            officer,
            createdAt: now,
          };
          return {
            ...prev,
            labUnits: nextUnits,
            labCounts: nextLabCounts,
            inventoryHistory: [...prev.inventoryHistory, log],
            quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
          };
        }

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
          notes: 'Barang dihapus permanen dari daftar Inventaris Sekolah',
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
          reason: 'Barang dihapus permanen dari daftar Inventaris Sekolah',
          officer,
          createdAt: now,
        };
        return {
          ...prev,
          schoolInventory: prev.schoolInventory.filter((i) => i.id !== itemId),
          inventoryHistory: [...prev.inventoryHistory, log],
          quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
        };
      },
      {
        successMessage: 'Barang berhasil dihapus permanen dan tidak akan ditampilkan lagi.',
        successType: 'info',
      }
    );
  };

  const handleDeleteMultipleSchoolItems = (itemIds: string[]) => {
    const uniqueIds = Array.from(new Set(itemIds));
    if (uniqueIds.length === 0) return;

    const deletableIds = uniqueIds.filter(
      (id) => getBorrowedQtyForItem(appData.itemLoans, id) === 0
    );
    const blockedCount = uniqueIds.length - deletableIds.length;
    if (deletableIds.length === 0) {
      notify('Semua barang yang dipilih sedang dipinjam dan tidak dapat dihapus.', 'error');
      return;
    }

    const deleteSet = new Set(deletableIds);
    const officer = auth?.officerName || 'Petugas Labkom';
    const now = new Date().toISOString();
    const todayStr = getTodayISO();

    void persistAppData(
      (prev) => {
        const addedHist: InventoryChangeLog[] = [];
        const addedQtyLogs: InventoryQuantityChangeLog[] = [];

        const removedLabUnits = prev.labUnits.filter((u) => deleteSet.has(u.id));
        const removedSchoolItems = prev.schoolInventory.filter((i) => deleteSet.has(i.id));

        if (removedLabUnits.length === 0 && removedSchoolItems.length === 0) {
          return prev;
        }

        const nextUnits = prev.labUnits.filter((u) => !deleteSet.has(u.id));
        const nextSchoolInv = prev.schoolInventory.filter((i) => !deleteSet.has(i.id));
        const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);

        removedLabUnits.forEach((labTarget, idx) => {
          const srcLoc = mapLabIdToLocationName(labTarget.labId, labs);
          addedHist.push({
            id: `hist_${Date.now()}_ml_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: labTarget.id,
            itemCode: labTarget.code,
            itemName: labTarget.name,
            action: 'Hapus',
            previousCondition: labTarget.condition,
            location: srcLoc,
            officer,
            notes: 'Unit lab dihapus permanen (hapus massal) melalui Inventaris Sekolah',
            changedAt: now,
          });
          addedQtyLogs.push({
            id: `qlog_${Date.now()}_ml_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            targetScope: 'Lab Komputer',
            itemId: labTarget.id,
            itemCode: labTarget.code,
            itemName: `${labTarget.name} (${srcLoc})`,
            transactionType: 'Penghapusan Unit',
            location: srcLoc,
            previousQty: 1,
            deltaQty: -1,
            finalQty: 0,
            changeDate: todayStr,
            reason: 'Dihapus permanen (hapus massal) dari daftar Inventaris Sekolah',
            officer,
            createdAt: now,
          });
        });

        removedSchoolItems.forEach((target, idx) => {
          addedHist.push({
            id: `hist_${Date.now()}_ms_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: target.id,
            itemCode: target.code,
            itemName: target.name,
            action: 'Hapus',
            previousCondition: target.condition,
            location: target.location,
            officer,
            notes: 'Barang dihapus permanen (hapus massal) dari daftar Inventaris Sekolah',
            changedAt: now,
          });
          addedQtyLogs.push({
            id: `qlog_${Date.now()}_ms_${idx}_${Math.random().toString(36).slice(2, 6)}`,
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
            reason: 'Dihapus permanen (hapus massal) dari daftar Inventaris Sekolah',
            officer,
            createdAt: now,
          });
        });

        return {
          ...prev,
          labUnits: nextUnits,
          labCounts: nextLabCounts,
          schoolInventory: nextSchoolInv,
          inventoryHistory: [...prev.inventoryHistory, ...addedHist],
          quantityChangeLogs: [...prev.quantityChangeLogs, ...addedQtyLogs],
        };
      },
      {
        successMessage:
          blockedCount > 0
            ? `${deletableIds.length} barang dihapus permanen (${blockedCount} dilewati karena sedang dipinjam).`
            : `${deletableIds.length} barang terpilih berhasil dihapus permanen dan tidak akan ditampilkan lagi.`,
        successType: 'info',
      }
    );
  };


  const handleAdjustItemQty = (payload: {
    itemId: string;
    newQty: number;
    changeDate: string;
    reason: string;
    officer: string;
  }) => {
    const { itemId, newQty, changeDate, reason, officer } = payload;
    const labUnitTarget = appData.labUnits.find((u) => u.id === itemId);
    const schoolTarget = appData.schoolInventory.find((i) => i.id === itemId);
    if (!labUnitTarget && !schoolTarget) return;

    if (!Number.isInteger(newQty) || newQty < 0) {
      notify('Jumlah barang tidak boleh bernilai negatif.', 'error');
      return;
    }
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, itemId);
    if (newQty < borrowed) {
      notify(
        `Jumlah tidak boleh kurang dari unit yang sedang dipinjam (${borrowed} unit).`,
        'error'
      );
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan perubahan jumlah wajib diisi.', 'error');
      return;
    }

    const now = new Date().toISOString();

    if (labUnitTarget) {
      const currentUnitQty = isLabUnitArchived(labUnitTarget) ? 0 : 1;
      if (newQty === currentUnitQty) {
        notify('Jumlah unit tidak mengalami perubahan.', 'info');
        return;
      }
      const labLoc = mapLabIdToLocationName(labUnitTarget.labId, labs);

      persistAppData(
        (prev) => {
          const currentUnit = prev.labUnits.find((u) => u.id === itemId);
          if (!currentUnit) return prev;

          let nextUnits = [...prev.labUnits];
          const prevSameTypeCount = nextUnits.filter(
            (u) =>
              u.labId === currentUnit.labId &&
              u.deviceType === currentUnit.deviceType &&
              !isLabUnitArchived(u)
          ).length;

          if (newQty === 0) {
            nextUnits = nextUnits.map((u) =>
              u.id === itemId
                ? {
                    ...u,
                    unitStatus: 'Dihapus dari inventaris' as LabDeviceStatus,
                    notes: `${cleanReason} (Diarsipkan via Edit Jumlah)`,
                    updatedAt: now,
                  }
                : u
            );
          } else {
            if (isLabUnitArchived(currentUnit)) {
              nextUnits = nextUnits.map((u) =>
                u.id === itemId
                  ? { ...u, unitStatus: 'Aktif' as LabDeviceStatus, updatedAt: now }
                  : u
              );
            }
            const extraNeeded = isLabUnitArchived(currentUnit) ? newQty - 1 : newQty - 1;
            let maxUnitNum = nextUnits
              .filter(
                (u) => u.labId === currentUnit.labId && u.deviceType === currentUnit.deviceType
              )
              .reduce((max, u) => Math.max(max, u.unitNumber), 0);

            for (let i = 0; i < extraNeeded; i++) {
              maxUnitNum += 1;
              const code = generateLabUnitCode(
                currentUnit.labId,
                currentUnit.deviceType,
                nextUnits
              );
              const unitLabel =
                currentUnit.deviceType === 'PC'
                  ? `Komputer PC ${String(maxUnitNum).padStart(2, '0')}`
                  : `${currentUnit.deviceType} ${String(maxUnitNum).padStart(2, '0')}`;
              nextUnits.push({
                id: `unit_${currentUnit.labId}_dup_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
                code,
                unitNumber: maxUnitNum,
                name: unitLabel,
                deviceType: currentUnit.deviceType,
                labId: currentUnit.labId,
                brand: currentUnit.brand,
                model: currentUnit.model,
                specs: currentUnit.specs,
                condition: 'Baik',
                unitStatus: 'Aktif',
                purchaseDate: changeDate,
                notes: cleanReason,
                createdAt: now,
                updatedAt: now,
              });
            }
          }

          const nextSameTypeCount = nextUnits.filter(
            (u) =>
              u.labId === currentUnit.labId &&
              u.deviceType === currentUnit.deviceType &&
              !isLabUnitArchived(u)
          ).length;
          const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);

          const qtyLog: InventoryQuantityChangeLog = {
            id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            targetScope: 'Lab Komputer',
            itemId: currentUnit.id,
            itemCode: currentUnit.code,
            itemName: currentUnit.name,
            transactionType: 'Penyesuaian Langsung',
            location: labLoc,
            previousQty: prevSameTypeCount,
            deltaQty: nextSameTypeCount - prevSameTypeCount,
            finalQty: nextSameTypeCount,
            changeDate,
            reason: cleanReason,
            officer,
            createdAt: now,
          };

          const histLog: InventoryChangeLog = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: currentUnit.id,
            itemCode: currentUnit.code,
            itemName: currentUnit.name,
            action: newQty === 0 ? 'Hapus' : 'Edit',
            previousCondition: currentUnit.condition,
            newCondition: currentUnit.condition,
            location: labLoc,
            officer,
            notes:
              newQty === 0
                ? `Unit diarsipkan melalui Inventaris Sekolah. Alasan: ${cleanReason}`
                : `Penambahan ${newQty - 1} unit sejenis di ${labLoc}. Alasan: ${cleanReason}`,
            changedAt: now,
          };

          return {
            ...prev,
            labUnits: nextUnits,
            labCounts: nextLabCounts,
            inventoryHistory: [...prev.inventoryHistory, histLog],
            quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
          };
        },
        {
          successMessage:
            newQty === 0
              ? `Unit ${labUnitTarget.code} diarsipkan dari ${labLoc}.`
              : `Jumlah unit ${labUnitTarget.deviceType} di ${labLoc} diperbarui (+${newQty - currentUnitQty} unit baru).`,
          successType: 'success',
        }
      );
      return;
    }

    if (!schoolTarget) return;
    const delta = newQty - schoolTarget.qty;
    if (delta === 0) {
      notify('Jumlah barang tidak mengalami perubahan.', 'info');
      return;
    }

    persistAppData(
      (prev) => {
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
      },
      {
        successMessage: `Jumlah ${schoolTarget.name} diperbarui dari ${schoolTarget.qty} menjadi ${newQty} ${schoolTarget.unit}.`,
        successType: 'success',
      }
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
    const labUnitTarget = appData.labUnits.find((u) => u.id === itemId);
    const schoolTarget = appData.schoolInventory.find((i) => i.id === itemId);
    if (!labUnitTarget && !schoolTarget) return;

    if (!Number.isInteger(amount) || amount < 1) {
      notify('Jumlah perubahan minimal 1 unit.', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      notify('Alasan perubahan transaksi wajib diisi.', 'error');
      return;
    }

    const isAddition =
      transactionType === 'Barang Masuk' || transactionType === 'Penambahan Barang';
    const isMutation = transactionType === 'Mutasi Antar-Lokasi';
    const now = new Date().toISOString();

    if (labUnitTarget) {
      const unitLoc = mapLabIdToLocationName(labUnitTarget.labId, labs);
      const borrowed = getBorrowedQtyForItem(appData.itemLoans, itemId);
      const unitActive =
        !isLabUnitArchived(labUnitTarget) &&
        labUnitTarget.condition !== 'Tidak Dapat Digunakan' &&
        labUnitTarget.condition !== 'Dalam Perbaikan';
      const availableQty = unitActive ? Math.max(0, 1 - borrowed) : 0;

      if (!isAddition && amount > availableQty) {
        notify(
          `Unit lab ${labUnitTarget.code} hanya memiliki stok tersedia ${availableQty} unit.`,
          'error'
        );
        return;
      }
      if (isMutation && (!targetLocation || targetLocation === unitLoc)) {
        notify('Lokasi tujuan mutasi harus berbeda dari lokasi asal.', 'error');
        return;
      }

      persistAppData(
        (prev) => {
          const srcUnit = prev.labUnits.find((u) => u.id === itemId);
          if (!srcUnit) return prev;
          let nextUnits = [...prev.labUnits];
          let nextSchoolInv = [...prev.schoolInventory];
          const prevSameType = nextUnits.filter(
            (u) =>
              u.labId === srcUnit.labId &&
              u.deviceType === srcUnit.deviceType &&
              !isLabUnitArchived(u)
          ).length;

          if (isAddition) {
            let maxUnitNum = nextUnits
              .filter((u) => u.labId === srcUnit.labId && u.deviceType === srcUnit.deviceType)
              .reduce((max, u) => Math.max(max, u.unitNumber), 0);
            for (let i = 0; i < amount; i++) {
              maxUnitNum += 1;
              const code = generateLabUnitCode(srcUnit.labId, srcUnit.deviceType, nextUnits);
              const unitLabel =
                srcUnit.deviceType === 'PC'
                  ? `Komputer PC ${String(maxUnitNum).padStart(2, '0')}`
                  : `${srcUnit.deviceType} ${String(maxUnitNum).padStart(2, '0')}`;
              nextUnits.push({
                id: `unit_${srcUnit.labId}_tx_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
                code,
                unitNumber: maxUnitNum,
                name: unitLabel,
                deviceType: srcUnit.deviceType,
                labId: srcUnit.labId,
                brand: srcUnit.brand,
                model: srcUnit.model,
                specs: srcUnit.specs,
                condition: 'Baik',
                unitStatus: 'Aktif',
                purchaseDate: changeDate,
                notes: cleanReason,
                createdAt: now,
                updatedAt: now,
              });
            }
          } else if (isMutation && targetLocation) {
            const dstLabId = mapLocationNameToLabId(targetLocation, labs);
            if (dstLabId) {
              const nextUnitNum =
                nextUnits
                  .filter((u) => u.labId === dstLabId && u.deviceType === srcUnit.deviceType)
                  .reduce((m, u) => Math.max(m, u.unitNumber), 0) + 1;
              nextUnits = nextUnits.map((u) =>
                u.id === itemId
                  ? {
                      ...u,
                      labId: dstLabId,
                      unitNumber: nextUnitNum,
                      notes: `${cleanReason} (Mutasi dari ${unitLoc})`,
                      updatedAt: now,
                    }
                  : u
              );
            } else {
              nextUnits = nextUnits.map((u) =>
                u.id === itemId
                  ? {
                      ...u,
                      unitStatus: 'Dipindahkan' as LabDeviceStatus,
                      notes: `${cleanReason} (Dipindah ke ${targetLocation})`,
                      updatedAt: now,
                    }
                  : u
              );
              const newCode = generateInventoryCode(nextSchoolInv);
              nextSchoolInv.push({
                id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                code: newCode,
                name: `${srcUnit.name} (${srcUnit.code})`,
                category: mapLabDeviceTypeToCategory(srcUnit.deviceType, prev.categories),
                brand: srcUnit.brand || 'Standar Sekolah',
                model: srcUnit.model || srcUnit.deviceType,
                serialNumber: srcUnit.serialNumber,
                qty: 1,
                unit: 'Unit',
                purchaseDate: srcUnit.purchaseDate || changeDate,
                fundingSource: 'Mutasi Lab Komputer',
                location: targetLocation,
                condition: srcUnit.condition,
                notes: `Mutasi dari ${unitLoc} · ${cleanReason}`,
                createdAt: now,
                updatedAt: now,
                createdBy: officer,
              });
            }
          } else {
            nextUnits = nextUnits.map((u) =>
              u.id === itemId
                ? {
                    ...u,
                    unitStatus: 'Dihapus dari inventaris' as LabDeviceStatus,
                    notes: `${cleanReason} (${transactionType})`,
                    updatedAt: now,
                  }
                : u
            );
          }

          const nextSameType = nextUnits.filter(
            (u) =>
              u.labId === srcUnit.labId &&
              u.deviceType === srcUnit.deviceType &&
              !isLabUnitArchived(u)
          ).length;
          const nextLabCounts = computeLabCountsFromUnits(nextUnits, prev.labCounts);

          const qtyLog: InventoryQuantityChangeLog = {
            id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            targetScope: 'Lab Komputer',
            itemId: srcUnit.id,
            itemCode: srcUnit.code,
            itemName: srcUnit.name,
            transactionType,
            location: unitLoc,
            targetLocation: isMutation ? targetLocation : undefined,
            previousQty: prevSameType,
            deltaQty: isAddition ? amount : -amount,
            finalQty: nextSameType,
            changeDate,
            reason: cleanReason,
            officer,
            createdAt: now,
          };

          const histLog: InventoryChangeLog = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: srcUnit.id,
            itemCode: srcUnit.code,
            itemName: srcUnit.name,
            action: 'Edit',
            previousCondition: srcUnit.condition,
            newCondition: srcUnit.condition,
            location: isMutation && targetLocation ? `${unitLoc} → ${targetLocation}` : unitLoc,
            officer,
            notes: `${transactionType} (${isAddition ? `+${amount}` : `-${amount}`} Unit) · ${cleanReason}`,
            changedAt: now,
          };

          return {
            ...prev,
            labUnits: nextUnits,
            labCounts: nextLabCounts,
            schoolInventory: nextSchoolInv,
            inventoryHistory: [...prev.inventoryHistory, histLog],
            quantityChangeLogs: [...prev.quantityChangeLogs, qtyLog],
          };
        },
        {
          successMessage: isMutation
            ? `Mutasi ${labUnitTarget.code} (${labUnitTarget.name}) ke ${targetLocation} berhasil dicatat.`
            : `Transaksi ${transactionType} untuk ${labUnitTarget.code} berhasil dicatat.`,
          successType: 'success',
        }
      );
      return;
    }

    if (!schoolTarget) return;
    const borrowed = getBorrowedQtyForItem(appData.itemLoans, itemId);
    const availableQty = Math.max(0, schoolTarget.qty - borrowed);

    if (!isAddition && amount > availableQty) {
      notify(
        `Pengurangan melebihi stok tersedia (${availableQty} ${schoolTarget.unit}; ${borrowed} sedang dipinjam).`,
        'error'
      );
      return;
    }

    if (isMutation && (!targetLocation || targetLocation === schoolTarget.location)) {
      notify('Lokasi tujuan mutasi harus berbeda dari lokasi asal.', 'error');
      return;
    }

    persistAppData(
      (prev) => {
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
              !i.archived &&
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
      },
      {
        successMessage: isMutation
          ? `Mutasi ${amount} ${schoolTarget.unit} ${schoolTarget.name} ke ${targetLocation} berhasil dicatat.`
          : `Transaksi ${transactionType} untuk ${schoolTarget.name} berhasil dicatat.`,
        successType: 'success',
      }
    );
  };

  const handleUpdateItemCondition = (payload: {
    itemId: string;
    newCondition: AssetCondition;
    officer: string;
    notes: string;
    dateStr: string;
  }) => {
    void persistAppData(
      (prev) => {
        const labTarget = prev.labUnits.find((u) => u.id === payload.itemId);
        if (labTarget) {
          const changedAt = `${payload.dateStr}T${new Date().toTimeString().slice(0, 8)}`;
          const labLoc = mapLabIdToLocationName(labTarget.labId, labs);
          const log: InventoryChangeLog = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: labTarget.id,
            itemCode: labTarget.code,
            itemName: labTarget.name,
            action: 'Perubahan Kondisi',
            previousCondition: labTarget.condition,
            newCondition: payload.newCondition,
            location: labLoc,
            officer: payload.officer,
            notes: payload.notes || `Kondisi unit lab diperbarui menjadi ${payload.newCondition}`,
            changedAt,
          };
          return {
            ...prev,
            labUnits: prev.labUnits.map((u) =>
              u.id === labTarget.id
                ? {
                    ...u,
                    condition: payload.newCondition,
                    notes: payload.notes ? `${payload.notes}` : u.notes,
                    updatedAt: new Date().toISOString(),
                  }
                : u
            ),
            inventoryHistory: [...prev.inventoryHistory, log],
          };
        }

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
      },
      {
        successMessage: 'Kondisi barang & riwayat pemeriksaan berhasil diperbarui.',
        successType: 'success',
      }
    );
  };

  // Item Loans handlers
  const handleCreateItemLoan = (
    payload: Omit<ItemLoan, 'id' | 'transactionNo' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    void persistAppData(
      (prev) => {
        const txNo = generateLoanTransactionNo(prev.itemLoans);
        const loan: ItemLoan = {
          ...payload,
          id: `iloan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          transactionNo: txNo,
          createdAt: now,
          updatedAt: now,
        };
        const schoolItem = prev.schoolInventory.find((i) => i.id === payload.itemId);
        const labUnit = !schoolItem
          ? prev.labUnits.find((u) => u.id === payload.itemId)
          : undefined;
        const itemLoc = schoolItem
          ? schoolItem.location
          : labUnit
            ? mapLabIdToLocationName(labUnit.labId, labs)
            : '-';

        const log: InventoryChangeLog = {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: payload.itemId,
          itemCode: payload.itemCode,
          itemName: payload.itemName,
          action: 'Peminjaman',
          location: itemLoc,
          officer: payload.servedBy,
          notes: `Dipinjam oleh ${payload.borrowerName} (${payload.qty} unit) · ${txNo}`,
          changedAt: now,
        };
        return {
          ...prev,
          itemLoans: [...prev.itemLoans, loan],
          inventoryHistory: [...prev.inventoryHistory, log],
        };
      },
      {
        successMessage: `Transaksi peminjaman barang untuk ${payload.borrowerName} berhasil dicatat.`,
        successType: 'success',
      }
    );
  };

  const handleUpdateItemLoanStatus = (loanId: string, status: ItemLoanStatus) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        itemLoans: prev.itemLoans.map((l) =>
          l.id === loanId ? { ...l, status, updatedAt: new Date().toISOString() } : l
        ),
      }),
      {
        successMessage: `Status peminjaman diperbarui menjadi "${status}".`,
        successType: 'info',
      }
    );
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
    void persistAppData(
      (prev) => {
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

        const targetSchool = prev.schoolInventory.find((i) => i.id === loan.itemId);
        const targetLabUnit = !targetSchool
          ? prev.labUnits.find((u) => u.id === loan.itemId)
          : undefined;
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

        const nextLabUnits = prev.labUnits.map((unit) => {
          if (unit.id !== loan.itemId) return unit;
          if (!hasDamage) return unit;
          return {
            ...unit,
            condition: payload.conditionAfter,
            notes: payload.damageNote
              ? `${unit.notes ? `${unit.notes} | ` : ''}Catatan kembali: ${payload.damageNote}`
              : unit.notes,
            updatedAt: now,
          };
        });

        const targetLoc = targetSchool
          ? targetSchool.location
          : targetLabUnit
            ? mapLabIdToLocationName(targetLabUnit.labId, labs)
            : '-';

        const log: InventoryChangeLog = {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: loan.itemId,
          itemCode: loan.itemCode,
          itemName: loan.itemName,
          action: hasDamage ? 'Perubahan Kondisi' : 'Pengembalian',
          previousCondition:
            targetSchool?.condition || targetLabUnit?.condition || loan.conditionBefore,
          newCondition: payload.conditionAfter,
          location: targetLoc,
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
          labUnits: nextLabUnits,
          inventoryHistory: [...prev.inventoryHistory, log],
        };
      },
      {
        successMessage:
          payload.conditionAfter === 'Baik'
            ? 'Barang berhasil dikembalikan dan stok tersedia bertambah kembali.'
            : `Barang dikembalikan. Kondisi aset otomatis diperbarui ke "${payload.conditionAfter}".`,
        successType: 'success',
      }
    );
  };

  // Lab Loans handlers
  const handleCreateLabLoan = (
    payload: Omit<LabLoan, 'id' | 'bookingNo' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    void persistAppData(
      (prev) => {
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
      },
      {
        successMessage: `Peminjaman ${payload.labName} pada ${formatIndoDateFull(payload.useDate)} berhasil disimpan.`,
        successType: 'success',
      }
    );
  };

  const handleUpdateLabLoanStatus = (bookingId: string, status: LabLoanStatus) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        labLoans: prev.labLoans.map((b) =>
          b.id === bookingId ? { ...b, status, updatedAt: new Date().toISOString() } : b
        ),
      }),
      {
        successMessage: `Status peminjaman lab diperbarui menjadi "${status}".`,
        successType: 'info',
      }
    );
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
        .filter((u) => u.labId === labId && u.deviceType === 'PC' && !isLabUnitArchived(u))
        .sort((a, b) => a.unitNumber - b.unitNumber);
      const prevCount = labPCs.length;
      const delta = updates.count - prevCount;
      const nextQtyLogs = [...prev.quantityChangeLogs];

      if (delta > 0) {
        let maxUnitNum = nextUnits
          .filter((u) => u.labId === labId && u.deviceType === 'PC')
          .reduce((max, u) => Math.max(max, u.unitNumber), 0);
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
            unitStatus: 'Aktif',
            purchaseDate: todayStr,
            notes: 'Penyesuaian kapasitas melalui Pengaturan Laboratorium',
            createdAt: now,
            updatedAt: now,
          });
        }
      } else if (delta < 0) {
        const removeCount = Math.abs(delta);
        const idsToArchive = new Set(labPCs.slice(-removeCount).map((u) => u.id));
        nextUnits = nextUnits.map((u) =>
          idsToArchive.has(u.id)
            ? {
                ...u,
                unitStatus: 'Dihapus dari inventaris' as LabDeviceStatus,
                notes: 'Pengurangan kapasitas melalui Pengaturan Laboratorium',
                updatedAt: now,
              }
            : u
        );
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
    },
    {
      successMessage: `Konfigurasi ${updates.name} (${updates.count} PC · ${updates.status}) disimpan.`,
      successType: 'success',
    });
  };

  const handleAddCategory = (category: string) => {
    const trimmed = category.trim();
    if (!trimmed) return;
    if (appData.categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      notify(`Kategori "${trimmed}" sudah ada.`, 'info');
      return;
    }
    void persistAppData(
      (prev) => ({ ...prev, categories: [...prev.categories, trimmed] }),
      { successMessage: `Kategori "${trimmed}" berhasil ditambahkan.`, successType: 'success' }
    );
  };

  const handleDeleteCategory = (category: string) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c !== category),
      }),
      { successMessage: `Kategori "${category}" dihapus.`, successType: 'info' }
    );
  };

  const handleAddLocation = (location: string) => {
    const trimmed = location.trim();
    if (!trimmed) return;
    if (appData.locations.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      notify(`Lokasi "${trimmed}" sudah ada.`, 'info');
      return;
    }
    void persistAppData(
      (prev) => ({ ...prev, locations: [...prev.locations, trimmed] }),
      { successMessage: `Lokasi "${trimmed}" berhasil ditambahkan.`, successType: 'success' }
    );
  };

  const handleDeleteLocation = (location: string) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        locations: prev.locations.filter((l) => l !== location),
      }),
      { successMessage: `Lokasi "${location}" dihapus.`, successType: 'info' }
    );
  };

  const handleUpdateSchoolSettings = (settings: SchoolSettings) => {
    void persistAppData(
      (prev) => ({ ...prev, schoolSettings: settings }),
      {
        successMessage: 'Identitas sekolah & penandatangan laporan berhasil disimpan.',
        successType: 'success',
      }
    );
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
    void persistAppData(
      (prev) => ({
        ...prev,
        userAccounts: [...prev.userAccounts, newAccount],
      }),
      {
        successMessage: `Akun "${newAccount.username}" (${newAccount.role}) berhasil ditambahkan.`,
        successType: 'success',
      }
    );
  };

  const handleToggleUser = (userId: string) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        userAccounts: prev.userAccounts.map((u) =>
          u.id === userId ? { ...u, active: !u.active } : u
        ),
      }),
      { successMessage: 'Status aktif pengguna diperbarui.', successType: 'info' }
    );
  };

  const handleDeleteUser = (userId: string) => {
    void persistAppData(
      (prev) => ({
        ...prev,
        userAccounts: prev.userAccounts.filter((u) => u.id !== userId),
      }),
      { successMessage: 'Akun pengguna berhasil dihapus.', successType: 'info' }
    );
  };

  // Backup, Seed & Reset
  const handleRestoreData = async (incoming: Partial<AppData>): Promise<number | null> => {
    const incomingSessions = incoming.sessions || {};
    const keys = Object.keys(incomingSessions);

    const ok = await persistAppData((prev) => {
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

      const mergedInvLogs = mergeById(prev.inventoryLogs, incoming.inventoryLogs);
      const mergedInvHist = mergeById(prev.inventoryHistory, incoming.inventoryHistory);
      const mergedQtyLogs = mergeById(prev.quantityChangeLogs, incoming.quantityChangeLogs);
      const baseUnits =
        Array.isArray(incoming.labUnits) && incoming.labUnits.length > 0
          ? mergeById(prev.labUnits, incoming.labUnits)
          : prev.labUnits;

      const nextUnits = reconcileLabUnitsWithCounts(
        baseUnits,
        nextLabCounts,
        mergedInvLogs,
        mergedQtyLogs,
        mergedInvHist
      );
      const computedCounts = computeLabCountsFromUnits(nextUnits, nextLabCounts);

      return {
        sessions: nextSessions,
        labCounts: computedCounts,
        labStatuses: { ...prev.labStatuses, ...(incoming.labStatuses || {}) },
        labNames: { ...prev.labNames, ...(incoming.labNames || {}) },
        labUnits: nextUnits,
        inventoryLogs: mergedInvLogs,
        schoolInventory: mergeById(prev.schoolInventory, incoming.schoolInventory),
        inventoryHistory: mergedInvHist,
        quantityChangeLogs: mergedQtyLogs,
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

    return ok ? keys.length : null;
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

      let syncedUnits = prev.labUnits;
      const seededConditionLogs: InventoryChangeLog[] = [];
      Object.values(nextSessions).forEach((sess) => {
        const { nextUnits, conditionLogs } = syncLabUnitsFromInspectionSession(
          syncedUnits,
          sess,
          labs,
          now
        );
        syncedUnits = nextUnits;
        seededConditionLogs.push(...conditionLogs);
      });

      return {
        ...prev,
        sessions: nextSessions,
        labUnits: syncedUnits,
        labCounts: computeLabCountsFromUnits(syncedUnits, prev.labCounts),
        schoolInventory: demoItems,
        inventoryHistory: [...demoHistory, ...seededConditionLogs],
        itemLoans: demoItemLoans,
        labLoans: demoLabLoans,
      };
    },
    {
      successMessage:
        'Data contoh 5 lab, inventaris sekolah, dan peminjaman berhasil ditambahkan!',
      successType: 'success',
    });
  };

  const handleResetAllData = () => {
    void persistAppData(
      () => ({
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
      }),
      {
        successMessage: 'Seluruh database aplikasi telah direset ke kondisi awal.',
        successType: 'info',
      }
    );
  };

  const openConfirmModal = (opts: Omit<ConfirmModalConfig, 'isOpen'>) => {
    setConfirmConfig({ ...opts, isOpen: true });
  };

  const handleSelectScannedCode = (code: string) => {
    const unified = buildUnifiedSchoolInventory(appData, labs, { includeArchived: true });
    const match = unified.find((i) => i.code.toLowerCase() === code.trim().toLowerCase());
    if (match) {
      setQrModalItem(match);
      notify(`Menampilkan detail ${match.code} — ${match.name}`, 'success');
    } else {
      notify(`Kode inventaris "${code}" tidak ditemukan.`, 'error');
    }
  };

  const todayISO = getTodayISO();
  const activeMeta = VIEW_META[activeView];
  const pendingSuggestionsCount =
    auth?.role === 'Admin'
      ? userSuggestions.filter((r) => r.status === 'Menunggu Pemeriksaan').length
      : 0;

  if (!auth) {
    if (unauthMode === 'saran-pengguna' && !pendingCloudEmail) {
      return (
        <>
          <ToastContainer toasts={toasts} />
          <PublicSuggestionView
            schoolName={appData.schoolSettings.schoolName}
            onSwitchToAdminLogin={() => setUnauthMode('login')}
            onNotify={notify}
          />
        </>
      );
    }
    return (
      <>
        <ToastContainer toasts={toasts} />
        <LoginView
          schoolName={appData.schoolSettings.schoolName}
          firebaseReady={firebaseReady}
          usernameLoading={usernameLoading}
          googleLoading={googleLoading}
          pendingCloudEmail={pendingCloudEmail}
          pendingCloudReason={pendingCloudReason}
          authError={authError}
          onUsernameLogin={handleUsernameLogin}
          onGoogleLogin={handleGoogleLogin}
          onSignOutCloud={handleSignOutCloud}
          onOpenPublicSuggestions={() => setUnauthMode('saran-pengguna')}
        />
      </>
    );
  }

  if (
    auth.isCloudAuth &&
    (!firebaseReady || (Boolean(firebaseUser) && Boolean(cloudAccess?.authorized) && !cloudSyncReady))
  ) {
    return (
      <>
        <ToastContainer toasts={toasts} />
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 max-w-sm w-full text-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-700 animate-spin mx-auto" />
            <h2 className="font-bold text-slate-900 text-base">
              Menyinkronkan Database Sekolah
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Mengambil data inventaris, pemeriksaan lab, dan peminjaman terbaru secara real-time
              dari Firebase...
            </p>
          </div>
        </div>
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
          pendingSuggestionsCount={pendingSuggestionsCount}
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
              {auth.isCloudAuth && (
                <div
                  title={cloudSaveError || 'Database tersinkron secara real-time dengan Firebase'}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition ${
                    cloudSaveState === 'saving'
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : cloudSaveState === 'saved'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : cloudSaveState === 'error'
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {cloudSaveState === 'saving' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan ke Firebase...</span>
                    </>
                  ) : cloudSaveState === 'saved' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Tersimpan di Firebase</span>
                    </>
                  ) : cloudSaveState === 'error' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Gagal Menyimpan</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tersinkron Real-time</span>
                    </>
                  )}
                </div>
              )}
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
          {(activeView !== 'dashboard' || viewHistory.length > 0 || auth.isCloudAuth) && (
            <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {(activeView !== 'dashboard' || viewHistory.length > 0) && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition flex items-center gap-1.5 shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali</span>
                  </button>
                )}
                {auth.isCloudAuth && (
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                      cloudSaveState === 'saving'
                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                        : cloudSaveState === 'saved'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : cloudSaveState === 'error'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    {cloudSaveState === 'saving' ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : cloudSaveState === 'saved' ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Tersimpan</span>
                      </>
                    ) : cloudSaveState === 'error' ? (
                      <>
                        <AlertTriangle className="w-3 h-3" />
                        <span>Gagal Simpan</span>
                      </>
                    ) : (
                      <>
                        <Cloud className="w-3 h-3 text-emerald-600" />
                        <span>Cloud Aktif</span>
                      </>
                    )}
                  </span>
                )}
              </div>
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
            {auth.isCloudAuth && cloudListenerError && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs text-red-900 leading-relaxed">
                  <p className="font-bold">Gangguan Sinkronisasi Firebase</p>
                  <p className="mt-0.5">{cloudListenerError}</p>
                </div>
              </div>
            )}
            {auth.isCloudAuth && cloudSaveState === 'error' && cloudSaveError && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs text-red-900 leading-relaxed">
                  <p className="font-bold">Gagal Menyimpan Perubahan ke Firebase</p>
                  <p className="mt-0.5">{cloudSaveError}</p>
                </div>
              </div>
            )}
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
            {auth.isCloudAuth &&
              cloudConfigExists === true &&
              auth.role !== 'Viewer' &&
              unmigratedSummary &&
              unmigratedSummary.total > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-amber-950">
                      Ditemukan {unmigratedSummary.total} Data Lama di Browser Ini yang Belum Ada di
                      Firebase
                    </p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Gabungkan data lama (inventaris, pemeriksaan, atau peminjaman) ke database
                      Firebase tanpa menimpa data cloud yang sudah ada.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={migratingLegacy}
                      onClick={() => void handleMigrateLocalToCloud()}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CloudUpload className="w-4 h-4" />
                      <span>
                        {migratingLegacy ? 'Memigrasikan...' : 'Migrasikan ke Firebase'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={migratingLegacy}
                      onClick={handleDismissMigration}
                      className="px-3 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-semibold whitespace-nowrap"
                    >
                      Abaikan
                    </button>
                  </div>
                </div>
              )}
            {activeView === 'dashboard' && (
              <DashboardView
                appData={appData}
                labs={labs}
                activeOfficer={auth.officerName}
                isAdmin={auth.role === 'Admin'}
                userSuggestions={userSuggestions}
                onNavigate={handleNavigate}
                onOpenLabInspection={handleOpenLabInspection}
                onOpenPreview={handleOpenPreview}
                onDirectPrint={handleDirectPrint}
                onNotify={notify}
              />
            )}

            {activeView === 'saran-pengguna' && auth.role === 'Admin' && (
              <AdminSuggestionsView
                reports={userSuggestions}
                activeOfficer={auth.officerName}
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
                labs={labs}
                activeOfficer={auth.officerName}
                onSaveItem={handleSaveSchoolItem}
                onDeleteItem={handleDeleteSchoolItem}
                onDeleteItems={handleDeleteMultipleSchoolItems}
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
                labs={labs}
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
                labs={labs}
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
                staffAccounts={staffAccounts}
                onAddStaffInvite={async (email, fullName, role) => {
                  if (!firebaseUser) return;
                  try {
                    await addStaffInvite({
                      email,
                      fullName,
                      role,
                      adminUid: firebaseUser.uid,
                    });
                    notify(`Email Google "${email}" berhasil diotorisasi (${role}).`, 'success');
                  } catch (err) {
                    notify(
                      `Gagal menambahkan email Google: ${getFirebaseErrorMessage(err)}`,
                      'error'
                    );
                  }
                }}
                onToggleStaffInvite={async (inviteId, nextActive) => {
                  if (!firebaseUser) return;
                  try {
                    await toggleStaffInvite(inviteId, nextActive, firebaseUser.uid);
                    notify('Status akses email Google diperbarui.', 'info');
                  } catch (err) {
                    notify(
                      `Gagal memperbarui status email: ${getFirebaseErrorMessage(err)}`,
                      'error'
                    );
                  }
                }}
                onDeleteStaffInvite={async (inviteId) => {
                  try {
                    await deleteStaffInvite(inviteId);
                    notify('Undangan email Google dihapus.', 'info');
                  } catch (err) {
                    notify(
                      `Gagal menghapus undangan email: ${getFirebaseErrorMessage(err)}`,
                      'error'
                    );
                  }
                }}
                onCreateStaffAccount={async (payload) => {
                  if (!firebaseUser) return false;
                  if (
                    staffAccounts.some(
                      (a) => a.username.toLowerCase() === payload.username.trim().toLowerCase()
                    )
                  ) {
                    notify(`Username "${payload.username}" sudah digunakan.`, 'error');
                    return false;
                  }
                  try {
                    const created = await createUsernameStaffAccount({
                      ...payload,
                      adminUid: firebaseUser.uid,
                    });
                    notify(
                      `Akun "${created.username}" (${created.role}) berhasil ditambahkan & tersinkron ke semua perangkat.`,
                      'success'
                    );
                    return true;
                  } catch (err) {
                    notify(
                      `Gagal menambahkan akun: ${getFirebaseErrorMessage(err)}`,
                      'error'
                    );
                    return false;
                  }
                }}
                onToggleStaffAccount={async (account, nextActive) => {
                  if (!firebaseUser) return;
                  try {
                    await toggleStaffAccount(account, nextActive, firebaseUser.uid);
                    notify(
                      `Status akun "${account.username}" diperbarui menjadi ${
                        nextActive ? 'Aktif' : 'Nonaktif'
                      }.`,
                      'info'
                    );
                  } catch (err) {
                    notify(
                      `Gagal mengubah status akun: ${getFirebaseErrorMessage(err)}`,
                      'error'
                    );
                  }
                }}
                onDeleteStaffAccount={async (account) => {
                  try {
                    await deleteStaffAccount(account);
                    notify(`Akun "${account.username}" berhasil dihapus.`, 'info');
                  } catch (err) {
                    notify(
                      `Gagal menghapus akun: ${getFirebaseErrorMessage(err)}`,
                      'error'
                    );
                  }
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
