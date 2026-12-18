import React, {useCallback, useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  CheckCircle2,
  CloudUpload,
  Droplets,
  Info,
  Landmark,
  Receipt,
  ShieldCheck,
  Sprout,
  TrendingUp,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  CalfRecord,
  CowRecord,
  DriveSyncState,
  ExpenseCategory,
  ExpenseRecord,
  IncomeCategory,
  IncomeRecord,
  InvestmentAdjustmentType,
  InvestmentCategory,
  InvestmentRecord,
  LocalCalfChange,
  LocalCowChange,
  LocalExpenseChange,
  LocalIncomeChange,
  LocalInvestmentChange,
  LocalMilkChange,
  MilkRecord,
  SyncTarget,
  UserRole,
} from './types';
import {
  clearLocalCalfChanges,
  clearLocalCowChanges,
  clearLocalExpenseChanges,
  clearLocalIncomeChanges,
  clearLocalInvestmentChanges,
  clearLocalMilkChanges,
  createRecordId,
  loadLocalCalfChanges,
  loadLocalCowChanges,
  loadLocalExpenseChanges,
  loadLocalIncomeChanges,
  loadLocalInvestmentChanges,
  loadLocalMilkChanges,
  loadSyncState,
  loadUserRole,
  OWNER_ACCESS_CODE,
  saveLocalCalfChanges,
  saveLocalCowChanges,
  saveLocalExpenseChanges,
  saveLocalIncomeChanges,
  saveLocalInvestmentChanges,
  saveLocalMilkChanges,
  saveSyncState,
  saveUserRole,
} from './lib/storage';
import {getTodayLocalISO} from './lib/dates';
import {normalizeCowName} from './lib/normalize';
import {
  buildCalvesWorkbookBlob,
  buildCowsWorkbookBlob,
  buildExpensesWorkbookBlob,
  buildIncomesWorkbookBlob,
  buildInvestmentsWorkbookBlob,
  buildMilkWorkbookBlob,
  parseCalvesWorkbookBuffer,
  parseCowsWorkbookBuffer,
  parseExpensesWorkbookBuffer,
  parseIncomesWorkbookBuffer,
  parseInvestmentsWorkbookBuffer,
  parseMilkWorkbookBuffer,
  triggerLocalExcelDownload,
} from './lib/excel';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/googleAuth';
import {
  CALVES_EXCEL_FILENAME,
  COWS_EXCEL_FILENAME,
  downloadDriveExcelBuffer,
  DriveAuthError,
  type DrivePermission,
  enableLinkEditPermission,
  EXPENSES_EXCEL_FILENAME,
  extractDriveFileId,
  grantWorkerEditPermission,
  INCOMES_EXCEL_FILENAME,
  INVESTMENTS_EXCEL_FILENAME,
  listDrivePermissions,
  MILK_EXCEL_FILENAME,
  resolveOrDiscoverDriveFile,
  revokeDrivePermission,
  syncExcelToGoogleDrive,
} from './lib/googleDrive';
import {
  APPS_SCRIPT_TEMPLATE,
  deleteCalfViaBridge,
  deleteCowViaBridge,
  deleteExpenseViaBridge,
  deleteIncomeViaBridge,
  deleteInvestmentViaBridge,
  deleteMilkViaBridge,
  isValidAppsScriptUrl,
  pingBridge,
  readCalvesViaBridge,
  readCowsViaBridge,
  readExpensesViaBridge,
  readIncomesViaBridge,
  readInvestmentsViaBridge,
  readMilkViaBridge,
  syncCalvesViaBridge,
  syncCowsViaBridge,
  syncExpensesViaBridge,
  syncIncomesViaBridge,
  syncInvestmentsViaBridge,
  syncMilkViaBridge,
} from './lib/appsScriptBridge';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {MilkSection} from './components/MilkSection';
import {CowsDriveListCard, CowsSection} from './components/CowsSection';
import {CalvesDriveListCard, CalvesSection} from './components/CalvesSection';
import {ExpensesSection} from './components/ExpensesSection';
import {InvestmentsSection} from './components/InvestmentsSection';
import {FinancialManagementSection} from './components/FinancialManagementSection';
import {CowsDirectoryModal} from './components/CowsDirectoryModal';
import {DriveSyncSection} from './components/DriveSyncSection';
import {ConfirmDialog} from './components/ConfirmDialog';
import {GoogleSignInButton} from './components/GoogleSignInButton';
import {PWAInstallButton} from './components/PWAInstallButton';
import {RoleGateModal} from './components/RoleGateModal';

interface FeedbackBanner {
  type: 'success' | 'info' | 'error';
  message: string;
}

type DeleteIntent =
  | {kind: 'local-cow'; item: LocalCowChange}
  | {kind: 'drive-cow'; item: CowRecord}
  | {kind: 'local-calf'; item: LocalCalfChange}
  | {kind: 'drive-calf'; item: CalfRecord}
  | {kind: 'local-milk'; item: LocalMilkChange}
  | {kind: 'drive-milk'; item: MilkRecord}
  | {kind: 'local-expense'; item: LocalExpenseChange}
  | {kind: 'drive-expense'; item: ExpenseRecord}
  | {kind: 'local-income'; item: LocalIncomeChange}
  | {kind: 'drive-income'; item: IncomeRecord}
  | {kind: 'local-investment'; item: LocalInvestmentChange}
  | {kind: 'drive-investment'; item: InvestmentRecord};

type ShareIntent =
  | {kind: 'grant-email'; email: string}
  | {kind: 'enable-link'}
  | {kind: 'revoke'; permission: DrivePermission};

type PendingAction =
  | {kind: 'sync'; target: SyncTarget}
  | {kind: 'load-cows'}
  | {kind: 'load-calves'}
  | {kind: 'load-milk'}
  | {kind: 'load-expenses'}
  | {kind: 'load-incomes'}
  | {kind: 'load-investments'}
  | {kind: 'load-finances'}
  | {kind: 'load-all-financial'}
  | {kind: 'discover'}
  | {kind: 'share'; intent: ShareIntent}
  | {kind: 'delete-drive-cow'; item: CowRecord}
  | {kind: 'delete-drive-calf'; item: CalfRecord}
  | {kind: 'delete-drive-milk'; item: MilkRecord}
  | {kind: 'delete-drive-expense'; item: ExpenseRecord}
  | {kind: 'delete-drive-income'; item: IncomeRecord}
  | {kind: 'delete-drive-investment'; item: InvestmentRecord};

function applyCowChangesToDriveList(
  baseDriveCows: CowRecord[],
  changes: LocalCowChange[]
): {updatedCows: CowRecord[]; skippedDuplicates: string[]} {
  const result = [...baseDriveCows];
  const skippedDuplicates: string[] = [];

  for (const change of changes) {
    if (change.action === 'delete') {
      const targetNorm = normalizeCowName(change.name);
      for (let i = result.length - 1; i >= 0; i--) {
        if (normalizeCowName(result[i].name) === targetNorm) {
          result.splice(i, 1);
        }
      }
      continue;
    }

    const newNorm = normalizeCowName(change.name);
    if (change.previousName) {
      const prevNorm = normalizeCowName(change.previousName);
      const conflict = result.find(
        (c) =>
          normalizeCowName(c.name) === newNorm &&
          normalizeCowName(c.name) !== prevNorm
      );
      if (conflict) {
        skippedDuplicates.push(conflict.name);
        continue;
      }
      const existingIdx = result.findIndex(
        (c) => normalizeCowName(c.name) === prevNorm
      );
      if (existingIdx !== -1) {
        result[existingIdx] = {
          ...result[existingIdx],
          name: change.name,
          lastCalvingDate: change.lastCalvingDate,
          updatedAt: change.updatedAt,
        };
      } else {
        result.push({
          id: change.id,
          name: change.name,
          lastCalvingDate: change.lastCalvingDate,
          createdAt: change.createdAt,
          updatedAt: change.updatedAt,
        });
      }
    } else {
      const duplicate = result.find(
        (c) => normalizeCowName(c.name) === newNorm
      );
      if (duplicate) {
        skippedDuplicates.push(duplicate.name);
        continue;
      }
      result.push({
        id: change.id,
        name: change.name,
        lastCalvingDate: change.lastCalvingDate,
        createdAt: change.createdAt,
        updatedAt: change.updatedAt,
      });
    }
  }

  return {updatedCows: result, skippedDuplicates};
}

function applyCalfChangesToDriveList(
  baseDriveCalves: CalfRecord[],
  changes: LocalCalfChange[]
): {updatedCalves: CalfRecord[]; skippedDuplicates: string[]} {
  const result = [...baseDriveCalves];
  const skippedDuplicates: string[] = [];

  for (const change of changes) {
    if (change.action === 'delete') {
      const targetNorm = normalizeCowName(change.name);
      for (let i = result.length - 1; i >= 0; i--) {
        if (normalizeCowName(result[i].name) === targetNorm) {
          result.splice(i, 1);
        }
      }
      continue;
    }

    const newNorm = normalizeCowName(change.name);
    if (change.previousName) {
      const prevNorm = normalizeCowName(change.previousName);
      const conflict = result.find(
        (c) =>
          normalizeCowName(c.name) === newNorm &&
          normalizeCowName(c.name) !== prevNorm
      );
      if (conflict) {
        skippedDuplicates.push(conflict.name);
        continue;
      }
      const existingIdx = result.findIndex(
        (c) => normalizeCowName(c.name) === prevNorm
      );
      if (existingIdx !== -1) {
        result[existingIdx] = {
          ...result[existingIdx],
          name: change.name,
          birthDate: change.birthDate,
          motherName: change.motherName,
          updatedAt: change.updatedAt,
        };
      } else {
        result.push({
          id: change.id,
          name: change.name,
          birthDate: change.birthDate,
          motherName: change.motherName,
          createdAt: change.createdAt,
          updatedAt: change.updatedAt,
        });
      }
    } else {
      const duplicate = result.find(
        (c) => normalizeCowName(c.name) === newNorm
      );
      if (duplicate) {
        skippedDuplicates.push(duplicate.name);
        continue;
      }
      result.push({
        id: change.id,
        name: change.name,
        birthDate: change.birthDate,
        motherName: change.motherName,
        createdAt: change.createdAt,
        updatedAt: change.updatedAt,
      });
    }
  }

  return {updatedCalves: result, skippedDuplicates};
}

function applyMilkChangesToDriveList(
  baseDriveMilk: MilkRecord[],
  changes: LocalMilkChange[]
): MilkRecord[] {
  const result = [...baseDriveMilk];

  for (const change of changes) {
    if (change.action === 'delete') {
      const idx = result.findIndex(
        (r) =>
          r.date === change.date &&
          Math.abs(r.liters - change.liters) < 0.001
      );
      if (idx !== -1) {
        result.splice(idx, 1);
      }
      continue;
    }

    result.push({
      id: change.id,
      date: change.date,
      liters: change.liters,
      usesCurrentDate: change.usesCurrentDate,
      createdAt: change.createdAt,
      updatedAt: change.updatedAt,
    });
  }

  return result;
}

function applyExpenseChangesToDriveList(
  baseDriveExpenses: ExpenseRecord[],
  changes: LocalExpenseChange[]
): ExpenseRecord[] {
  const result = [...baseDriveExpenses];

  for (const change of changes) {
    if (change.action === 'delete') {
      const idx = result.findIndex(
        (r) =>
          r.date === change.date &&
          r.concept.toLowerCase() === change.concept.toLowerCase() &&
          Math.abs(r.amount - change.amount) < 0.01
      );
      if (idx !== -1) {
        result.splice(idx, 1);
      }
      continue;
    }

    result.push({
      id: change.id,
      date: change.date,
      category: change.category,
      customName: change.customName,
      concept: change.concept,
      amount: change.amount,
      createdAt: change.createdAt,
      updatedAt: change.updatedAt,
    });
  }

  return result;
}

function applyIncomeChangesToDriveList(
  baseDriveIncomes: IncomeRecord[],
  changes: LocalIncomeChange[]
): IncomeRecord[] {
  const result = [...baseDriveIncomes];

  for (const change of changes) {
    if (change.action === 'delete') {
      const idx = result.findIndex(
        (r) =>
          r.date === change.date &&
          r.concept.toLowerCase() === change.concept.toLowerCase() &&
          Math.abs(r.amount - change.amount) < 0.01
      );
      if (idx !== -1) {
        result.splice(idx, 1);
      }
      continue;
    }

    result.push({
      id: change.id,
      date: change.date,
      category: change.category,
      customName: change.customName,
      concept: change.concept,
      amount: change.amount,
      createdAt: change.createdAt,
      updatedAt: change.updatedAt,
    });
  }

  return result;
}

function applyInvestmentChangesToDriveList(
  baseDriveInvestments: InvestmentRecord[],
  changes: LocalInvestmentChange[]
): InvestmentRecord[] {
  const result = [...baseDriveInvestments];

  for (const change of changes) {
    if (change.action === 'delete') {
      const idx = result.findIndex(
        (r) =>
          r.date === change.date &&
          r.concept.toLowerCase() === change.concept.toLowerCase() &&
          Math.abs(r.purchaseAmount - change.purchaseAmount) < 0.01
      );
      if (idx !== -1) {
        result.splice(idx, 1);
      }
      continue;
    }

    result.push({
      id: change.id,
      date: change.date,
      category: change.category,
      concept: change.concept,
      purchaseAmount: change.purchaseAmount,
      adjustmentType: change.adjustmentType,
      monthlyAdjustment: change.monthlyAdjustment,
      createdAt: change.createdAt,
      updatedAt: change.updatedAt,
    });
  }

  return result;
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [userRole, setUserRole] = useState<UserRole | null>(() =>
    loadUserRole()
  );
  const [showRoleModal, setShowRoleModal] = useState<boolean>(
    () => loadUserRole() === null
  );
  const isWorkerMode = userRole !== 'owner';

  const [activeTab, setActiveTab] = useState<ActiveTab>('leche');

  // Solo datos pendientes por sincronizar viven en localStorage (se borran tras actualizar Drive)
  const [localCowChanges, setLocalCowChanges] = useState<LocalCowChange[]>(() =>
    loadLocalCowChanges()
  );
  const [localCalfChanges, setLocalCalfChanges] = useState<LocalCalfChange[]>(
    () => loadLocalCalfChanges()
  );
  const [localMilkChanges, setLocalMilkChanges] = useState<LocalMilkChange[]>(
    () => loadLocalMilkChanges()
  );
  const [localExpenseChanges, setLocalExpenseChanges] = useState<
    LocalExpenseChange[]
  >(() => loadLocalExpenseChanges());
  const [localIncomeChanges, setLocalIncomeChanges] = useState<
    LocalIncomeChange[]
  >(() => loadLocalIncomeChanges());
  const [localInvestmentChanges, setLocalInvestmentChanges] = useState<
    LocalInvestmentChange[]
  >(() => loadLocalInvestmentChanges());
  const [syncState, setSyncState] = useState<DriveSyncState>(() =>
    loadSyncState()
  );

  // Datos extraídos desde Drive viven únicamente en memoria (RAM) mientras se consultan
  const [driveCows, setDriveCows] = useState<CowRecord[]>([]);
  const [driveCowsLoaded, setDriveCowsLoaded] = useState<boolean>(false);
  const [isLoadingDriveCows, setIsLoadingDriveCows] = useState<boolean>(false);

  const [driveCalves, setDriveCalves] = useState<CalfRecord[]>([]);
  const [driveCalvesLoaded, setDriveCalvesLoaded] = useState<boolean>(false);
  const [isLoadingDriveCalves, setIsLoadingDriveCalves] =
    useState<boolean>(false);

  const [driveMilkRecords, setDriveMilkRecords] = useState<MilkRecord[]>([]);
  const [driveMilkLoaded, setDriveMilkLoaded] = useState<boolean>(false);
  const [isLoadingDriveMilk, setIsLoadingDriveMilk] = useState<boolean>(false);

  const [driveExpenses, setDriveExpenses] = useState<ExpenseRecord[]>([]);
  const [driveExpensesLoaded, setDriveExpensesLoaded] =
    useState<boolean>(false);
  const [isLoadingDriveExpenses, setIsLoadingDriveExpenses] =
    useState<boolean>(false);

  const [driveIncomes, setDriveIncomes] = useState<IncomeRecord[]>([]);
  const [driveIncomesLoaded, setDriveIncomesLoaded] = useState<boolean>(false);
  const [isLoadingDriveIncomes, setIsLoadingDriveIncomes] =
    useState<boolean>(false);

  const [driveInvestments, setDriveInvestments] = useState<InvestmentRecord[]>(
    []
  );
  const [driveInvestmentsLoaded, setDriveInvestmentsLoaded] =
    useState<boolean>(false);
  const [isLoadingDriveInvestments, setIsLoadingDriveInvestments] =
    useState<boolean>(false);

  const [user, setUser] = useState<User | null>(null);
  const [hasAccessToken, setHasAccessToken] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isTestingBridge, setIsTestingBridge] = useState<boolean>(false);
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
  const [isManagingAccess, setIsManagingAccess] = useState<boolean>(false);

  const [permissions, setPermissions] = useState<DrivePermission[]>([]);
  const [canManageSharing, setCanManageSharing] = useState<boolean>(false);

  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState<boolean>(false);

  const [deleteIntent, setDeleteIntent] = useState<DeleteIntent | null>(null);
  const [pendingSyncTarget, setPendingSyncTarget] =
    useState<SyncTarget | null>(null);
  const [shareIntent, setShareIntent] = useState<ShareIntent | null>(null);
  const [authPromptAction, setAuthPromptAction] =
    useState<PendingAction | null>(null);
  const [showCowsDirectory, setShowCowsDirectory] = useState<boolean>(false);
  const [cowToEdit, setCowToEdit] = useState<{
    cow?: CowRecord;
    local?: LocalCowChange;
    token: number;
  } | null>(null);
  const [calfToEdit, setCalfToEdit] = useState<{
    calf?: CalfRecord;
    local?: LocalCalfChange;
    token: number;
  } | null>(null);

  const handleOpenCowsDirectory = useCallback(() => {
    if (isWorkerMode) return;
    setShowCowsDirectory(true);
    if (
      (hasAccessToken || Boolean(syncState.bridgeUrl)) &&
      isOnline &&
      !driveCowsLoaded &&
      !isLoadingDriveCows
    ) {
      void loadDriveCows(true);
    }
  }, [
    driveCowsLoaded,
    hasAccessToken,
    isLoadingDriveCows,
    isOnline,
    isWorkerMode,
    syncState.bridgeUrl,
  ]);

  const showFeedback = useCallback(
    (type: FeedbackBanner['type'], message: string) => {
      setFeedback({type, message});
    },
    []
  );

  const updateSyncState = useCallback(
    (updater: (prev: DriveSyncState) => DriveSyncState) => {
      setSyncState((prev) => {
        const next = updater(prev);
        saveSyncState(next);
        return next;
      });
    },
    []
  );

  const handleCopyBridgeScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      showFeedback(
        'success',
        'Código copiado. Pégalo en script.google.com y publícalo como Aplicación web ("Cualquier persona").'
      );
    } catch {
      showFeedback(
        'error',
        'No se pudo copiar automáticamente al portapapeles. Intenta nuevamente.'
      );
    }
  };

  const handleSaveBridgeUrl = async (rawUrl: string) => {
    const cleaned = rawUrl.trim();
    if (!isValidAppsScriptUrl(cleaned)) {
      showFeedback(
        'error',
        'El enlace debe empezar por https://script.google.com/macros/s/... y terminar en /exec.'
      );
      return;
    }
    if (!isOnline) {
      showFeedback(
        'info',
        'Necesitas conexión a internet para verificar el enlace directo.'
      );
      return;
    }

    setIsTestingBridge(true);
    try {
      const res = await pingBridge(cleaned);
      updateSyncState((prev) => ({
        ...prev,
        bridgeUrl: cleaned,
        folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
        milkWebViewLink: res.milkUrl || prev.milkWebViewLink,
        cowsWebViewLink: res.cowsUrl || prev.cowsWebViewLink,
        calvesWebViewLink: res.calvesUrl || prev.calvesWebViewLink,
        expensesWebViewLink: res.expensesUrl || prev.expensesWebViewLink,
        incomesWebViewLink: res.incomesUrl || prev.incomesWebViewLink,
        investmentsWebViewLink: res.investmentsUrl || prev.investmentsWebViewLink,
      }));
      showFeedback(
        'success',
        'Conexión directa activada. Ya puedes subir leche, vacas, crías, gastos, ingresos e inversiones a Drive sin pedir cuenta ni autorización de Google.'
      );
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo verificar el enlace directo con Google Apps Script.'
      );
    } finally {
      setIsTestingBridge(false);
    }
  };

  const handleClearBridgeUrl = () => {
    updateSyncState((prev) => {
      const next = {...prev};
      delete next.bridgeUrl;
      return next;
    });
    showFeedback(
      'info',
      'Enlace directo desconectado en este dispositivo.'
    );
  };

  // Leer enlace compartido de la finca (?mode=worker&milkId=...&cowsId=...&calvesId=...&bridgeUrl=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const milkId = params.get('milkId');
    const cowsId = params.get('cowsId');
    const calvesId = params.get('calvesId');
    const bridgeUrlParam = params.get('bridgeUrl');
    const validBridgeUrl =
      bridgeUrlParam && isValidAppsScriptUrl(bridgeUrlParam)
        ? bridgeUrlParam.trim()
        : '';

    if (mode === 'worker' || milkId || cowsId || calvesId || validBridgeUrl) {
      updateSyncState((prev) => ({
        ...prev,
        milkFileId: milkId || prev.milkFileId,
        cowsFileId: cowsId || prev.cowsFileId,
        calvesFileId: calvesId || prev.calvesFileId,
        bridgeUrl: validBridgeUrl || prev.bridgeUrl,
      }));
      window.history.replaceState({}, '', window.location.pathname);

      if (mode === 'worker') {
        setUserRole('worker');
        saveUserRole('worker');
        setShowRoleModal(false);
        setActiveTab('leche');
        showFeedback(
          'info',
          validBridgeUrl
            ? 'Modo Trabajador activado con envío directo a Drive. Registra leche o vacas y presiona Guardar y actualizar.'
            : 'Modo Trabajador activado. Registra leche o vacas y presiona Guardar y actualizar cuando tengas internet.'
        );
      } else {
        showFeedback(
          'info',
          'Configuración de la finca vinculada. Elige tu perfil para continuar.'
        );
      }
    }
  }, [showFeedback, updateSyncState]);

  // Asegurar que el trabajador nunca quede en pestañas o modales restringidos
  useEffect(() => {
    if (isWorkerMode) {
      if (
        activeTab === 'gastos' ||
        activeTab === 'inversiones' ||
        activeTab === 'finanzas' ||
        activeTab === 'drive'
      ) {
        setActiveTab('leche');
      }
      if (showCowsDirectory) {
        setShowCowsDirectory(false);
      }
    }
  }, [activeTab, isWorkerMode, showCowsDirectory]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setHasAccessToken(Boolean(getAccessToken()));
      },
      (existingUser) => {
        setUser(existingUser);
        setHasAccessToken(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const refreshPermissions = useCallback(
    async (explicitState?: DriveSyncState) => {
      const token = getAccessToken();
      if (!token) return;
      const state = explicitState || loadSyncState();
      const targetId = state.milkFileId || state.cowsFileId;
      if (!targetId) {
        setPermissions([]);
        setCanManageSharing(false);
        return;
      }

      setIsManagingAccess(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: state.milkFileId
            ? MILK_EXCEL_FILENAME
            : COWS_EXCEL_FILENAME,
          existingFileId: targetId,
        });
        setCanManageSharing(Boolean(meta?.capabilities?.canShare));
        const perms = await listDrivePermissions(token, targetId);
        setPermissions(perms);
      } catch {
        setPermissions([]);
        setCanManageSharing(false);
      } finally {
        setIsManagingAccess(false);
      }
    },
    []
  );

  useEffect(() => {
    if (hasAccessToken && (syncState.milkFileId || syncState.cowsFileId)) {
      void refreshPermissions(syncState);
    } else {
      setPermissions([]);
      setCanManageSharing(false);
    }
  }, [
    hasAccessToken,
    syncState.milkFileId,
    syncState.cowsFileId,
    refreshPermissions,
  ]);

  // --- Extraer animales desde Google Drive (en memoria RAM, sin llenar localStorage) ---
  const loadDriveCows = useCallback(
    async (silentIfMissing = false) => {
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar la lista de animales en Google Drive.'
          );
        }
        return;
      }

      const currentSync = loadSyncState();
      if (currentSync.bridgeUrl) {
        setIsLoadingDriveCows(true);
        try {
          const res = await readCowsViaBridge(currentSync.bridgeUrl);
          setDriveCows(res.records);
          setDriveCowsLoaded(true);
          updateSyncState((prev) => ({
            ...prev,
            folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
            cowsWebViewLink: res.fileUrl || prev.cowsWebViewLink,
          }));
          if (!silentIfMissing) {
            showFeedback(
              'success',
              `Se extrajeron ${res.records.length} animales desde Google Drive.`
            );
          }
        } catch (err) {
          if (!silentIfMissing) {
            showFeedback(
              'error',
              err instanceof Error
                ? err.message
                : 'No se pudo leer la lista de vacas desde Drive.'
            );
          }
        } finally {
          setIsLoadingDriveCows(false);
        }
        return;
      }

      const token = getAccessToken();
      if (!token) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-cows'});
        }
        return;
      }

      setIsLoadingDriveCows(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: COWS_EXCEL_FILENAME,
          existingFileId: currentSync.cowsFileId,
        });

        if (!meta) {
          setDriveCows([]);
          setDriveCowsLoaded(true);
          if (!silentIfMissing) {
            showFeedback(
              'info',
              'Aún no existe el archivo de vacas en Google Drive. Se creará cuando guardes y actualices la primera vaca.'
            );
          }
          return;
        }

        const buffer = await downloadDriveExcelBuffer(token, meta.id);
        const extracted = parseCowsWorkbookBuffer(buffer);
        setDriveCows(extracted);
        setDriveCowsLoaded(true);

        updateSyncState((prev) => ({
          ...prev,
          cowsFileId: meta.id,
          cowsWebViewLink: meta.webViewLink || prev.cowsWebViewLink,
          cowsOwnerEmail:
            meta.owners?.[0]?.emailAddress || prev.cowsOwnerEmail,
        }));

        if (!silentIfMissing) {
          showFeedback(
            'success',
            `Se extrajeron ${extracted.length} animales desde Google Drive.`
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearAccessToken();
          setHasAccessToken(false);
          if (!silentIfMissing) {
            setAuthPromptAction({kind: 'load-cows'});
            showFeedback('error', err.message);
          }
        } else if (!silentIfMissing) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo de vacas desde Google Drive.'
          );
        }
      } finally {
        setIsLoadingDriveCows(false);
      }
    },
    [isOnline, showFeedback, updateSyncState]
  );

  // --- Extraer crías desde Google Drive (en memoria RAM) ---
  const loadDriveCalves = useCallback(
    async (silentIfMissing = false) => {
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar las crías en Google Drive.'
          );
        }
        return;
      }

      const currentSync = loadSyncState();
      if (currentSync.bridgeUrl) {
        setIsLoadingDriveCalves(true);
        try {
          const res = await readCalvesViaBridge(currentSync.bridgeUrl);
          setDriveCalves(res.records);
          setDriveCalvesLoaded(true);
          updateSyncState((prev) => ({
            ...prev,
            folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
            calvesWebViewLink: res.fileUrl || prev.calvesWebViewLink,
          }));
          if (!silentIfMissing) {
            showFeedback(
              'success',
              `Se extrajeron ${res.records.length} crías desde Google Drive.`
            );
          }
        } catch (err) {
          if (!silentIfMissing) {
            showFeedback(
              'error',
              err instanceof Error
                ? err.message
                : 'No se pudo leer el registro de crías desde Drive.'
            );
          }
        } finally {
          setIsLoadingDriveCalves(false);
        }
        return;
      }

      const token = getAccessToken();
      if (!token) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-calves'});
        }
        return;
      }

      setIsLoadingDriveCalves(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: CALVES_EXCEL_FILENAME,
          existingFileId: currentSync.calvesFileId,
        });

        if (!meta) {
          setDriveCalves([]);
          setDriveCalvesLoaded(true);
          if (!silentIfMissing) {
            showFeedback(
              'info',
              'Aún no existe el archivo de crías en Google Drive. Se creará cuando guardes y actualices la primera cría.'
            );
          }
          return;
        }

        const buffer = await downloadDriveExcelBuffer(token, meta.id);
        const extracted = parseCalvesWorkbookBuffer(buffer);
        setDriveCalves(extracted);
        setDriveCalvesLoaded(true);

        updateSyncState((prev) => ({
          ...prev,
          calvesFileId: meta.id,
          calvesWebViewLink: meta.webViewLink || prev.calvesWebViewLink,
          calvesOwnerEmail:
            meta.owners?.[0]?.emailAddress || prev.calvesOwnerEmail,
        }));

        if (!silentIfMissing) {
          showFeedback(
            'success',
            `Se extrajeron ${extracted.length} crías desde Google Drive.`
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearAccessToken();
          setHasAccessToken(false);
          if (!silentIfMissing) {
            setAuthPromptAction({kind: 'load-calves'});
            showFeedback('error', err.message);
          }
        } else if (!silentIfMissing) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo de crías desde Google Drive.'
          );
        }
      } finally {
        setIsLoadingDriveCalves(false);
      }
    },
    [isOnline, showFeedback, updateSyncState]
  );

  // --- Extraer historial de leche desde Google Drive (en memoria RAM) ---
  const loadDriveMilk = useCallback(
    async (silentIfMissing = false) => {
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar el historial de leche en Google Drive.'
          );
        }
        return;
      }

      const currentSync = loadSyncState();
      if (currentSync.bridgeUrl) {
        setIsLoadingDriveMilk(true);
        try {
          const res = await readMilkViaBridge(currentSync.bridgeUrl);
          setDriveMilkRecords(res.records);
          setDriveMilkLoaded(true);
          updateSyncState((prev) => ({
            ...prev,
            folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
            milkWebViewLink: res.fileUrl || prev.milkWebViewLink,
          }));
          if (!silentIfMissing) {
            showFeedback(
              'success',
              `Se cargaron ${res.records.length} registros de leche desde Google Drive.`
            );
          }
        } catch (err) {
          if (!silentIfMissing) {
            showFeedback(
              'error',
              err instanceof Error
                ? err.message
                : 'No se pudo leer el historial de leche desde Drive.'
            );
          }
        } finally {
          setIsLoadingDriveMilk(false);
        }
        return;
      }

      const token = getAccessToken();
      if (!token) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-milk'});
        }
        return;
      }

      setIsLoadingDriveMilk(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: MILK_EXCEL_FILENAME,
          existingFileId: currentSync.milkFileId,
        });

        if (!meta) {
          setDriveMilkRecords([]);
          setDriveMilkLoaded(true);
          if (!silentIfMissing) {
            showFeedback(
              'info',
              'Aún no existe el archivo de leche en Google Drive. Se creará cuando guardes y actualices.'
            );
          }
          return;
        }

        const buffer = await downloadDriveExcelBuffer(token, meta.id);
        const extracted = parseMilkWorkbookBuffer(buffer);
        setDriveMilkRecords(extracted);
        setDriveMilkLoaded(true);

        updateSyncState((prev) => ({
          ...prev,
          milkFileId: meta.id,
          milkWebViewLink: meta.webViewLink || prev.milkWebViewLink,
          milkOwnerEmail:
            meta.owners?.[0]?.emailAddress || prev.milkOwnerEmail,
        }));

        if (!silentIfMissing) {
          showFeedback(
            'success',
            `Se cargaron ${extracted.length} registros de leche desde Google Drive.`
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearAccessToken();
          setHasAccessToken(false);
          if (!silentIfMissing) {
            setAuthPromptAction({kind: 'load-milk'});
            showFeedback('error', err.message);
          }
        } else if (!silentIfMissing) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo de leche desde Google Drive.'
          );
        }
      } finally {
        setIsLoadingDriveMilk(false);
      }
    },
    [isOnline, showFeedback, updateSyncState]
  );

  // --- Extraer historial de gastos desde Google Drive (solo Propietario) ---
  const loadDriveExpenses = useCallback(
    async (silentIfMissing = false) => {
      if (isWorkerMode) return;
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar los gastos en Google Drive.'
          );
        }
        return;
      }

      const currentSync = loadSyncState();
      if (currentSync.bridgeUrl) {
        setIsLoadingDriveExpenses(true);
        try {
          const res = await readExpensesViaBridge(currentSync.bridgeUrl);
          setDriveExpenses(res.records);
          setDriveExpensesLoaded(true);
          updateSyncState((prev) => ({
            ...prev,
            folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
            expensesWebViewLink: res.fileUrl || prev.expensesWebViewLink,
          }));
          if (!silentIfMissing) {
            showFeedback(
              'success',
              `Se cargaron ${res.records.length} gastos desde Google Drive.`
            );
          }
        } catch (err) {
          if (!silentIfMissing) {
            showFeedback(
              'error',
              err instanceof Error
                ? err.message
                : 'No se pudo leer el archivo de gastos desde Drive.'
            );
          }
        } finally {
          setIsLoadingDriveExpenses(false);
        }
        return;
      }

      const token = getAccessToken();
      if (!token) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-expenses'});
        }
        return;
      }

      setIsLoadingDriveExpenses(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: EXPENSES_EXCEL_FILENAME,
          existingFileId: currentSync.expensesFileId,
        });

        if (!meta) {
          setDriveExpenses([]);
          setDriveExpensesLoaded(true);
          if (!silentIfMissing) {
            showFeedback(
              'info',
              'Aún no existe el archivo de gastos en Google Drive. Se creará cuando guardes y actualices el primer gasto.'
            );
          }
          return;
        }

        const buffer = await downloadDriveExcelBuffer(token, meta.id);
        const extracted = parseExpensesWorkbookBuffer(buffer);
        setDriveExpenses(extracted);
        setDriveExpensesLoaded(true);

        updateSyncState((prev) => ({
          ...prev,
          expensesFileId: meta.id,
          expensesWebViewLink: meta.webViewLink || prev.expensesWebViewLink,
          expensesOwnerEmail:
            meta.owners?.[0]?.emailAddress || prev.expensesOwnerEmail,
        }));

        if (!silentIfMissing) {
          showFeedback(
            'success',
            `Se cargaron ${extracted.length} gastos desde Google Drive.`
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearAccessToken();
          setHasAccessToken(false);
          if (!silentIfMissing) {
            setAuthPromptAction({kind: 'load-expenses'});
            showFeedback('error', err.message);
          }
        } else if (!silentIfMissing) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo de gastos desde Google Drive.'
          );
        }
      } finally {
        setIsLoadingDriveExpenses(false);
      }
    },
    [isOnline, isWorkerMode, showFeedback, updateSyncState]
  );

  // --- Extraer historial de ingresos desde Google Drive (solo Propietario) ---
  const loadDriveIncomes = useCallback(
    async (silentIfMissing = false) => {
      if (isWorkerMode) return;
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar los ingresos en Google Drive.'
          );
        }
        return;
      }

      const currentSync = loadSyncState();
      if (currentSync.bridgeUrl) {
        setIsLoadingDriveIncomes(true);
        try {
          const res = await readIncomesViaBridge(currentSync.bridgeUrl);
          setDriveIncomes(res.records);
          setDriveIncomesLoaded(true);
          updateSyncState((prev) => ({
            ...prev,
            folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
            incomesWebViewLink: res.fileUrl || prev.incomesWebViewLink,
          }));
          if (!silentIfMissing) {
            showFeedback(
              'success',
              `Se cargaron ${res.records.length} ingresos desde Google Drive.`
            );
          }
        } catch (err) {
          if (!silentIfMissing) {
            showFeedback(
              'error',
              err instanceof Error
                ? err.message
                : 'No se pudo leer el archivo de ingresos desde Drive.'
            );
          }
        } finally {
          setIsLoadingDriveIncomes(false);
        }
        return;
      }

      const token = getAccessToken();
      if (!token) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-incomes'});
        }
        return;
      }

      setIsLoadingDriveIncomes(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: INCOMES_EXCEL_FILENAME,
          existingFileId: currentSync.incomesFileId,
        });

        if (!meta) {
          setDriveIncomes([]);
          setDriveIncomesLoaded(true);
          if (!silentIfMissing) {
            showFeedback(
              'info',
              'Aún no existe el archivo de ingresos en Google Drive. Se creará cuando guardes y actualices el primer ingreso.'
            );
          }
          return;
        }

        const buffer = await downloadDriveExcelBuffer(token, meta.id);
        const extracted = parseIncomesWorkbookBuffer(buffer);
        setDriveIncomes(extracted);
        setDriveIncomesLoaded(true);

        updateSyncState((prev) => ({
          ...prev,
          incomesFileId: meta.id,
          incomesWebViewLink: meta.webViewLink || prev.incomesWebViewLink,
          incomesOwnerEmail:
            meta.owners?.[0]?.emailAddress || prev.incomesOwnerEmail,
        }));

        if (!silentIfMissing) {
          showFeedback(
            'success',
            `Se cargaron ${extracted.length} ingresos desde Google Drive.`
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearAccessToken();
          setHasAccessToken(false);
          if (!silentIfMissing) {
            setAuthPromptAction({kind: 'load-incomes'});
            showFeedback('error', err.message);
          }
        } else if (!silentIfMissing) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo de ingresos desde Google Drive.'
          );
        }
      } finally {
        setIsLoadingDriveIncomes(false);
      }
    },
    [isOnline, isWorkerMode, showFeedback, updateSyncState]
  );

  const loadDriveInvestments = useCallback(
    async (silentIfMissing = false) => {
      if (isWorkerMode) return;
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar las inversiones en Google Drive.'
          );
        }
        return;
      }

      const currentSync = loadSyncState();
      if (currentSync.bridgeUrl) {
        setIsLoadingDriveInvestments(true);
        try {
          const res = await readInvestmentsViaBridge(currentSync.bridgeUrl);
          setDriveInvestments(res.records);
          setDriveInvestmentsLoaded(true);
          updateSyncState((prev) => ({
            ...prev,
            folderWebViewLink: res.folderUrl || prev.folderWebViewLink,
            investmentsWebViewLink: res.fileUrl || prev.investmentsWebViewLink,
          }));
          if (!silentIfMissing) {
            showFeedback(
              'success',
              `Se cargaron ${res.records.length} inversiones desde Google Drive.`
            );
          }
        } catch (err) {
          if (!silentIfMissing) {
            showFeedback(
              'error',
              err instanceof Error
                ? err.message
                : 'No se pudo leer el archivo de inversiones desde Drive.'
            );
          }
        } finally {
          setIsLoadingDriveInvestments(false);
        }
        return;
      }

      const token = getAccessToken();
      if (!token) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-investments'});
        }
        return;
      }

      setIsLoadingDriveInvestments(true);
      try {
        const meta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: INVESTMENTS_EXCEL_FILENAME,
          existingFileId: currentSync.investmentsFileId,
        });

        if (!meta) {
          setDriveInvestments([]);
          setDriveInvestmentsLoaded(true);
          if (!silentIfMissing) {
            showFeedback(
              'info',
              'Aún no existe el archivo de inversiones en Google Drive. Se creará cuando guardes y actualices la primera inversión.'
            );
          }
          return;
        }

        const buffer = await downloadDriveExcelBuffer(token, meta.id);
        const extracted = parseInvestmentsWorkbookBuffer(buffer);
        setDriveInvestments(extracted);
        setDriveInvestmentsLoaded(true);

        updateSyncState((prev) => ({
          ...prev,
          investmentsFileId: meta.id,
          investmentsWebViewLink:
            meta.webViewLink || prev.investmentsWebViewLink,
          investmentsOwnerEmail:
            meta.owners?.[0]?.emailAddress || prev.investmentsOwnerEmail,
        }));

        if (!silentIfMissing) {
          showFeedback(
            'success',
            `Se cargaron ${extracted.length} inversiones desde Google Drive.`
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearAccessToken();
          setHasAccessToken(false);
          if (!silentIfMissing) {
            setAuthPromptAction({kind: 'load-investments'});
            showFeedback('error', err.message);
          }
        } else if (!silentIfMissing) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo de inversiones desde Google Drive.'
          );
        }
      } finally {
        setIsLoadingDriveInvestments(false);
      }
    },
    [isOnline, isWorkerMode, showFeedback, updateSyncState]
  );

  const loadDriveFinances = useCallback(
    async (silentIfMissing = false) => {
      if (isWorkerMode) return;
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar los gastos e ingresos en Google Drive.'
          );
        }
        return;
      }
      const currentSync = loadSyncState();
      if (!currentSync.bridgeUrl && !getAccessToken()) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-finances'});
        }
        return;
      }
      await Promise.all([
        loadDriveMilk(true),
        loadDriveExpenses(silentIfMissing),
        loadDriveIncomes(silentIfMissing),
      ]);
    },
    [
      isOnline,
      isWorkerMode,
      loadDriveExpenses,
      loadDriveIncomes,
      loadDriveMilk,
      showFeedback,
    ]
  );

  const loadAllFinancialData = useCallback(
    async (silentIfMissing = false) => {
      if (isWorkerMode) return;
      if (!isOnline) {
        if (!silentIfMissing) {
          showFeedback(
            'info',
            'Necesitas conexión a internet para consultar los datos financieros en Google Drive.'
          );
        }
        return;
      }
      const currentSync = loadSyncState();
      if (!currentSync.bridgeUrl && !getAccessToken()) {
        if (!silentIfMissing) {
          setAuthPromptAction({kind: 'load-all-financial'});
        }
        return;
      }
      await Promise.all([
        loadDriveMilk(true),
        loadDriveExpenses(true),
        loadDriveIncomes(true),
        loadDriveInvestments(true),
      ]);
      if (!silentIfMissing) {
        showFeedback(
          'success',
          'Datos de leche, ingresos, gastos e inversiones actualizados desde Google Drive.'
        );
      }
    },
    [
      isOnline,
      isWorkerMode,
      loadDriveExpenses,
      loadDriveIncomes,
      loadDriveInvestments,
      loadDriveMilk,
      showFeedback,
    ]
  );

  // Cargar automáticamente leche desde Drive al entrar a "Leche Diaria" (Propietario)
  useEffect(() => {
    if (
      !isWorkerMode &&
      activeTab === 'leche' &&
      (hasAccessToken || Boolean(syncState.bridgeUrl)) &&
      isOnline &&
      !driveMilkLoaded &&
      !isLoadingDriveMilk
    ) {
      void loadDriveMilk(true);
    }
  }, [
    activeTab,
    driveMilkLoaded,
    hasAccessToken,
    isLoadingDriveMilk,
    isOnline,
    isWorkerMode,
    loadDriveMilk,
    syncState.bridgeUrl,
  ]);

  // Cargar automáticamente vacas y crías desde Drive al entrar a "Vacas" solo en modo Propietario
  useEffect(() => {
    if (
      !isWorkerMode &&
      activeTab === 'vacas' &&
      (hasAccessToken || Boolean(syncState.bridgeUrl)) &&
      isOnline
    ) {
      if (!driveCowsLoaded && !isLoadingDriveCows) {
        void loadDriveCows(true);
      }
      if (!driveCalvesLoaded && !isLoadingDriveCalves) {
        void loadDriveCalves(true);
      }
    }
  }, [
    activeTab,
    driveCalvesLoaded,
    driveCowsLoaded,
    hasAccessToken,
    isLoadingDriveCalves,
    isLoadingDriveCows,
    isOnline,
    isWorkerMode,
    loadDriveCalves,
    loadDriveCows,
    syncState.bridgeUrl,
  ]);

  // Cargar automáticamente leche, gastos e ingresos desde Drive al entrar a "Gastos" (Propietario)
  useEffect(() => {
    if (
      !isWorkerMode &&
      activeTab === 'gastos' &&
      (hasAccessToken || Boolean(syncState.bridgeUrl)) &&
      isOnline
    ) {
      if (!driveMilkLoaded && !isLoadingDriveMilk) {
        void loadDriveMilk(true);
      }
      if (!driveExpensesLoaded && !isLoadingDriveExpenses) {
        void loadDriveExpenses(true);
      }
      if (!driveIncomesLoaded && !isLoadingDriveIncomes) {
        void loadDriveIncomes(true);
      }
    }
  }, [
    activeTab,
    driveExpensesLoaded,
    driveIncomesLoaded,
    driveMilkLoaded,
    hasAccessToken,
    isLoadingDriveExpenses,
    isLoadingDriveIncomes,
    isLoadingDriveMilk,
    isOnline,
    isWorkerMode,
    loadDriveExpenses,
    loadDriveIncomes,
    loadDriveMilk,
    syncState.bridgeUrl,
  ]);

  // Cargar automáticamente inversiones desde Drive al entrar a "Inversiones" (Propietario)
  useEffect(() => {
    if (
      !isWorkerMode &&
      activeTab === 'inversiones' &&
      (hasAccessToken || Boolean(syncState.bridgeUrl)) &&
      isOnline &&
      !driveInvestmentsLoaded &&
      !isLoadingDriveInvestments
    ) {
      void loadDriveInvestments(true);
    }
  }, [
    activeTab,
    driveInvestmentsLoaded,
    hasAccessToken,
    isLoadingDriveInvestments,
    isOnline,
    isWorkerMode,
    loadDriveInvestments,
    syncState.bridgeUrl,
  ]);

  // Cargar automáticamente toda la información financiera al entrar a "Gestión financiera" (Propietario)
  useEffect(() => {
    if (
      !isWorkerMode &&
      activeTab === 'finanzas' &&
      (hasAccessToken || Boolean(syncState.bridgeUrl)) &&
      isOnline
    ) {
      if (!driveMilkLoaded && !isLoadingDriveMilk) {
        void loadDriveMilk(true);
      }
      if (!driveExpensesLoaded && !isLoadingDriveExpenses) {
        void loadDriveExpenses(true);
      }
      if (!driveIncomesLoaded && !isLoadingDriveIncomes) {
        void loadDriveIncomes(true);
      }
      if (!driveInvestmentsLoaded && !isLoadingDriveInvestments) {
        void loadDriveInvestments(true);
      }
    }
  }, [
    activeTab,
    driveExpensesLoaded,
    driveIncomesLoaded,
    driveInvestmentsLoaded,
    driveMilkLoaded,
    hasAccessToken,
    isLoadingDriveExpenses,
    isLoadingDriveIncomes,
    isLoadingDriveInvestments,
    isLoadingDriveMilk,
    isOnline,
    isWorkerMode,
    loadDriveExpenses,
    loadDriveIncomes,
    loadDriveInvestments,
    loadDriveMilk,
    syncState.bridgeUrl,
  ]);

  // --- Operaciones locales de Leche ---
  const queueMilkChangeLocally = useCallback(
    (input: {
      localId?: string;
      date: string;
      liters: number;
      usesCurrentDate: boolean;
    }) => {
      const now = new Date().toISOString();
      let updatedList: LocalMilkChange[] = [];
      setLocalMilkChanges((prev) => {
        updatedList = input.localId
          ? prev.map((item) =>
              item.id === input.localId
                ? {
                    ...item,
                    date: input.date,
                    liters: input.liters,
                    usesCurrentDate: input.usesCurrentDate,
                    updatedAt: now,
                  }
                : item
            )
          : [
              {
                id: createRecordId(),
                action: 'upsert',
                date: input.date,
                liters: input.liters,
                usesCurrentDate: input.usesCurrentDate,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ];
        saveLocalMilkChanges(updatedList);
        return updatedList;
      });

      updateSyncState((prev) => ({
        ...prev,
        milkPendingSync: true,
      }));

      return updatedList;
    },
    [updateSyncState]
  );

  const handleSaveMilkLocalOnly = (input: {
    localId?: string;
    date: string;
    liters: number;
    usesCurrentDate: boolean;
  }) => {
    queueMilkChangeLocally(input);
    showFeedback(
      'success',
      input.localId
        ? 'Registro pendiente actualizado en el celular.'
        : 'Litros de leche guardados en el almacenamiento interno del celular.'
    );
  };

  // --- Operaciones locales de Vacas ---
  const queueCowChangeLocally = useCallback(
    (input: {
      localId?: string;
      previousName?: string;
      name: string;
      lastCalvingDate: string;
    }) => {
      const now = new Date().toISOString();
      setLocalCowChanges((prev) => {
        let next: LocalCowChange[];
        if (input.localId) {
          next = prev.map((c) =>
            c.id === input.localId
              ? {
                  ...c,
                  action: 'upsert',
                  name: input.name,
                  previousName: input.previousName ?? c.previousName,
                  lastCalvingDate: input.lastCalvingDate,
                  updatedAt: now,
                }
              : c
          );
        } else if (input.previousName) {
          const prevNorm = normalizeCowName(input.previousName);
          const existingEdit = prev.find(
            (c) =>
              c.action === 'upsert' &&
              normalizeCowName(c.previousName || c.name) === prevNorm
          );
          if (existingEdit) {
            next = prev.map((c) =>
              c.id === existingEdit.id
                ? {
                    ...c,
                    name: input.name,
                    lastCalvingDate: input.lastCalvingDate,
                    updatedAt: now,
                  }
                : c
            );
          } else {
            next = [
              {
                id: createRecordId(),
                action: 'upsert',
                name: input.name,
                previousName: input.previousName,
                lastCalvingDate: input.lastCalvingDate,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ];
          }
        } else {
          next = [
            {
              id: createRecordId(),
              action: 'upsert',
              name: input.name,
              lastCalvingDate: input.lastCalvingDate,
              createdAt: now,
              updatedAt: now,
            },
            ...prev,
          ];
        }
        saveLocalCowChanges(next);
        return next;
      });

      updateSyncState((prev) => ({
        ...prev,
        cowsPendingSync: true,
      }));
    },
    [updateSyncState]
  );

  const handleSaveCowLocalOnly = (input: {
    localId?: string;
    previousName?: string;
    name: string;
    lastCalvingDate: string;
  }) => {
    queueCowChangeLocally(input);
    showFeedback(
      'success',
      input.localId || input.previousName
        ? `Edición de "${input.name}" guardada en el celular.`
        : `Vaca "${input.name}" guardada en el almacenamiento interno del celular.`
    );
  };

  // --- Operaciones locales de Crías ---
  const queueCalfChangeLocally = useCallback(
    (input: {
      localId?: string;
      previousName?: string;
      name: string;
      birthDate: string;
      motherName?: string;
    }) => {
      const now = new Date().toISOString();
      setLocalCalfChanges((prev) => {
        let next: LocalCalfChange[];
        if (input.localId) {
          next = prev.map((c) =>
            c.id === input.localId
              ? {
                  ...c,
                  action: 'upsert',
                  name: input.name,
                  previousName: input.previousName ?? c.previousName,
                  birthDate: input.birthDate,
                  motherName: input.motherName,
                  updatedAt: now,
                }
              : c
          );
        } else if (input.previousName) {
          const prevNorm = normalizeCowName(input.previousName);
          const existingEdit = prev.find(
            (c) =>
              c.action === 'upsert' &&
              normalizeCowName(c.previousName || c.name) === prevNorm
          );
          if (existingEdit) {
            next = prev.map((c) =>
              c.id === existingEdit.id
                ? {
                    ...c,
                    name: input.name,
                    birthDate: input.birthDate,
                    motherName: input.motherName,
                    updatedAt: now,
                  }
                : c
            );
          } else {
            next = [
              {
                id: createRecordId(),
                action: 'upsert',
                name: input.name,
                previousName: input.previousName,
                birthDate: input.birthDate,
                motherName: input.motherName,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ];
          }
        } else {
          next = [
            {
              id: createRecordId(),
              action: 'upsert',
              name: input.name,
              birthDate: input.birthDate,
              motherName: input.motherName,
              createdAt: now,
              updatedAt: now,
            },
            ...prev,
          ];
        }
        saveLocalCalfChanges(next);
        return next;
      });

      updateSyncState((prev) => ({
        ...prev,
        calvesPendingSync: true,
      }));
    },
    [updateSyncState]
  );

  const handleSaveCalfLocalOnly = (input: {
    localId?: string;
    previousName?: string;
    name: string;
    birthDate: string;
    motherName?: string;
  }) => {
    queueCalfChangeLocally(input);
    showFeedback(
      'success',
      input.localId || input.previousName
        ? `Edición de la cría "${input.name}" guardada en el celular.`
        : `Cría "${input.name}" guardada en el almacenamiento interno del celular.`
    );
  };

  // --- Operaciones locales de Gastos (solo Propietario) ---
  const queueExpenseChangeLocally = useCallback(
    (input: {
      localId?: string;
      date: string;
      category: ExpenseCategory;
      customName?: string;
      concept: string;
      amount: number;
    }) => {
      if (isWorkerMode) return;
      const now = new Date().toISOString();
      setLocalExpenseChanges((prev) => {
        const next: LocalExpenseChange[] = input.localId
          ? prev.map((item) =>
              item.id === input.localId
                ? {
                    ...item,
                    date: input.date,
                    category: input.category,
                    customName: input.customName,
                    concept: input.concept,
                    amount: input.amount,
                    updatedAt: now,
                  }
                : item
            )
          : [
              {
                id: createRecordId(),
                action: 'upsert',
                date: input.date,
                category: input.category,
                customName: input.customName,
                concept: input.concept,
                amount: input.amount,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ];
        saveLocalExpenseChanges(next);
        return next;
      });

      updateSyncState((prev) => ({
        ...prev,
        expensesPendingSync: true,
      }));
    },
    [isWorkerMode, updateSyncState]
  );

  const handleSaveExpenseLocalOnly = (input: {
    localId?: string;
    date: string;
    category: ExpenseCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => {
    queueExpenseChangeLocally(input);
    showFeedback(
      'success',
      input.localId
        ? `Gasto "${input.concept}" actualizado en el celular.`
        : `Gasto "${input.concept}" guardado en el almacenamiento interno del celular.`
    );
  };

  // --- Operaciones locales de Ingresos (solo Propietario) ---
  const queueIncomeChangeLocally = useCallback(
    (input: {
      localId?: string;
      date: string;
      category: IncomeCategory;
      customName?: string;
      concept: string;
      amount: number;
    }) => {
      if (isWorkerMode) return;
      const now = new Date().toISOString();
      setLocalIncomeChanges((prev) => {
        const next: LocalIncomeChange[] = input.localId
          ? prev.map((item) =>
              item.id === input.localId
                ? {
                    ...item,
                    date: input.date,
                    category: input.category,
                    customName: input.customName,
                    concept: input.concept,
                    amount: input.amount,
                    updatedAt: now,
                  }
                : item
            )
          : [
              {
                id: createRecordId(),
                action: 'upsert',
                date: input.date,
                category: input.category,
                customName: input.customName,
                concept: input.concept,
                amount: input.amount,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ];
        saveLocalIncomeChanges(next);
        return next;
      });

      updateSyncState((prev) => ({
        ...prev,
        incomesPendingSync: true,
      }));
    },
    [isWorkerMode, updateSyncState]
  );

  const handleSaveIncomeLocalOnly = (input: {
    localId?: string;
    date: string;
    category: IncomeCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => {
    queueIncomeChangeLocally(input);
    showFeedback(
      'success',
      input.localId
        ? `Ingreso "${input.concept}" actualizado en el celular.`
        : `Ingreso "${input.concept}" guardado en el almacenamiento interno del celular.`
    );
  };

  // --- Operaciones locales de Inversiones (solo Propietario) ---
  const queueInvestmentChangeLocally = useCallback(
    (input: {
      localId?: string;
      date: string;
      category: InvestmentCategory;
      concept: string;
      purchaseAmount: number;
      adjustmentType: InvestmentAdjustmentType;
      monthlyAdjustment: number;
    }) => {
      if (isWorkerMode) return;
      const now = new Date().toISOString();
      setLocalInvestmentChanges((prev) => {
        const next: LocalInvestmentChange[] = input.localId
          ? prev.map((item) =>
              item.id === input.localId
                ? {
                    ...item,
                    date: input.date,
                    category: input.category,
                    concept: input.concept,
                    purchaseAmount: input.purchaseAmount,
                    adjustmentType: input.adjustmentType,
                    monthlyAdjustment: input.monthlyAdjustment,
                    updatedAt: now,
                  }
                : item
            )
          : [
              {
                id: createRecordId(),
                action: 'upsert',
                date: input.date,
                category: input.category,
                concept: input.concept,
                purchaseAmount: input.purchaseAmount,
                adjustmentType: input.adjustmentType,
                monthlyAdjustment: input.monthlyAdjustment,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ];
        saveLocalInvestmentChanges(next);
        return next;
      });

      updateSyncState((prev) => ({
        ...prev,
        investmentsPendingSync: true,
      }));
    },
    [isWorkerMode, updateSyncState]
  );

  const handleSaveInvestmentLocalOnly = (input: {
    localId?: string;
    date: string;
    category: InvestmentCategory;
    concept: string;
    purchaseAmount: number;
    adjustmentType: InvestmentAdjustmentType;
    monthlyAdjustment: number;
  }) => {
    queueInvestmentChangeLocally(input);
    showFeedback(
      'success',
      input.localId
        ? `Inversión "${input.concept}" actualizada en el celular.`
        : `Inversión "${input.concept}" guardada en el almacenamiento interno del celular.`
    );
  };

  // --- Eliminación directa en Drive o en cola local ---
  const executeImmediateDriveCowDelete = async (cow: CowRecord) => {
    const currentSync = loadSyncState();
    if (currentSync.bridgeUrl) {
      setIsSyncing(true);
      try {
        await deleteCowViaBridge(currentSync.bridgeUrl, cow);
        const targetNorm = normalizeCowName(cow.name);
        setLocalCowChanges((prev) => {
          const next = prev.filter(
            (c) => normalizeCowName(c.previousName || c.name) !== targetNorm
          );
          saveLocalCowChanges(next);
          return next;
        });
        setDriveCows((prev) =>
          prev.filter((c) => normalizeCowName(c.name) !== targetNorm)
        );
        setDriveCowsLoaded(true);
        updateSyncState((prev) => ({
          ...prev,
          lastCowsSyncAt: new Date().toISOString(),
          cowsPendingSync: loadLocalCowChanges().length > 0,
        }));
        showFeedback(
          'success',
          `Se eliminó a "${cow.name}" del registro en Google Drive.`
        );
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el animal en Google Drive.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'delete-drive-cow', item: cow});
      return;
    }

    setIsSyncing(true);
    try {
      const meta = await resolveOrDiscoverDriveFile({
        accessToken: token,
        filename: COWS_EXCEL_FILENAME,
        existingFileId: currentSync.cowsFileId,
      });

      let latestDriveCows = meta
        ? parseCowsWorkbookBuffer(
            await downloadDriveExcelBuffer(token, meta.id)
          )
        : driveCows;

      const targetNorm = normalizeCowName(cow.name);
      latestDriveCows = latestDriveCows.filter(
        (c) => normalizeCowName(c.name) !== targetNorm
      );

      const blob = buildCowsWorkbookBlob(latestDriveCows);
      const updatedFile = await syncExcelToGoogleDrive({
        accessToken: token,
        filename: COWS_EXCEL_FILENAME,
        blob,
        existingFileId: meta?.id || currentSync.cowsFileId,
      });

      // También removemos cualquier cambio local pendiente sobre esa vaca
      setLocalCowChanges((prev) => {
        const next = prev.filter(
          (c) => normalizeCowName(c.previousName || c.name) !== targetNorm
        );
        saveLocalCowChanges(next);
        return next;
      });

      setDriveCows(latestDriveCows);
      setDriveCowsLoaded(true);

      updateSyncState((prev) => ({
        ...prev,
        cowsFileId: updatedFile.id,
        cowsWebViewLink: updatedFile.webViewLink || prev.cowsWebViewLink,
        lastCowsSyncAt: new Date().toISOString(),
        cowsPendingSync: loadLocalCowChanges().length > 0,
      }));

      showFeedback(
        'success',
        `Se eliminó a "${cow.name}" del archivo Excel en Google Drive.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'delete-drive-cow', item: cow});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el animal en Google Drive.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const executeImmediateDriveCalfDelete = async (calf: CalfRecord) => {
    const currentSync = loadSyncState();
    if (currentSync.bridgeUrl) {
      setIsSyncing(true);
      try {
        await deleteCalfViaBridge(currentSync.bridgeUrl, calf);
        const targetNorm = normalizeCowName(calf.name);
        setLocalCalfChanges((prev) => {
          const next = prev.filter(
            (c) => normalizeCowName(c.previousName || c.name) !== targetNorm
          );
          saveLocalCalfChanges(next);
          return next;
        });
        setDriveCalves((prev) =>
          prev.filter((c) => normalizeCowName(c.name) !== targetNorm)
        );
        setDriveCalvesLoaded(true);
        updateSyncState((prev) => ({
          ...prev,
          lastCalvesSyncAt: new Date().toISOString(),
          calvesPendingSync: loadLocalCalfChanges().length > 0,
        }));
        showFeedback(
          'success',
          `Se eliminó la cría "${calf.name}" del registro en Google Drive.`
        );
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar la cría en Google Drive.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'delete-drive-calf', item: calf});
      return;
    }

    setIsSyncing(true);
    try {
      const meta = await resolveOrDiscoverDriveFile({
        accessToken: token,
        filename: CALVES_EXCEL_FILENAME,
        existingFileId: currentSync.calvesFileId,
      });

      let latestDriveCalves = meta
        ? parseCalvesWorkbookBuffer(
            await downloadDriveExcelBuffer(token, meta.id)
          )
        : driveCalves;

      const targetNorm = normalizeCowName(calf.name);
      latestDriveCalves = latestDriveCalves.filter(
        (c) => normalizeCowName(c.name) !== targetNorm
      );

      const blob = buildCalvesWorkbookBlob(latestDriveCalves);
      const updatedFile = await syncExcelToGoogleDrive({
        accessToken: token,
        filename: CALVES_EXCEL_FILENAME,
        blob,
        existingFileId: meta?.id || currentSync.calvesFileId,
      });

      setLocalCalfChanges((prev) => {
        const next = prev.filter(
          (c) => normalizeCowName(c.previousName || c.name) !== targetNorm
        );
        saveLocalCalfChanges(next);
        return next;
      });

      setDriveCalves(latestDriveCalves);
      setDriveCalvesLoaded(true);

      updateSyncState((prev) => ({
        ...prev,
        calvesFileId: updatedFile.id,
        calvesWebViewLink: updatedFile.webViewLink || prev.calvesWebViewLink,
        lastCalvesSyncAt: new Date().toISOString(),
        calvesPendingSync: loadLocalCalfChanges().length > 0,
      }));

      showFeedback(
        'success',
        `Se eliminó la cría "${calf.name}" del archivo Excel en Google Drive.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'delete-drive-calf', item: calf});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar la cría en Google Drive.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const executeImmediateDriveMilkDelete = async (record: MilkRecord) => {
    const currentSync = loadSyncState();
    if (currentSync.bridgeUrl) {
      setIsSyncing(true);
      try {
        await deleteMilkViaBridge(currentSync.bridgeUrl, record);
        setDriveMilkRecords((prev) => {
          const next = [...prev];
          const idx = next.findIndex(
            (r) =>
              r.date === record.date &&
              Math.abs(r.liters - record.liters) < 0.001
          );
          if (idx !== -1) next.splice(idx, 1);
          return next;
        });
        setDriveMilkLoaded(true);
        updateSyncState((prev) => ({
          ...prev,
          lastMilkSyncAt: new Date().toISOString(),
        }));
        showFeedback(
          'success',
          `Se eliminó el registro del ${record.date} en Google Drive.`
        );
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el registro en Google Drive.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'delete-drive-milk', item: record});
      return;
    }

    setIsSyncing(true);
    try {
      const meta = await resolveOrDiscoverDriveFile({
        accessToken: token,
        filename: MILK_EXCEL_FILENAME,
        existingFileId: currentSync.milkFileId,
      });

      const latestDriveMilk = meta
        ? parseMilkWorkbookBuffer(
            await downloadDriveExcelBuffer(token, meta.id)
          )
        : driveMilkRecords;

      const idx = latestDriveMilk.findIndex(
        (r) =>
          r.date === record.date &&
          Math.abs(r.liters - record.liters) < 0.001
      );
      if (idx !== -1) {
        latestDriveMilk.splice(idx, 1);
      }

      const blob = buildMilkWorkbookBlob(latestDriveMilk);
      const updatedFile = await syncExcelToGoogleDrive({
        accessToken: token,
        filename: MILK_EXCEL_FILENAME,
        blob,
        existingFileId: meta?.id || currentSync.milkFileId,
      });

      setDriveMilkRecords(latestDriveMilk);
      setDriveMilkLoaded(true);

      updateSyncState((prev) => ({
        ...prev,
        milkFileId: updatedFile.id,
        milkWebViewLink: updatedFile.webViewLink || prev.milkWebViewLink,
        lastMilkSyncAt: new Date().toISOString(),
      }));

      showFeedback(
        'success',
        `Se eliminó el registro del ${record.date} del archivo Excel en Google Drive.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'delete-drive-milk', item: record});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el registro en Google Drive.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const executeImmediateDriveExpenseDelete = async (record: ExpenseRecord) => {
    if (isWorkerMode) return;
    const currentSync = loadSyncState();
    if (currentSync.bridgeUrl) {
      setIsSyncing(true);
      try {
        await deleteExpenseViaBridge(currentSync.bridgeUrl, record);
        setDriveExpenses((prev) => {
          const next = [...prev];
          const idx = next.findIndex(
            (r) =>
              r.date === record.date &&
              r.concept.toLowerCase() === record.concept.toLowerCase() &&
              Math.abs(r.amount - record.amount) < 0.01
          );
          if (idx !== -1) next.splice(idx, 1);
          return next;
        });
        setDriveExpensesLoaded(true);
        updateSyncState((prev) => ({
          ...prev,
          lastExpensesSyncAt: new Date().toISOString(),
        }));
        showFeedback(
          'success',
          `Se eliminó el gasto "${record.concept}" en Google Drive.`
        );
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el gasto en Google Drive.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'delete-drive-expense', item: record});
      return;
    }

    setIsSyncing(true);
    try {
      const meta = await resolveOrDiscoverDriveFile({
        accessToken: token,
        filename: EXPENSES_EXCEL_FILENAME,
        existingFileId: currentSync.expensesFileId,
      });

      const latestDriveExpenses = meta
        ? parseExpensesWorkbookBuffer(
            await downloadDriveExcelBuffer(token, meta.id)
          )
        : [...driveExpenses];

      const idx = latestDriveExpenses.findIndex(
        (r) =>
          r.date === record.date &&
          r.concept.toLowerCase() === record.concept.toLowerCase() &&
          Math.abs(r.amount - record.amount) < 0.01
      );
      if (idx !== -1) {
        latestDriveExpenses.splice(idx, 1);
      }

      const blob = buildExpensesWorkbookBlob(latestDriveExpenses);
      const updatedFile = await syncExcelToGoogleDrive({
        accessToken: token,
        filename: EXPENSES_EXCEL_FILENAME,
        blob,
        existingFileId: meta?.id || currentSync.expensesFileId,
      });

      setDriveExpenses(latestDriveExpenses);
      setDriveExpensesLoaded(true);

      updateSyncState((prev) => ({
        ...prev,
        expensesFileId: updatedFile.id,
        expensesWebViewLink:
          updatedFile.webViewLink || prev.expensesWebViewLink,
        lastExpensesSyncAt: new Date().toISOString(),
      }));

      showFeedback(
        'success',
        `Se eliminó el gasto "${record.concept}" del archivo Excel en Google Drive.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'delete-drive-expense', item: record});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el gasto en Google Drive.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const executeImmediateDriveIncomeDelete = async (record: IncomeRecord) => {
    if (isWorkerMode) return;
    const currentSync = loadSyncState();
    if (currentSync.bridgeUrl) {
      setIsSyncing(true);
      try {
        await deleteIncomeViaBridge(currentSync.bridgeUrl, record);
        setDriveIncomes((prev) => {
          const next = [...prev];
          const idx = next.findIndex(
            (r) =>
              r.date === record.date &&
              r.concept.toLowerCase() === record.concept.toLowerCase() &&
              Math.abs(r.amount - record.amount) < 0.01
          );
          if (idx !== -1) next.splice(idx, 1);
          return next;
        });
        setDriveIncomesLoaded(true);
        updateSyncState((prev) => ({
          ...prev,
          lastIncomesSyncAt: new Date().toISOString(),
        }));
        showFeedback(
          'success',
          `Se eliminó el ingreso "${record.concept}" en Google Drive.`
        );
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el ingreso en Google Drive.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'delete-drive-income', item: record});
      return;
    }

    setIsSyncing(true);
    try {
      const meta = await resolveOrDiscoverDriveFile({
        accessToken: token,
        filename: INCOMES_EXCEL_FILENAME,
        existingFileId: currentSync.incomesFileId,
      });

      const latestDriveIncomes = meta
        ? parseIncomesWorkbookBuffer(
            await downloadDriveExcelBuffer(token, meta.id)
          )
        : [...driveIncomes];

      const idx = latestDriveIncomes.findIndex(
        (r) =>
          r.date === record.date &&
          r.concept.toLowerCase() === record.concept.toLowerCase() &&
          Math.abs(r.amount - record.amount) < 0.01
      );
      if (idx !== -1) {
        latestDriveIncomes.splice(idx, 1);
      }

      const blob = buildIncomesWorkbookBlob(latestDriveIncomes);
      const updatedFile = await syncExcelToGoogleDrive({
        accessToken: token,
        filename: INCOMES_EXCEL_FILENAME,
        blob,
        existingFileId: meta?.id || currentSync.incomesFileId,
      });

      setDriveIncomes(latestDriveIncomes);
      setDriveIncomesLoaded(true);

      updateSyncState((prev) => ({
        ...prev,
        incomesFileId: updatedFile.id,
        incomesWebViewLink:
          updatedFile.webViewLink || prev.incomesWebViewLink,
        lastIncomesSyncAt: new Date().toISOString(),
      }));

      showFeedback(
        'success',
        `Se eliminó el ingreso "${record.concept}" del archivo Excel en Google Drive.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'delete-drive-income', item: record});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el ingreso en Google Drive.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const executeImmediateDriveInvestmentDelete = async (
    record: InvestmentRecord
  ) => {
    if (isWorkerMode) return;
    const currentSync = loadSyncState();
    if (currentSync.bridgeUrl) {
      setIsSyncing(true);
      try {
        await deleteInvestmentViaBridge(currentSync.bridgeUrl, record);
        setDriveInvestments((prev) => {
          const next = [...prev];
          const idx = next.findIndex(
            (r) =>
              r.date === record.date &&
              r.concept.toLowerCase() === record.concept.toLowerCase() &&
              Math.abs(r.purchaseAmount - record.purchaseAmount) < 0.01
          );
          if (idx !== -1) next.splice(idx, 1);
          return next;
        });
        setDriveInvestmentsLoaded(true);
        updateSyncState((prev) => ({
          ...prev,
          lastInvestmentsSyncAt: new Date().toISOString(),
        }));
        showFeedback(
          'success',
          `Se eliminó la inversión "${record.concept}" en Google Drive.`
        );
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar la inversión en Google Drive.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'delete-drive-investment', item: record});
      return;
    }

    setIsSyncing(true);
    try {
      const meta = await resolveOrDiscoverDriveFile({
        accessToken: token,
        filename: INVESTMENTS_EXCEL_FILENAME,
        existingFileId: currentSync.investmentsFileId,
      });

      const latestDriveInvestments = meta
        ? parseInvestmentsWorkbookBuffer(
            await downloadDriveExcelBuffer(token, meta.id)
          )
        : [...driveInvestments];

      const idx = latestDriveInvestments.findIndex(
        (r) =>
          r.date === record.date &&
          r.concept.toLowerCase() === record.concept.toLowerCase() &&
          Math.abs(r.purchaseAmount - record.purchaseAmount) < 0.01
      );
      if (idx !== -1) {
        latestDriveInvestments.splice(idx, 1);
      }

      const blob = buildInvestmentsWorkbookBlob(latestDriveInvestments);
      const updatedFile = await syncExcelToGoogleDrive({
        accessToken: token,
        filename: INVESTMENTS_EXCEL_FILENAME,
        blob,
        existingFileId: meta?.id || currentSync.investmentsFileId,
      });

      setDriveInvestments(latestDriveInvestments);
      setDriveInvestmentsLoaded(true);

      updateSyncState((prev) => ({
        ...prev,
        investmentsFileId: updatedFile.id,
        investmentsWebViewLink:
          updatedFile.webViewLink || prev.investmentsWebViewLink,
        lastInvestmentsSyncAt: new Date().toISOString(),
      }));

      showFeedback(
        'success',
        `Se eliminó la inversión "${record.concept}" del archivo Excel en Google Drive.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'delete-drive-investment', item: record});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar la inversión en Google Drive.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteIntent) return;
    const intent = deleteIntent;
    setDeleteIntent(null);
    const hasSyncChannel = Boolean(
      getAccessToken() || loadSyncState().bridgeUrl
    );

    if (intent.kind === 'local-cow') {
      setLocalCowChanges((prev) => {
        const next = prev.filter((c) => c.id !== intent.item.id);
        saveLocalCowChanges(next);
        updateSyncState((s) => ({...s, cowsPendingSync: next.length > 0}));
        return next;
      });
      showFeedback(
        'info',
        `Se quitó "${intent.item.name}" de los pendientes del celular.`
      );
      return;
    }

    if (intent.kind === 'local-milk') {
      setLocalMilkChanges((prev) => {
        const next = prev.filter((r) => r.id !== intent.item.id);
        saveLocalMilkChanges(next);
        updateSyncState((s) => ({...s, milkPendingSync: next.length > 0}));
        return next;
      });
      showFeedback(
        'info',
        'Registro pendiente de leche eliminado del celular.'
      );
      return;
    }

    if (intent.kind === 'drive-cow') {
      if (isOnline && hasSyncChannel) {
        void executeImmediateDriveCowDelete(intent.item);
      } else {
        // Sin conexión: encolamos la eliminación para aplicarla cuando sincronice con Drive
        const now = new Date().toISOString();
        setLocalCowChanges((prev) => {
          const next: LocalCowChange[] = [
            ...prev.filter(
              (c) =>
                normalizeCowName(c.previousName || c.name) !==
                normalizeCowName(intent.item.name)
            ),
            {
              id: createRecordId(),
              action: 'delete',
              name: intent.item.name,
              lastCalvingDate: intent.item.lastCalvingDate,
              createdAt: now,
              updatedAt: now,
            },
          ];
          saveLocalCowChanges(next);
          return next;
        });
        updateSyncState((s) => ({...s, cowsPendingSync: true}));
        showFeedback(
          'info',
          `Eliminación de "${intent.item.name}" guardada en el celular. Se aplicará en Drive cuando actualices.`
        );
      }
      return;
    }

    if (intent.kind === 'local-calf') {
      setLocalCalfChanges((prev) => {
        const next = prev.filter((c) => c.id !== intent.item.id);
        saveLocalCalfChanges(next);
        updateSyncState((s) => ({...s, calvesPendingSync: next.length > 0}));
        return next;
      });
      showFeedback(
        'info',
        `Se quitó la cría "${intent.item.name}" de los pendientes del celular.`
      );
      return;
    }

    if (intent.kind === 'drive-calf') {
      if (isOnline && hasSyncChannel) {
        void executeImmediateDriveCalfDelete(intent.item);
      } else {
        const now = new Date().toISOString();
        setLocalCalfChanges((prev) => {
          const next: LocalCalfChange[] = [
            ...prev.filter(
              (c) =>
                normalizeCowName(c.previousName || c.name) !==
                normalizeCowName(intent.item.name)
            ),
            {
              id: createRecordId(),
              action: 'delete',
              name: intent.item.name,
              birthDate: intent.item.birthDate,
              motherName: intent.item.motherName,
              createdAt: now,
              updatedAt: now,
            },
          ];
          saveLocalCalfChanges(next);
          return next;
        });
        updateSyncState((s) => ({...s, calvesPendingSync: true}));
        showFeedback(
          'info',
          `Eliminación de la cría "${intent.item.name}" guardada en el celular. Se aplicará en Drive cuando actualices.`
        );
      }
      return;
    }

    if (intent.kind === 'local-expense') {
      setLocalExpenseChanges((prev) => {
        const next = prev.filter((r) => r.id !== intent.item.id);
        saveLocalExpenseChanges(next);
        updateSyncState((s) => ({...s, expensesPendingSync: next.length > 0}));
        return next;
      });
      showFeedback(
        'info',
        `Gasto pendiente "${intent.item.concept}" eliminado del celular.`
      );
      return;
    }

    if (intent.kind === 'drive-milk') {
      if (isOnline && hasSyncChannel) {
        void executeImmediateDriveMilkDelete(intent.item);
      } else {
        const now = new Date().toISOString();
        setLocalMilkChanges((prev) => {
          const next: LocalMilkChange[] = [
            ...prev,
            {
              id: createRecordId(),
              action: 'delete',
              date: intent.item.date,
              liters: intent.item.liters,
              usesCurrentDate: intent.item.usesCurrentDate,
              createdAt: now,
              updatedAt: now,
            },
          ];
          saveLocalMilkChanges(next);
          return next;
        });
        updateSyncState((s) => ({...s, milkPendingSync: true}));
        showFeedback(
          'info',
          'Eliminación guardada en el celular para aplicarla en Drive al conectar.'
        );
      }
      return;
    }

    if (intent.kind === 'local-income') {
      setLocalIncomeChanges((prev) => {
        const next = prev.filter((r) => r.id !== intent.item.id);
        saveLocalIncomeChanges(next);
        updateSyncState((s) => ({...s, incomesPendingSync: next.length > 0}));
        return next;
      });
      showFeedback(
        'info',
        `Ingreso pendiente "${intent.item.concept}" eliminado del celular.`
      );
      return;
    }

    if (intent.kind === 'drive-expense') {
      if (isOnline && hasSyncChannel) {
        void executeImmediateDriveExpenseDelete(intent.item);
      } else {
        const now = new Date().toISOString();
        setLocalExpenseChanges((prev) => {
          const next: LocalExpenseChange[] = [
            ...prev,
            {
              id: createRecordId(),
              action: 'delete',
              date: intent.item.date,
              category: intent.item.category,
              customName: intent.item.customName,
              concept: intent.item.concept,
              amount: intent.item.amount,
              createdAt: now,
              updatedAt: now,
            },
          ];
          saveLocalExpenseChanges(next);
          return next;
        });
        updateSyncState((s) => ({...s, expensesPendingSync: true}));
        showFeedback(
          'info',
          'Eliminación de gasto guardada en el celular para aplicarla en Drive al conectar.'
        );
      }
      return;
    }

    if (intent.kind === 'drive-income') {
      if (isOnline && hasSyncChannel) {
        void executeImmediateDriveIncomeDelete(intent.item);
      } else {
        const now = new Date().toISOString();
        setLocalIncomeChanges((prev) => {
          const next: LocalIncomeChange[] = [
            ...prev,
            {
              id: createRecordId(),
              action: 'delete',
              date: intent.item.date,
              category: intent.item.category,
              customName: intent.item.customName,
              concept: intent.item.concept,
              amount: intent.item.amount,
              createdAt: now,
              updatedAt: now,
            },
          ];
          saveLocalIncomeChanges(next);
          return next;
        });
        updateSyncState((s) => ({...s, incomesPendingSync: true}));
        showFeedback(
          'info',
          'Eliminación de ingreso guardada en el celular para aplicarla en Drive al conectar.'
        );
      }
      return;
    }

    if (intent.kind === 'local-investment') {
      setLocalInvestmentChanges((prev) => {
        const next = prev.filter((r) => r.id !== intent.item.id);
        saveLocalInvestmentChanges(next);
        updateSyncState((s) => ({
          ...s,
          investmentsPendingSync: next.length > 0,
        }));
        return next;
      });
      showFeedback(
        'info',
        `Inversión pendiente "${intent.item.concept}" eliminada del celular.`
      );
      return;
    }

    if (intent.kind === 'drive-investment') {
      if (isOnline && hasSyncChannel) {
        void executeImmediateDriveInvestmentDelete(intent.item);
      } else {
        const now = new Date().toISOString();
        setLocalInvestmentChanges((prev) => {
          const next: LocalInvestmentChange[] = [
            ...prev,
            {
              id: createRecordId(),
              action: 'delete',
              date: intent.item.date,
              category: intent.item.category,
              concept: intent.item.concept,
              purchaseAmount: intent.item.purchaseAmount,
              adjustmentType: intent.item.adjustmentType,
              monthlyAdjustment: intent.item.monthlyAdjustment,
              createdAt: now,
              updatedAt: now,
            },
          ];
          saveLocalInvestmentChanges(next);
          return next;
        });
        updateSyncState((s) => ({...s, investmentsPendingSync: true}));
        showFeedback(
          'info',
          'Eliminación de inversión guardada en el celular para aplicarla en Drive al conectar.'
        );
      }
    }
  };

  // --- Flujo de Google Drive (Sync + borrado automático de memoria del celular) ---
  const initiateDriveSync = useCallback(
    (target: SyncTarget) => {
      if (!isOnline) {
        showFeedback(
          'info',
          'Los datos quedaron guardados en el celular. Conéctate a internet para actualizar los archivos en Google Drive.'
        );
        return;
      }
      const currentSync = loadSyncState();
      const token = getAccessToken();
      if (!currentSync.bridgeUrl && !token) {
        setAuthPromptAction({kind: 'sync', target});
        return;
      }
      setPendingSyncTarget(target);
    },
    [isOnline, showFeedback]
  );

  const handleSaveAndUpdateMilk = (input?: {
    localId?: string;
    date: string;
    liters: number;
    usesCurrentDate: boolean;
  }) => {
    if (input) {
      queueMilkChangeLocally(input);
    }
    initiateDriveSync('milk');
  };

  const handleSaveAndUpdateCows = (input?: {
    localId?: string;
    previousName?: string;
    name: string;
    lastCalvingDate: string;
  }) => {
    if (input) {
      queueCowChangeLocally(input);
    }
    initiateDriveSync('cows');
  };

  const handleSaveAndUpdateCalves = (input?: {
    localId?: string;
    previousName?: string;
    name: string;
    birthDate: string;
    motherName?: string;
  }) => {
    if (input) {
      queueCalfChangeLocally(input);
    }
    initiateDriveSync('calves');
  };

  const handleSaveAndUpdateFinances = (input?: {
    kind: 'expense' | 'income';
    localId?: string;
    date: string;
    category: ExpenseCategory | IncomeCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => {
    if (isWorkerMode) return;
    const hasPendingExp = loadLocalExpenseChanges().length > 0;
    const hasPendingInc = loadLocalIncomeChanges().length > 0;

    if (input) {
      if (input.kind === 'expense') {
        queueExpenseChangeLocally({
          localId: input.localId,
          date: input.date,
          category: input.category as ExpenseCategory,
          customName: input.customName,
          concept: input.concept,
          amount: input.amount,
        });
        initiateDriveSync(hasPendingInc ? 'finances' : 'expenses');
      } else {
        queueIncomeChangeLocally({
          localId: input.localId,
          date: input.date,
          category: input.category as IncomeCategory,
          customName: input.customName,
          concept: input.concept,
          amount: input.amount,
        });
        initiateDriveSync(hasPendingExp ? 'finances' : 'incomes');
      }
      return;
    }

    if (hasPendingExp && hasPendingInc) {
      initiateDriveSync('finances');
    } else if (hasPendingInc) {
      initiateDriveSync('incomes');
    } else {
      initiateDriveSync('expenses');
    }
  };

  const handleSaveAndUpdateInvestments = (input?: {
    localId?: string;
    date: string;
    category: InvestmentCategory;
    concept: string;
    purchaseAmount: number;
    adjustmentType: InvestmentAdjustmentType;
    monthlyAdjustment: number;
  }) => {
    if (isWorkerMode) return;
    if (input) {
      queueInvestmentChangeLocally(input);
    }
    initiateDriveSync('investments');
  };

  const handleExecuteDriveSync = async () => {
    if (!pendingSyncTarget) return;
    const latestSync = loadSyncState();
    const bridgeUrl = latestSync.bridgeUrl;
    const token = getAccessToken();

    if (!bridgeUrl && !token) {
      const target = pendingSyncTarget;
      setPendingSyncTarget(null);
      setAuthPromptAction({kind: 'sync', target});
      return;
    }

    setIsSyncing(true);
    const target = pendingSyncTarget;

    try {
      const nowISO = new Date().toISOString();
      const syncMilk =
        target === 'milk' || target === 'both' || target === 'all';
      const syncCows =
        target === 'cows' || target === 'both' || target === 'all';
      const syncCalves =
        target === 'calves' || target === 'both' || target === 'all';
      const syncExpenses =
        !isWorkerMode &&
        (target === 'expenses' || target === 'finances' || target === 'all');
      const syncIncomes =
        !isWorkerMode &&
        (target === 'incomes' || target === 'finances' || target === 'all');
      const syncInvestments =
        !isWorkerMode && (target === 'investments' || target === 'all');

      let skippedDuplicates: string[] = [];

      // Ruta directa sin inicio de sesión en Google (Apps Script Web App)
      if (bridgeUrl) {
        let bridgeFolderUrl = latestSync.folderWebViewLink;
        let bridgeMilkUrl = latestSync.milkWebViewLink;
        let bridgeCowsUrl = latestSync.cowsWebViewLink;
        let bridgeCalvesUrl = latestSync.calvesWebViewLink;
        let bridgeExpensesUrl = latestSync.expensesWebViewLink;
        let bridgeIncomesUrl = latestSync.incomesWebViewLink;
        let bridgeInvestmentsUrl = latestSync.investmentsWebViewLink;

        if (syncMilk) {
          const pendingMilk = loadLocalMilkChanges();
          const res = await syncMilkViaBridge(
            bridgeUrl,
            pendingMilk,
            !isWorkerMode
          );
          if (res.folderUrl) bridgeFolderUrl = res.folderUrl;
          if (res.fileUrl) bridgeMilkUrl = res.fileUrl;
          clearLocalMilkChanges();
          setLocalMilkChanges([]);
          if (!isWorkerMode) {
            try {
              const refreshed = await readMilkViaBridge(bridgeUrl);
              setDriveMilkRecords(refreshed.records);
              setDriveMilkLoaded(true);
            } catch {
              setDriveMilkRecords((prev) =>
                applyMilkChangesToDriveList(prev, pendingMilk)
              );
              setDriveMilkLoaded(true);
            }
          }
        }

        if (syncCows) {
          const pendingCows = loadLocalCowChanges();
          const res = await syncCowsViaBridge(
            bridgeUrl,
            pendingCows,
            !isWorkerMode
          );
          skippedDuplicates = res.skippedDuplicates || [];
          if (res.folderUrl) bridgeFolderUrl = res.folderUrl;
          if (res.fileUrl) bridgeCowsUrl = res.fileUrl;
          clearLocalCowChanges();
          setLocalCowChanges([]);
          if (!isWorkerMode) {
            try {
              const refreshed = await readCowsViaBridge(bridgeUrl);
              setDriveCows(refreshed.records);
              setDriveCowsLoaded(true);
            } catch {
              const applied = applyCowChangesToDriveList(
                driveCows,
                pendingCows
              );
              setDriveCows(applied.updatedCows);
              setDriveCowsLoaded(true);
            }
          }
        }

        if (syncCalves) {
          const pendingCalves = loadLocalCalfChanges();
          const res = await syncCalvesViaBridge(
            bridgeUrl,
            pendingCalves,
            !isWorkerMode
          );
          skippedDuplicates = [
            ...skippedDuplicates,
            ...(res.skippedDuplicates || []),
          ];
          if (res.folderUrl) bridgeFolderUrl = res.folderUrl;
          if (res.fileUrl) bridgeCalvesUrl = res.fileUrl;
          clearLocalCalfChanges();
          setLocalCalfChanges([]);
          if (!isWorkerMode) {
            try {
              const refreshed = await readCalvesViaBridge(bridgeUrl);
              setDriveCalves(refreshed.records);
              setDriveCalvesLoaded(true);
            } catch {
              const applied = applyCalfChangesToDriveList(
                driveCalves,
                pendingCalves
              );
              setDriveCalves(applied.updatedCalves);
              setDriveCalvesLoaded(true);
            }
          }
        }

        if (syncExpenses) {
          const pendingExpenses = loadLocalExpenseChanges();
          const res = await syncExpensesViaBridge(bridgeUrl, pendingExpenses);
          if (res.folderUrl) bridgeFolderUrl = res.folderUrl;
          if (res.fileUrl) bridgeExpensesUrl = res.fileUrl;
          clearLocalExpenseChanges();
          setLocalExpenseChanges([]);
          try {
            const refreshed = await readExpensesViaBridge(bridgeUrl);
            setDriveExpenses(refreshed.records);
            setDriveExpensesLoaded(true);
          } catch {
            setDriveExpenses((prev) =>
              applyExpenseChangesToDriveList(prev, pendingExpenses)
            );
            setDriveExpensesLoaded(true);
          }
        }

        if (syncIncomes) {
          const pendingIncomes = loadLocalIncomeChanges();
          const res = await syncIncomesViaBridge(bridgeUrl, pendingIncomes);
          if (res.folderUrl) bridgeFolderUrl = res.folderUrl;
          if (res.fileUrl) bridgeIncomesUrl = res.fileUrl;
          clearLocalIncomeChanges();
          setLocalIncomeChanges([]);
          try {
            const refreshed = await readIncomesViaBridge(bridgeUrl);
            setDriveIncomes(refreshed.records);
            setDriveIncomesLoaded(true);
          } catch {
            setDriveIncomes((prev) =>
              applyIncomeChangesToDriveList(prev, pendingIncomes)
            );
            setDriveIncomesLoaded(true);
          }
        }

        if (syncInvestments) {
          const pendingInvestments = loadLocalInvestmentChanges();
          const res = await syncInvestmentsViaBridge(
            bridgeUrl,
            pendingInvestments
          );
          if (res.folderUrl) bridgeFolderUrl = res.folderUrl;
          if (res.fileUrl) bridgeInvestmentsUrl = res.fileUrl;
          clearLocalInvestmentChanges();
          setLocalInvestmentChanges([]);
          try {
            const refreshed = await readInvestmentsViaBridge(bridgeUrl);
            setDriveInvestments(refreshed.records);
            setDriveInvestmentsLoaded(true);
          } catch {
            setDriveInvestments((prev) =>
              applyInvestmentChangesToDriveList(prev, pendingInvestments)
            );
            setDriveInvestmentsLoaded(true);
          }
        }

        const nextState: DriveSyncState = {
          ...latestSync,
          folderWebViewLink: bridgeFolderUrl,
          milkWebViewLink: bridgeMilkUrl,
          cowsWebViewLink: bridgeCowsUrl,
          calvesWebViewLink: bridgeCalvesUrl,
          expensesWebViewLink: bridgeExpensesUrl,
          incomesWebViewLink: bridgeIncomesUrl,
          investmentsWebViewLink: bridgeInvestmentsUrl,
          ...(syncMilk
            ? {lastMilkSyncAt: nowISO, milkPendingSync: false}
            : {}),
          ...(syncCows
            ? {lastCowsSyncAt: nowISO, cowsPendingSync: false}
            : {}),
          ...(syncCalves
            ? {lastCalvesSyncAt: nowISO, calvesPendingSync: false}
            : {}),
          ...(syncExpenses
            ? {lastExpensesSyncAt: nowISO, expensesPendingSync: false}
            : {}),
          ...(syncIncomes
            ? {lastIncomesSyncAt: nowISO, incomesPendingSync: false}
            : {}),
          ...(syncInvestments
            ? {lastInvestmentsSyncAt: nowISO, investmentsPendingSync: false}
            : {}),
        };
        setSyncState(nextState);
        saveSyncState(nextState);
        setPendingSyncTarget(null);

        if (skippedDuplicates.length > 0) {
          showFeedback(
            'info',
            `Drive actualizado y memoria del celular limpiada. Nota: ${skippedDuplicates.join(
              ', '
            )} ya estaba(n) registrada(s) y no se duplicaron.`
          );
        } else if (target === 'milk') {
          showFeedback(
            'success',
            'Registros de leche actualizados en Drive sin pedir cuenta Google y borrados del celular.'
          );
        } else if (target === 'cows') {
          showFeedback(
            'success',
            'Registros de animales actualizados en Drive sin pedir cuenta Google y borrados del celular.'
          );
        } else if (target === 'calves') {
          showFeedback(
            'success',
            'Registros de crías actualizados en Drive sin pedir cuenta Google y borrados del celular.'
          );
        } else if (target === 'expenses') {
          showFeedback(
            'success',
            'Gastos actualizados en Drive sin pedir cuenta Google y borrados del celular.'
          );
        } else if (target === 'incomes') {
          showFeedback(
            'success',
            'Ingresos actualizados en Drive sin pedir cuenta Google y borrados del celular.'
          );
        } else if (target === 'investments') {
          showFeedback(
            'success',
            'Inversiones actualizadas en Drive sin pedir cuenta Google y borradas del celular.'
          );
        } else if (target === 'finances') {
          showFeedback(
            'success',
            'Gastos e ingresos actualizados en Drive sin pedir cuenta Google y borrados del celular.'
          );
        } else {
          showFeedback(
            'success',
            'Registros actualizados en Google Drive y memoria del celular limpiada.'
          );
        }
        return;
      }

      // Ruta estándar con sesión OAuth de Google Drive
      let updatedMilkResult: Awaited<
        ReturnType<typeof syncExcelToGoogleDrive>
      > | null = null;
      let updatedCowsResult: Awaited<
        ReturnType<typeof syncExcelToGoogleDrive>
      > | null = null;
      let updatedCalvesResult: Awaited<
        ReturnType<typeof syncExcelToGoogleDrive>
      > | null = null;
      let updatedExpensesResult: Awaited<
        ReturnType<typeof syncExcelToGoogleDrive>
      > | null = null;
      let updatedIncomesResult: Awaited<
        ReturnType<typeof syncExcelToGoogleDrive>
      > | null = null;
      let updatedInvestmentsResult: Awaited<
        ReturnType<typeof syncExcelToGoogleDrive>
      > | null = null;

      let finalMilkList: MilkRecord[] | null = null;
      let finalCowsList: CowRecord[] | null = null;
      let finalCalvesList: CalfRecord[] | null = null;
      let finalExpensesList: ExpenseRecord[] | null = null;
      let finalIncomesList: IncomeRecord[] | null = null;
      let finalInvestmentsList: InvestmentRecord[] | null = null;

      if (syncMilk && token) {
        const pendingMilk = loadLocalMilkChanges();
        const existingMilkMeta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: MILK_EXCEL_FILENAME,
          existingFileId: latestSync.milkFileId,
        });

        let baseDriveMilk: MilkRecord[] = [];
        if (existingMilkMeta) {
          try {
            const buffer = await downloadDriveExcelBuffer(
              token,
              existingMilkMeta.id
            );
            baseDriveMilk = parseMilkWorkbookBuffer(buffer);
          } catch {
            baseDriveMilk = [];
          }
        }

        finalMilkList = applyMilkChangesToDriveList(baseDriveMilk, pendingMilk);
        const milkBlob = buildMilkWorkbookBlob(finalMilkList);

        updatedMilkResult = await syncExcelToGoogleDrive({
          accessToken: token,
          filename: MILK_EXCEL_FILENAME,
          blob: milkBlob,
          existingFileId: existingMilkMeta?.id || latestSync.milkFileId,
        });

        // Borrado automático de la memoria del celular tras actualizar Drive
        clearLocalMilkChanges();
        setLocalMilkChanges([]);
        if (!isWorkerMode) {
          setDriveMilkRecords(finalMilkList);
          setDriveMilkLoaded(true);
        }
      }

      if (syncCows && token) {
        const pendingCows = loadLocalCowChanges();
        const existingCowsMeta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: COWS_EXCEL_FILENAME,
          existingFileId: latestSync.cowsFileId,
        });

        let baseDriveCows: CowRecord[] = [];
        if (existingCowsMeta) {
          try {
            const buffer = await downloadDriveExcelBuffer(
              token,
              existingCowsMeta.id
            );
            baseDriveCows = parseCowsWorkbookBuffer(buffer);
          } catch {
            baseDriveCows = [];
          }
        }

        const applied = applyCowChangesToDriveList(baseDriveCows, pendingCows);
        finalCowsList = applied.updatedCows;
        skippedDuplicates = applied.skippedDuplicates;

        const cowsBlob = buildCowsWorkbookBlob(finalCowsList);

        updatedCowsResult = await syncExcelToGoogleDrive({
          accessToken: token,
          filename: COWS_EXCEL_FILENAME,
          blob: cowsBlob,
          existingFileId: existingCowsMeta?.id || latestSync.cowsFileId,
        });

        // Borrado automático de la memoria del celular tras actualizar Drive
        clearLocalCowChanges();
        setLocalCowChanges([]);
        if (!isWorkerMode) {
          setDriveCows(finalCowsList);
          setDriveCowsLoaded(true);
        }
      }

      if (syncCalves && token) {
        const pendingCalves = loadLocalCalfChanges();
        const existingCalvesMeta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: CALVES_EXCEL_FILENAME,
          existingFileId: latestSync.calvesFileId,
        });

        let baseDriveCalves: CalfRecord[] = [];
        if (existingCalvesMeta) {
          try {
            const buffer = await downloadDriveExcelBuffer(
              token,
              existingCalvesMeta.id
            );
            baseDriveCalves = parseCalvesWorkbookBuffer(buffer);
          } catch {
            baseDriveCalves = [];
          }
        }

        const applied = applyCalfChangesToDriveList(
          baseDriveCalves,
          pendingCalves
        );
        finalCalvesList = applied.updatedCalves;
        skippedDuplicates = [
          ...skippedDuplicates,
          ...applied.skippedDuplicates,
        ];

        const calvesBlob = buildCalvesWorkbookBlob(finalCalvesList);

        updatedCalvesResult = await syncExcelToGoogleDrive({
          accessToken: token,
          filename: CALVES_EXCEL_FILENAME,
          blob: calvesBlob,
          existingFileId: existingCalvesMeta?.id || latestSync.calvesFileId,
        });

        clearLocalCalfChanges();
        setLocalCalfChanges([]);
        if (!isWorkerMode) {
          setDriveCalves(finalCalvesList);
          setDriveCalvesLoaded(true);
        }
      }

      if (syncExpenses && token) {
        const pendingExpenses = loadLocalExpenseChanges();
        const existingExpensesMeta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: EXPENSES_EXCEL_FILENAME,
          existingFileId: latestSync.expensesFileId,
        });

        let baseDriveExpenses: ExpenseRecord[] = [];
        if (existingExpensesMeta) {
          try {
            const buffer = await downloadDriveExcelBuffer(
              token,
              existingExpensesMeta.id
            );
            baseDriveExpenses = parseExpensesWorkbookBuffer(buffer);
          } catch {
            baseDriveExpenses = [];
          }
        }

        finalExpensesList = applyExpenseChangesToDriveList(
          baseDriveExpenses,
          pendingExpenses
        );
        const expensesBlob = buildExpensesWorkbookBlob(finalExpensesList);

        updatedExpensesResult = await syncExcelToGoogleDrive({
          accessToken: token,
          filename: EXPENSES_EXCEL_FILENAME,
          blob: expensesBlob,
          existingFileId:
            existingExpensesMeta?.id || latestSync.expensesFileId,
        });

        // Borrado automático de la memoria del celular tras actualizar Drive
        clearLocalExpenseChanges();
        setLocalExpenseChanges([]);
        setDriveExpenses(finalExpensesList);
        setDriveExpensesLoaded(true);
      }

      if (syncIncomes && token) {
        const pendingIncomes = loadLocalIncomeChanges();
        const existingIncomesMeta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: INCOMES_EXCEL_FILENAME,
          existingFileId: latestSync.incomesFileId,
        });

        let baseDriveIncomes: IncomeRecord[] = [];
        if (existingIncomesMeta) {
          try {
            const buffer = await downloadDriveExcelBuffer(
              token,
              existingIncomesMeta.id
            );
            baseDriveIncomes = parseIncomesWorkbookBuffer(buffer);
          } catch {
            baseDriveIncomes = [];
          }
        }

        finalIncomesList = applyIncomeChangesToDriveList(
          baseDriveIncomes,
          pendingIncomes
        );
        const incomesBlob = buildIncomesWorkbookBlob(finalIncomesList);

        updatedIncomesResult = await syncExcelToGoogleDrive({
          accessToken: token,
          filename: INCOMES_EXCEL_FILENAME,
          blob: incomesBlob,
          existingFileId:
            existingIncomesMeta?.id || latestSync.incomesFileId,
        });

        clearLocalIncomeChanges();
        setLocalIncomeChanges([]);
        setDriveIncomes(finalIncomesList);
        setDriveIncomesLoaded(true);
      }

      if (syncInvestments && token) {
        const pendingInvestments = loadLocalInvestmentChanges();
        const existingInvestmentsMeta = await resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: INVESTMENTS_EXCEL_FILENAME,
          existingFileId: latestSync.investmentsFileId,
        });

        let baseDriveInvestments: InvestmentRecord[] = [];
        if (existingInvestmentsMeta) {
          try {
            const buffer = await downloadDriveExcelBuffer(
              token,
              existingInvestmentsMeta.id
            );
            baseDriveInvestments = parseInvestmentsWorkbookBuffer(buffer);
          } catch {
            baseDriveInvestments = [];
          }
        }

        finalInvestmentsList = applyInvestmentChangesToDriveList(
          baseDriveInvestments,
          pendingInvestments
        );
        const investmentsBlob = buildInvestmentsWorkbookBlob(
          finalInvestmentsList
        );

        updatedInvestmentsResult = await syncExcelToGoogleDrive({
          accessToken: token,
          filename: INVESTMENTS_EXCEL_FILENAME,
          blob: investmentsBlob,
          existingFileId:
            existingInvestmentsMeta?.id || latestSync.investmentsFileId,
        });

        clearLocalInvestmentChanges();
        setLocalInvestmentChanges([]);
        setDriveInvestments(finalInvestmentsList);
        setDriveInvestmentsLoaded(true);
      }

      const resolvedFolder =
        updatedCowsResult?.folder ||
        updatedCalvesResult?.folder ||
        updatedMilkResult?.folder ||
        updatedExpensesResult?.folder ||
        updatedIncomesResult?.folder ||
        updatedInvestmentsResult?.folder;

      const nextState: DriveSyncState = {
        ...latestSync,
        ...(resolvedFolder
          ? {
              folderId: resolvedFolder.id,
              folderWebViewLink:
                resolvedFolder.webViewLink || latestSync.folderWebViewLink,
            }
          : {}),
        ...(updatedMilkResult
          ? {
              milkFileId: updatedMilkResult.id,
              milkWebViewLink: updatedMilkResult.webViewLink,
              milkOwnerEmail:
                updatedMilkResult.owners?.[0]?.emailAddress ||
                latestSync.milkOwnerEmail,
              lastMilkSyncAt: nowISO,
              milkPendingSync: false,
            }
          : {}),
        ...(updatedCowsResult
          ? {
              cowsFileId: updatedCowsResult.id,
              cowsWebViewLink: updatedCowsResult.webViewLink,
              cowsOwnerEmail:
                updatedCowsResult.owners?.[0]?.emailAddress ||
                latestSync.cowsOwnerEmail,
              lastCowsSyncAt: nowISO,
              cowsPendingSync: false,
            }
          : {}),
        ...(updatedCalvesResult
          ? {
              calvesFileId: updatedCalvesResult.id,
              calvesWebViewLink: updatedCalvesResult.webViewLink,
              calvesOwnerEmail:
                updatedCalvesResult.owners?.[0]?.emailAddress ||
                latestSync.calvesOwnerEmail,
              lastCalvesSyncAt: nowISO,
              calvesPendingSync: false,
            }
          : {}),
        ...(updatedExpensesResult
          ? {
              expensesFileId: updatedExpensesResult.id,
              expensesWebViewLink: updatedExpensesResult.webViewLink,
              expensesOwnerEmail:
                updatedExpensesResult.owners?.[0]?.emailAddress ||
                latestSync.expensesOwnerEmail,
              lastExpensesSyncAt: nowISO,
              expensesPendingSync: false,
            }
          : {}),
        ...(updatedIncomesResult
          ? {
              incomesFileId: updatedIncomesResult.id,
              incomesWebViewLink: updatedIncomesResult.webViewLink,
              incomesOwnerEmail:
                updatedIncomesResult.owners?.[0]?.emailAddress ||
                latestSync.incomesOwnerEmail,
              lastIncomesSyncAt: nowISO,
              incomesPendingSync: false,
            }
          : {}),
        ...(updatedInvestmentsResult
          ? {
              investmentsFileId: updatedInvestmentsResult.id,
              investmentsWebViewLink: updatedInvestmentsResult.webViewLink,
              investmentsOwnerEmail:
                updatedInvestmentsResult.owners?.[0]?.emailAddress ||
                latestSync.investmentsOwnerEmail,
              lastInvestmentsSyncAt: nowISO,
              investmentsPendingSync: false,
            }
          : {}),
      };

      setSyncState(nextState);
      saveSyncState(nextState);
      if (!isWorkerMode) {
        void refreshPermissions(nextState);
      }

      setPendingSyncTarget(null);

      if (skippedDuplicates.length > 0) {
        showFeedback(
          'info',
          `Drive actualizado y memoria del celular limpiada. Nota: ${skippedDuplicates.join(
            ', '
          )} ya estaba(n) registrada(s) y no se duplicaron.`
        );
      } else if (target === 'milk') {
        showFeedback(
          'success',
          'Registros de leche actualizados en Drive y borrados de la memoria del celular.'
        );
      } else if (target === 'cows') {
        showFeedback(
          'success',
          'Registros de animales actualizados en Drive y borrados de la memoria del celular.'
        );
      } else if (target === 'calves') {
        showFeedback(
          'success',
          'Registros de crías actualizados en Drive y borrados de la memoria del celular.'
        );
      } else if (target === 'expenses') {
        showFeedback(
          'success',
          `Archivo "${EXPENSES_EXCEL_FILENAME}" actualizado en Drive y gastos borrados de la memoria del celular.`
        );
      } else if (target === 'incomes') {
        showFeedback(
          'success',
          `Archivo "${INCOMES_EXCEL_FILENAME}" actualizado en Drive y ingresos borrados de la memoria del celular.`
        );
      } else if (target === 'investments') {
        showFeedback(
          'success',
          `Archivo "${INVESTMENTS_EXCEL_FILENAME}" actualizado en Drive e inversiones borradas de la memoria del celular.`
        );
      } else if (target === 'finances') {
        showFeedback(
          'success',
          'Gastos e ingresos actualizados en Drive y borrados de la memoria del celular.'
        );
      } else {
        showFeedback(
          'success',
          'Archivos Excel actualizados en Google Drive y memoria del celular limpiada.'
        );
      }
    } catch (err) {
      setPendingSyncTarget(null);
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'sync', target});
        showFeedback('error', err.message);
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo actualizar Google Drive. Tus datos siguen guardados en el celular.';
        showFeedback('error', message);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // --- Buscar archivos compartidos conmigo (Trabajador) ---
  const executeDiscoverSharedFiles = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setAuthPromptAction({kind: 'discover'});
      return;
    }

    setIsDiscovering(true);
    try {
      const currentSync = loadSyncState();
      const [milkMeta, cowsMeta, calvesMeta] = await Promise.all([
        resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: MILK_EXCEL_FILENAME,
          existingFileId: currentSync.milkFileId,
        }),
        resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: COWS_EXCEL_FILENAME,
          existingFileId: currentSync.cowsFileId,
        }),
        resolveOrDiscoverDriveFile({
          accessToken: token,
          filename: CALVES_EXCEL_FILENAME,
          existingFileId: currentSync.calvesFileId,
        }),
      ]);

      if (!milkMeta && !cowsMeta && !calvesMeta) {
        showFeedback(
          'info',
          'No se encontraron archivos de la finca compartidos con esta cuenta. Pídele al dueño que te autorice o te envíe el enlace desde la aplicación.'
        );
        return;
      }

      const nextSync: DriveSyncState = {
        ...currentSync,
        ...(milkMeta
          ? {
              milkFileId: milkMeta.id,
              milkWebViewLink: milkMeta.webViewLink,
              milkOwnerEmail: milkMeta.owners?.[0]?.emailAddress,
            }
          : {}),
        ...(cowsMeta
          ? {
              cowsFileId: cowsMeta.id,
              cowsWebViewLink: cowsMeta.webViewLink,
              cowsOwnerEmail: cowsMeta.owners?.[0]?.emailAddress,
            }
          : {}),
        ...(calvesMeta
          ? {
              calvesFileId: calvesMeta.id,
              calvesWebViewLink: calvesMeta.webViewLink,
              calvesOwnerEmail: calvesMeta.owners?.[0]?.emailAddress,
            }
          : {}),
      };
      setSyncState(nextSync);
      saveSyncState(nextSync);

      await Promise.all([
        loadDriveCows(true),
        loadDriveCalves(true),
        loadDriveMilk(true),
      ]);
      await refreshPermissions(nextSync);

      showFeedback(
        'success',
        'Archivos compartidos vinculados y listos para consultar o actualizar.'
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        setAuthPromptAction({kind: 'discover'});
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudieron buscar los archivos en Drive.'
        );
      }
    } finally {
      setIsDiscovering(false);
    }
  }, [
    loadDriveCalves,
    loadDriveCows,
    loadDriveMilk,
    refreshPermissions,
    showFeedback,
  ]);

  // --- Autorización y permisos en Drive ---
  const handleRequestShareIntent = (intent: ShareIntent) => {
    if (!isOnline) {
      showFeedback(
        'info',
        'Necesitas conexión a internet para cambiar permisos en Google Drive.'
      );
      return;
    }
    if (!getAccessToken()) {
      setAuthPromptAction({kind: 'share', intent});
      return;
    }
    setShareIntent(intent);
  };

  const handleExecuteShareIntent = async () => {
    if (!shareIntent) return;
    const token = getAccessToken();
    if (!token) {
      const saved = shareIntent;
      setShareIntent(null);
      setAuthPromptAction({kind: 'share', intent: saved});
      return;
    }

    const fileIds = [
      syncState.milkFileId,
      syncState.cowsFileId,
      syncState.calvesFileId,
    ].filter((id): id is string => Boolean(id));
    if (fileIds.length === 0) {
      setShareIntent(null);
      return;
    }

    setIsManagingAccess(true);
    try {
      if (shareIntent.kind === 'grant-email') {
        await Promise.all(
          fileIds.map((id) =>
            grantWorkerEditPermission(token, id, shareIntent.email)
          )
        );
        showFeedback(
          'success',
          `Se autorizó a ${shareIntent.email} para editar los archivos Excel de la finca.`
        );
      } else if (shareIntent.kind === 'enable-link') {
        await Promise.all(
          fileIds.map((id) => enableLinkEditPermission(token, id))
        );
        showFeedback(
          'success',
          'Se habilitó la edición con enlace en Google Drive para la finca.'
        );
      } else if (shareIntent.kind === 'revoke') {
        const targetPerm = shareIntent.permission;
        await Promise.all(
          fileIds.map(async (id) => {
            const filePerms = await listDrivePermissions(token, id);
            const match = filePerms.find(
              (p) =>
                p.id === targetPerm.id ||
                (targetPerm.type === 'anyone' && p.type === 'anyone') ||
                (targetPerm.emailAddress &&
                  p.emailAddress?.toLowerCase() ===
                    targetPerm.emailAddress.toLowerCase())
            );
            if (match) {
              await revokeDrivePermission(token, id, match.id);
            }
          })
        );
        showFeedback('info', 'Se retiró el permiso de edición en Google Drive.');
      }

      setShareIntent(null);
      await refreshPermissions();
    } catch (err) {
      setShareIntent(null);
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setHasAccessToken(false);
        showFeedback('error', err.message);
      } else {
        showFeedback(
          'error',
          err instanceof Error
            ? err.message
            : 'No se pudieron actualizar los permisos en Drive.'
        );
      }
    } finally {
      setIsManagingAccess(false);
    }
  };

  const handleLinkManualIds = (milkInput: string, cowsInput: string) => {
    const milkId = extractDriveFileId(milkInput);
    const cowsId = extractDriveFileId(cowsInput);
    if (!milkId && !cowsId) {
      showFeedback(
        'error',
        'Pega al menos un enlace o ID válido de Google Drive.'
      );
      return;
    }

    updateSyncState((prev) => ({
      ...prev,
      milkFileId: milkId || prev.milkFileId,
      cowsFileId: cowsId || prev.cowsFileId,
    }));
    setDriveCowsLoaded(false);
    setDriveMilkLoaded(false);
    showFeedback(
      'success',
      'Archivos vinculados. Ya puedes ver los animales o registros desde Drive.'
    );
  };

  const handleCopyFarmInviteLink = async () => {
    const params = new URLSearchParams();
    params.set('mode', 'worker');
    if (syncState.bridgeUrl) params.set('bridgeUrl', syncState.bridgeUrl);
    if (syncState.milkFileId) params.set('milkId', syncState.milkFileId);
    if (syncState.cowsFileId) params.set('cowsId', syncState.cowsFileId);
    if (syncState.calvesFileId) params.set('calvesId', syncState.calvesFileId);
    const inviteUrl = `${window.location.origin}/?${params.toString()}`;

    try {
      await navigator.clipboard.writeText(inviteUrl);
      showFeedback(
        'success',
        syncState.bridgeUrl
          ? 'Enlace de Trabajador copiado. Podrá guardar y subir leche, vacas o crías directo a Drive sin iniciar sesión en Google.'
          : 'Enlace de Trabajador copiado. Solo vincula leche y animales (sin gastos ni acceso a descargar Drive).'
      );
    } catch {
      showFeedback('info', `Copia este enlace para el trabajador: ${inviteUrl}`);
    }
  };

  const handleSelectWorkerRole = () => {
    setUserRole('worker');
    saveUserRole('worker');
    setShowRoleModal(false);
    setActiveTab('leche');
    setShowCowsDirectory(false);
    setDriveCows([]);
    setDriveCowsLoaded(false);
    setDriveCalves([]);
    setDriveCalvesLoaded(false);
    setDriveMilkRecords([]);
    setDriveMilkLoaded(false);
    setDriveExpenses([]);
    setDriveExpensesLoaded(false);
    setDriveIncomes([]);
    setDriveIncomesLoaded(false);
    setDriveInvestments([]);
    setDriveInvestmentsLoaded(false);
    showFeedback(
      'info',
      'Perfil de Trabajador activo: solo registro de leche diaria y animales.'
    );
  };

  const handleUnlockOwnerWithPassword = (password: string): boolean => {
    if (password.trim() !== OWNER_ACCESS_CODE) {
      return false;
    }
    setUserRole('owner');
    saveUserRole('owner');
    setShowRoleModal(false);
    showFeedback('success', 'Bienvenido al modo Propietario de la finca.');
    return true;
  };

  const handleGoogleLogin = async (continueAction?: PendingAction) => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setHasAccessToken(true);
        setAuthPromptAction(null);

        if (continueAction?.kind === 'sync') {
          setPendingSyncTarget(continueAction.target);
        } else if (continueAction?.kind === 'load-cows' && !isWorkerMode) {
          void loadDriveCows(false);
        } else if (continueAction?.kind === 'load-calves' && !isWorkerMode) {
          void loadDriveCalves(false);
        } else if (continueAction?.kind === 'load-milk' && !isWorkerMode) {
          void loadDriveMilk(false);
        } else if (continueAction?.kind === 'load-expenses' && !isWorkerMode) {
          void loadDriveExpenses(false);
        } else if (continueAction?.kind === 'load-incomes' && !isWorkerMode) {
          void loadDriveIncomes(false);
        } else if (
          continueAction?.kind === 'load-investments' &&
          !isWorkerMode
        ) {
          void loadDriveInvestments(false);
        } else if (continueAction?.kind === 'load-finances' && !isWorkerMode) {
          void loadDriveFinances(false);
        } else if (
          continueAction?.kind === 'load-all-financial' &&
          !isWorkerMode
        ) {
          void loadAllFinancialData(false);
        } else if (continueAction?.kind === 'discover' && !isWorkerMode) {
          void executeDiscoverSharedFiles();
        } else if (continueAction?.kind === 'share' && !isWorkerMode) {
          setShareIntent(continueAction.intent);
        } else if (continueAction?.kind === 'delete-drive-cow' && !isWorkerMode) {
          void executeImmediateDriveCowDelete(continueAction.item);
        } else if (
          continueAction?.kind === 'delete-drive-calf' &&
          !isWorkerMode
        ) {
          void executeImmediateDriveCalfDelete(continueAction.item);
        } else if (
          continueAction?.kind === 'delete-drive-milk' &&
          !isWorkerMode
        ) {
          void executeImmediateDriveMilkDelete(continueAction.item);
        } else if (
          continueAction?.kind === 'delete-drive-expense' &&
          !isWorkerMode
        ) {
          void executeImmediateDriveExpenseDelete(continueAction.item);
        } else if (
          continueAction?.kind === 'delete-drive-income' &&
          !isWorkerMode
        ) {
          void executeImmediateDriveIncomeDelete(continueAction.item);
        } else if (
          continueAction?.kind === 'delete-drive-investment' &&
          !isWorkerMode
        ) {
          void executeImmediateDriveInvestmentDelete(continueAction.item);
        } else {
          showFeedback(
            'success',
            `Sesión iniciada con ${result.user.email || 'Google'}.`
          );
        }
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Google.';
      showFeedback('error', message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setUser(null);
    setHasAccessToken(false);
    setPermissions([]);
    setCanManageSharing(false);
    setDriveCows([]);
    setDriveCowsLoaded(false);
    setDriveCalves([]);
    setDriveCalvesLoaded(false);
    setDriveMilkRecords([]);
    setDriveMilkLoaded(false);
    setDriveExpenses([]);
    setDriveExpensesLoaded(false);
    setDriveIncomes([]);
    setDriveIncomesLoaded(false);
    setDriveInvestments([]);
    setDriveInvestmentsLoaded(false);
    showFeedback('info', 'Sesión de Google Drive cerrada.');
  };

  // --- Descargas locales de respaldo (bloqueadas para Trabajador) ---
  const handleDownloadMilkExcel = () => {
    if (isWorkerMode) return;
    const combined = applyMilkChangesToDriveList(
      driveMilkRecords,
      localMilkChanges
    );
    const blob = buildMilkWorkbookBlob(combined);
    triggerLocalExcelDownload(blob, MILK_EXCEL_FILENAME);
    showFeedback(
      'success',
      `Excel "${MILK_EXCEL_FILENAME}" descargado en el dispositivo.`
    );
  };

  const handleDownloadCowsExcel = () => {
    if (isWorkerMode) return;
    const {updatedCows} = applyCowChangesToDriveList(
      driveCows,
      localCowChanges
    );
    const blob = buildCowsWorkbookBlob(updatedCows);
    triggerLocalExcelDownload(blob, COWS_EXCEL_FILENAME);
    showFeedback(
      'success',
      `Excel "${COWS_EXCEL_FILENAME}" descargado en el dispositivo.`
    );
  };

  const handleDownloadCalvesExcel = () => {
    if (isWorkerMode) return;
    const {updatedCalves} = applyCalfChangesToDriveList(
      driveCalves,
      localCalfChanges
    );
    const blob = buildCalvesWorkbookBlob(updatedCalves);
    triggerLocalExcelDownload(blob, CALVES_EXCEL_FILENAME);
    showFeedback(
      'success',
      `Excel "${CALVES_EXCEL_FILENAME}" descargado en el dispositivo.`
    );
  };

  const handleDownloadExpensesExcel = () => {
    if (isWorkerMode) return;
    const combined = applyExpenseChangesToDriveList(
      driveExpenses,
      localExpenseChanges
    );
    const blob = buildExpensesWorkbookBlob(combined);
    triggerLocalExcelDownload(blob, EXPENSES_EXCEL_FILENAME);
    showFeedback(
      'success',
      `Excel "${EXPENSES_EXCEL_FILENAME}" descargado en el dispositivo.`
    );
  };

  const handleDownloadIncomesExcel = () => {
    if (isWorkerMode) return;
    const combined = applyIncomeChangesToDriveList(
      driveIncomes,
      localIncomeChanges
    );
    const blob = buildIncomesWorkbookBlob(combined);
    triggerLocalExcelDownload(blob, INCOMES_EXCEL_FILENAME);
    showFeedback(
      'success',
      `Excel "${INCOMES_EXCEL_FILENAME}" descargado en el dispositivo.`
    );
  };

  const handleDownloadInvestmentsExcel = () => {
    if (isWorkerMode) return;
    const combined = applyInvestmentChangesToDriveList(
      driveInvestments,
      localInvestmentChanges
    );
    const blob = buildInvestmentsWorkbookBlob(combined);
    triggerLocalExcelDownload(blob, INVESTMENTS_EXCEL_FILENAME);
    showFeedback(
      'success',
      `Excel "${INVESTMENTS_EXCEL_FILENAME}" descargado en el dispositivo.`
    );
  };

  const todayISO = getTodayLocalISO();
  const todayLiters = [
    ...(isWorkerMode ? [] : driveMilkRecords),
    ...localMilkChanges.filter((c) => c.action === 'upsert'),
  ]
    .filter((r) => r.date === todayISO)
    .reduce((sum, r) => sum + r.liters, 0);

  const visibleCowsCount =
    !isWorkerMode && driveCowsLoaded
      ? applyCowChangesToDriveList(driveCows, localCowChanges).updatedCows.length
      : localCowChanges.filter((c) => c.action === 'upsert').length;

  const hasPendingSync =
    localMilkChanges.length > 0 ||
    localCowChanges.length > 0 ||
    localCalfChanges.length > 0 ||
    (!isWorkerMode &&
      (localExpenseChanges.length > 0 ||
        localIncomeChanges.length > 0 ||
        localInvestmentChanges.length > 0));

  const confirmSyncDetails = (() => {
    if (!pendingSyncTarget) return [];
    const lines: string[] = [];
    if (
      pendingSyncTarget === 'milk' ||
      pendingSyncTarget === 'both' ||
      pendingSyncTarget === 'all'
    ) {
      lines.push(
        isWorkerMode
          ? `Leche diaria — ${localMilkChanges.length} cambio(s) pendiente(s) por subir y limpiar del celular`
          : `${MILK_EXCEL_FILENAME} — ${localMilkChanges.length} cambio(s) pendiente(s) por subir y limpiar del celular`
      );
    }
    if (
      pendingSyncTarget === 'cows' ||
      pendingSyncTarget === 'both' ||
      pendingSyncTarget === 'all'
    ) {
      lines.push(
        isWorkerMode
          ? `Registro de vacas — ${localCowChanges.length} cambio(s) pendiente(s) por subir y limpiar del celular`
          : `${COWS_EXCEL_FILENAME} — ${localCowChanges.length} cambio(s) pendiente(s) por subir y limpiar del celular`
      );
    }
    if (
      pendingSyncTarget === 'calves' ||
      pendingSyncTarget === 'both' ||
      pendingSyncTarget === 'all'
    ) {
      lines.push(
        isWorkerMode
          ? `Registro de crías — ${localCalfChanges.length} cambio(s) pendiente(s) por subir y limpiar del celular`
          : `${CALVES_EXCEL_FILENAME} — ${localCalfChanges.length} cambio(s) pendiente(s) por subir y limpiar del celular`
      );
    }
    if (
      !isWorkerMode &&
      (pendingSyncTarget === 'expenses' ||
        pendingSyncTarget === 'finances' ||
        pendingSyncTarget === 'all')
    ) {
      lines.push(
        `${EXPENSES_EXCEL_FILENAME} — ${localExpenseChanges.length} gasto(s) pendiente(s) por subir y limpiar del celular`
      );
    }
    if (
      !isWorkerMode &&
      (pendingSyncTarget === 'incomes' ||
        pendingSyncTarget === 'finances' ||
        pendingSyncTarget === 'all')
    ) {
      lines.push(
        `${INCOMES_EXCEL_FILENAME} — ${localIncomeChanges.length} ingreso(s) pendiente(s) por subir y limpiar del celular`
      );
    }
    if (
      !isWorkerMode &&
      (pendingSyncTarget === 'investments' || pendingSyncTarget === 'all')
    ) {
      lines.push(
        `${INVESTMENTS_EXCEL_FILENAME} — ${localInvestmentChanges.length} inversión(es) pendiente(s) por subir y limpiar del celular`
      );
    }
    return lines;
  })();

  const shareConfirmCopy = (() => {
    if (!shareIntent) return null;
    if (shareIntent.kind === 'grant-email') {
      return {
        variant: 'primary' as const,
        title: '¿Autorizar trabajador en Google Drive?',
        description: `Se otorgará permiso de edición a ${shareIntent.email} sobre los archivos Excel vinculados de la finca El Retiro.`,
        confirmLabel: 'Sí, autorizar',
      };
    }
    if (shareIntent.kind === 'enable-link') {
      return {
        variant: 'primary' as const,
        title: '¿Permitir acceso de edición por enlace?',
        description:
          'Cualquier persona que tenga el enlace de la finca e inicie sesión con su cuenta de Google podrá actualizar estos archivos Excel.',
        confirmLabel: 'Activar enlace',
      };
    }
    return {
      variant: 'danger' as const,
      title: '¿Quitar permiso de edición?',
      description:
        shareIntent.permission.type === 'anyone'
          ? 'Se desactivará el acceso abierto por enlace en los archivos Excel de la finca.'
          : `Se retirará el acceso de ${
              shareIntent.permission.emailAddress ||
              shareIntent.permission.displayName ||
              'este usuario'
            } en Google Drive.`,
      confirmLabel: 'Sí, quitar acceso',
    };
  })();

  const deleteCopy = (() => {
    if (!deleteIntent) return null;
    const canSyncNow =
      isOnline && (hasAccessToken || Boolean(syncState.bridgeUrl));
    if (deleteIntent.kind === 'local-cow') {
      return {
        title: `¿Quitar pendiente "${deleteIntent.item.name}"?`,
        description:
          'Este cambio pendiente se eliminará de la memoria del celular antes de subirlo a Drive.',
      };
    }
    if (deleteIntent.kind === 'local-calf') {
      return {
        title: `¿Quitar cría pendiente "${deleteIntent.item.name}"?`,
        description:
          'Este registro pendiente se eliminará de la memoria del celular antes de subirlo a Drive.',
      };
    }
    if (deleteIntent.kind === 'local-milk') {
      return {
        title: '¿Eliminar registro pendiente de leche?',
        description: `Se eliminará de la memoria del celular el registro de ${deleteIntent.item.liters} L del día ${deleteIntent.item.date}.`,
      };
    }
    if (deleteIntent.kind === 'local-expense') {
      return {
        title: `¿Eliminar gasto pendiente "${deleteIntent.item.concept}"?`,
        description: `Se eliminará de la memoria del celular el gasto de $${deleteIntent.item.amount.toLocaleString(
          'es-CO'
        )} del día ${deleteIntent.item.date}.`,
      };
    }
    if (deleteIntent.kind === 'local-income') {
      return {
        title: `¿Eliminar ingreso pendiente "${deleteIntent.item.concept}"?`,
        description: `Se eliminará de la memoria del celular el ingreso de $${deleteIntent.item.amount.toLocaleString(
          'es-CO'
        )} del día ${deleteIntent.item.date}.`,
      };
    }
    if (deleteIntent.kind === 'drive-cow') {
      return {
        title: `¿Eliminar a "${deleteIntent.item.name}"?`,
        description: canSyncNow
          ? 'Este animal se eliminará del archivo en Google Drive.'
          : 'La eliminación quedará guardada en el celular para aplicarse en Drive cuando te conectes.',
      };
    }
    if (deleteIntent.kind === 'drive-calf') {
      return {
        title: `¿Eliminar la cría "${deleteIntent.item.name}"?`,
        description: canSyncNow
          ? 'Esta cría se eliminará del archivo en Google Drive.'
          : 'La eliminación quedará guardada en el celular para aplicarse en Drive cuando te conectes.',
      };
    }
    if (deleteIntent.kind === 'drive-expense') {
      return {
        title: `¿Eliminar gasto "${deleteIntent.item.concept}" de Drive?`,
        description: canSyncNow
          ? `Se eliminará el gasto de $${deleteIntent.item.amount.toLocaleString(
              'es-CO'
            )} del ${deleteIntent.item.date} en Google Drive.`
          : 'La eliminación quedará guardada en el celular para aplicarse en Drive cuando te conectes.',
      };
    }
    if (deleteIntent.kind === 'drive-income') {
      return {
        title: `¿Eliminar ingreso "${deleteIntent.item.concept}" de Drive?`,
        description: canSyncNow
          ? `Se eliminará el ingreso de $${deleteIntent.item.amount.toLocaleString(
              'es-CO'
            )} del ${deleteIntent.item.date} en Google Drive.`
          : 'La eliminación quedará guardada en el celular para aplicarse en Drive cuando te conectes.',
      };
    }
    if (deleteIntent.kind === 'local-investment') {
      return {
        title: `¿Eliminar inversión pendiente "${deleteIntent.item.concept}"?`,
        description: `Se eliminará de la memoria del celular la inversión de $${deleteIntent.item.purchaseAmount.toLocaleString(
          'es-CO'
        )} del día ${deleteIntent.item.date}.`,
      };
    }
    if (deleteIntent.kind === 'drive-investment') {
      return {
        title: `¿Eliminar inversión "${deleteIntent.item.concept}" de Drive?`,
        description: canSyncNow
          ? `Se eliminará la inversión de $${deleteIntent.item.purchaseAmount.toLocaleString(
              'es-CO'
            )} del ${deleteIntent.item.date} en Google Drive.`
          : 'La eliminación quedará guardada en el celular para aplicarse en Drive cuando te conectes.',
      };
    }
    return {
      title: '¿Eliminar registro de leche de Drive?',
      description: canSyncNow
        ? `Se eliminará el registro de ${deleteIntent.item.liters} L del ${deleteIntent.item.date} en Google Drive.`
        : 'La eliminación quedará guardada en el celular para aplicarse en Drive cuando te conectes.',
    };
  })();

  return (
    <div className="min-h-screen bg-[#F7F8F5] text-[#18221B]">
      {/* Barra superior (3 zonas, sin badges pegados a la marca) */}
      <header className="border-b border-[#E2E6DF] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('leche')}
            className="font-display text-lg font-bold tracking-tight text-[#18221B] whitespace-nowrap shrink-0 sm:text-xl"
          >
            Finca El Retiro
          </button>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-5 text-sm font-semibold"
          >
            <button
              type="button"
              onClick={() => setActiveTab('leche')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'leche'
                  ? 'border-[#1B4332] text-[#1B4332]'
                  : 'border-transparent text-[#526056] hover:text-[#18221B]'
              }`}
            >
              Leche Diaria
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vacas')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'vacas'
                  ? 'border-[#1B4332] text-[#1B4332]'
                  : 'border-transparent text-[#526056] hover:text-[#18221B]'
              }`}
            >
              Vacas
            </button>
            {!isWorkerMode && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('gastos')}
                  className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'gastos'
                      ? 'border-[#1B4332] text-[#1B4332]'
                      : 'border-transparent text-[#526056] hover:text-[#18221B]'
                  }`}
                >
                  Gastos
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('inversiones')}
                  className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'inversiones'
                      ? 'border-[#1B4332] text-[#1B4332]'
                      : 'border-transparent text-[#526056] hover:text-[#18221B]'
                  }`}
                >
                  Inversiones
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('finanzas')}
                  className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'finanzas'
                      ? 'border-[#1B4332] text-[#1B4332]'
                      : 'border-transparent text-[#526056] hover:text-[#18221B]'
                  }`}
                >
                  Gestión financiera
                </button>
              </>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setShowRoleModal(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-[#F7F8F5] px-3 py-2 text-xs font-semibold text-[#18221B] transition-colors hover:bg-[#EEF2EB] whitespace-nowrap shrink-0"
            >
              {isWorkerMode ? (
                <UserCheck className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
              )}
              <span>{isWorkerMode ? 'Trabajador' : 'Propietario'}</span>
            </button>
            {isWorkerMode ? (
              !hasAccessToken &&
              !syncState.bridgeUrl && (
                <button
                  type="button"
                  onClick={() => void handleGoogleLogin()}
                  disabled={!isOnline || isLoggingIn}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <CloudUpload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{isLoggingIn ? 'Conectando...' : 'Conectar cuenta'}</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('drive')}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  hasAccessToken || Boolean(syncState.bridgeUrl)
                    ? 'border border-[#D4DBD0] bg-[#F7F8F5] text-[#1B4332] hover:bg-[#EEF2EB]'
                    : 'bg-[#1B4332] text-white hover:bg-[#143325]'
                }`}
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {syncState.bridgeUrl
                    ? 'Drive directo'
                    : hasAccessToken
                      ? 'Drive conectado'
                      : 'Conectar Drive'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pb-24 pt-5 sm:px-6 md:pb-12">
        {/* Banner pastoral compacto */}
        <section className="relative overflow-hidden rounded-2xl border border-[#DCE2D8] bg-[#1B4332]">
          {!heroImageFailed && (
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-12-14_at_11.53.14_AM_142fa672.jpeg"
              alt="Potreros verdes y vacas de la finca El Retiro"
              referrerPolicy="no-referrer"
              onError={() => setHeroImageFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-[center_48%]"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#10281D]/92 via-[#10281D]/78 to-[#10281D]/45"
          />
          <div className="relative flex flex-col gap-5 p-5 text-white sm:p-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <h1 className="text-balance text-2xl font-bold tracking-tight sm:text-3xl">
                Control Finca El Retiro
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#E2ECE5]">
                {isWorkerMode
                  ? 'Registra vacas y leche diaria sin conexión. Al presionar Guardar y actualizar los datos se suben a Drive y se borran del teléfono.'
                  : 'Registra sin conexión en el celular y al actualizar Google Drive los datos subidos se borran automáticamente del teléfono.'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-4 lg:border-t-0 lg:pt-0">
              <div>
                <p className="text-xs text-[#C7D8CD]">Leche hoy</p>
                <p className="font-mono-tabular mt-0.5 text-xl font-bold text-white sm:text-2xl">
                  {todayLiters.toLocaleString('es-CO', {
                    maximumFractionDigits: 1,
                  })}{' '}
                  L
                </p>
              </div>
              <div>
                <p className="text-xs text-[#C7D8CD]">
                  {isWorkerMode ? 'Pendientes' : 'Vacas'}
                </p>
                <p className="font-mono-tabular mt-0.5 text-xl font-bold text-white sm:text-2xl">
                  {visibleCowsCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#C7D8CD]">Celular</p>
                <p className="mt-0.5 text-sm font-semibold text-white sm:text-base">
                  {hasPendingSync ? 'Por subir' : 'Limpio'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Aviso de modo sin conexión */}
        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950"
          >
            <WifiOff
              className="h-5 w-5 shrink-0 text-amber-800"
              aria-hidden="true"
            />
            <span>
              <strong>Sin conexión a internet:</strong> puedes registrar vacas y
              litros de leche con normalidad usando el botón{' '}
              <strong>Guardar</strong>. Todo queda almacenado temporalmente en
              este celular hasta que actualices Drive.
            </span>
          </div>
        )}

        {/* Notificaciones de acción */}
        {feedback && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-[#B7D7C2] bg-[#E9F2EC] text-[#143325]'
                : feedback.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-[#DCE2D8] bg-white text-[#2A362D]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#1B4332]"
                  aria-hidden="true"
                />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Cerrar notificación"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Contenido activo */}
        {activeTab === 'leche' && (
          <MilkSection
            localChanges={localMilkChanges}
            driveRecords={isWorkerMode ? [] : driveMilkRecords}
            driveLoaded={!isWorkerMode && driveMilkLoaded}
            isLoadingDrive={isLoadingDriveMilk}
            syncState={syncState}
            isOnline={isOnline}
            isSyncing={isSyncing}
            isWorkerMode={isWorkerMode}
            onSaveLocal={handleSaveMilkLocalOnly}
            onSaveAndUpdateDrive={handleSaveAndUpdateMilk}
            onDeleteLocalChange={(change) =>
              setDeleteIntent({kind: 'local-milk', item: change})
            }
            onDeleteDriveRecord={(record) =>
              setDeleteIntent({kind: 'drive-milk', item: record})
            }
            onLoadDriveMilk={() => void loadDriveMilk(false)}
            onDownloadLocalExcel={handleDownloadMilkExcel}
          />
        )}

        {activeTab === 'vacas' && (
          <div className="space-y-6">
            {/* Opciones de registro: en computador Vacas (izq) y Crías (der); en celular/tablet Vacas arriba y Crías abajo */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
              <CowsSection
                localChanges={localCowChanges}
                driveCows={isWorkerMode ? [] : driveCows}
                driveLoaded={!isWorkerMode && driveCowsLoaded}
                isLoadingDrive={isLoadingDriveCows}
                syncState={syncState}
                isOnline={isOnline}
                isSyncing={isSyncing}
                hasAccessToken={hasAccessToken || Boolean(syncState.bridgeUrl)}
                isWorkerMode={isWorkerMode}
                cowToEdit={cowToEdit}
                onSaveLocal={handleSaveCowLocalOnly}
                onSaveAndUpdateDrive={handleSaveAndUpdateCows}
                onDeleteLocalChange={(change) =>
                  setDeleteIntent({kind: 'local-cow', item: change})
                }
                onDeleteDriveCow={(cow) =>
                  setDeleteIntent({kind: 'drive-cow', item: cow})
                }
                onLoadDriveCows={() => void loadDriveCows(false)}
                onOpenDirectoryModal={handleOpenCowsDirectory}
                onDownloadLocalExcel={handleDownloadCowsExcel}
              />

              <CalvesSection
                localChanges={localCalfChanges}
                driveCalves={isWorkerMode ? [] : driveCalves}
                driveCows={isWorkerMode ? [] : driveCows}
                localCowChanges={localCowChanges}
                driveLoaded={!isWorkerMode && driveCalvesLoaded}
                isLoadingDrive={isLoadingDriveCalves}
                syncState={syncState}
                isOnline={isOnline}
                isSyncing={isSyncing}
                hasAccessToken={hasAccessToken || Boolean(syncState.bridgeUrl)}
                isWorkerMode={isWorkerMode}
                calfToEdit={calfToEdit}
                onSaveLocal={handleSaveCalfLocalOnly}
                onSaveAndUpdateDrive={handleSaveAndUpdateCalves}
                onDeleteLocalChange={(change) =>
                  setDeleteIntent({kind: 'local-calf', item: change})
                }
                onDeleteDriveCalf={(calf) =>
                  setDeleteIntent({kind: 'drive-calf', item: calf})
                }
                onLoadDriveCalves={() => void loadDriveCalves(false)}
                onDownloadLocalExcel={handleDownloadCalvesExcel}
              />
            </div>

            {/* Listas de animales registrados después de las opciones de registro */}
            {!isWorkerMode && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
                <CowsDriveListCard
                  localChanges={localCowChanges}
                  driveCows={driveCows}
                  driveLoaded={driveCowsLoaded}
                  isLoadingDrive={isLoadingDriveCows}
                  syncState={syncState}
                  isOnline={isOnline}
                  hasAccessToken={hasAccessToken || Boolean(syncState.bridgeUrl)}
                  onEditDriveCow={(cow) =>
                    setCowToEdit({cow, token: Date.now()})
                  }
                  onDeleteDriveCow={(cow) =>
                    setDeleteIntent({kind: 'drive-cow', item: cow})
                  }
                  onLoadDriveCows={() => void loadDriveCows(false)}
                  onOpenDirectoryModal={handleOpenCowsDirectory}
                  onDownloadLocalExcel={handleDownloadCowsExcel}
                />

                <CalvesDriveListCard
                  localChanges={localCalfChanges}
                  driveCalves={driveCalves}
                  driveLoaded={driveCalvesLoaded}
                  isLoadingDrive={isLoadingDriveCalves}
                  syncState={syncState}
                  isOnline={isOnline}
                  hasAccessToken={hasAccessToken || Boolean(syncState.bridgeUrl)}
                  onEditDriveCalf={(calf) =>
                    setCalfToEdit({calf, token: Date.now()})
                  }
                  onDeleteDriveCalf={(calf) =>
                    setDeleteIntent({kind: 'drive-calf', item: calf})
                  }
                  onLoadDriveCalves={() => void loadDriveCalves(false)}
                  onDownloadLocalExcel={handleDownloadCalvesExcel}
                />
              </div>
            )}
          </div>
        )}

        {!isWorkerMode && activeTab === 'gastos' && (
          <ExpensesSection
            isWorkerMode={isWorkerMode}
            milkRecords={applyMilkChangesToDriveList(
              driveMilkRecords,
              localMilkChanges
            )}
            driveMilkLoaded={driveMilkLoaded}
            isLoadingDriveMilk={isLoadingDriveMilk}
            localExpenseChanges={localExpenseChanges}
            driveExpenses={driveExpenses}
            driveExpensesLoaded={driveExpensesLoaded}
            isLoadingDriveExpenses={isLoadingDriveExpenses}
            localIncomeChanges={localIncomeChanges}
            driveIncomes={driveIncomes}
            driveIncomesLoaded={driveIncomesLoaded}
            isLoadingDriveIncomes={isLoadingDriveIncomes}
            syncState={syncState}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onOpenFinancialManagement={() => setActiveTab('finanzas')}
            onSaveLocalExpense={handleSaveExpenseLocalOnly}
            onSaveLocalIncome={handleSaveIncomeLocalOnly}
            onSaveAndUpdateFinances={handleSaveAndUpdateFinances}
            onDeleteLocalExpense={(change) =>
              setDeleteIntent({kind: 'local-expense', item: change})
            }
            onDeleteDriveExpense={(record) =>
              setDeleteIntent({kind: 'drive-expense', item: record})
            }
            onDeleteLocalIncome={(change) =>
              setDeleteIntent({kind: 'local-income', item: change})
            }
            onDeleteDriveIncome={(record) =>
              setDeleteIntent({kind: 'drive-income', item: record})
            }
            onLoadDriveFinances={() => void loadDriveFinances(false)}
            onDownloadExpensesExcel={handleDownloadExpensesExcel}
            onDownloadIncomesExcel={handleDownloadIncomesExcel}
          />
        )}

        {!isWorkerMode && activeTab === 'inversiones' && (
          <InvestmentsSection
            isWorkerMode={isWorkerMode}
            localChanges={localInvestmentChanges}
            driveInvestments={driveInvestments}
            driveLoaded={driveInvestmentsLoaded}
            isLoadingDrive={isLoadingDriveInvestments}
            syncState={syncState}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onSaveLocal={handleSaveInvestmentLocalOnly}
            onSaveAndUpdateDrive={handleSaveAndUpdateInvestments}
            onDeleteLocalChange={(change) =>
              setDeleteIntent({kind: 'local-investment', item: change})
            }
            onDeleteDriveRecord={(record) =>
              setDeleteIntent({kind: 'drive-investment', item: record})
            }
            onLoadDriveInvestments={() => void loadDriveInvestments(false)}
            onDownloadLocalExcel={handleDownloadInvestmentsExcel}
          />
        )}

        {!isWorkerMode && activeTab === 'finanzas' && (
          <FinancialManagementSection
            isWorkerMode={isWorkerMode}
            milkRecords={applyMilkChangesToDriveList(
              driveMilkRecords,
              localMilkChanges
            )}
            expenses={applyExpenseChangesToDriveList(
              driveExpenses,
              localExpenseChanges
            )}
            incomes={applyIncomeChangesToDriveList(
              driveIncomes,
              localIncomeChanges
            )}
            investments={applyInvestmentChangesToDriveList(
              driveInvestments,
              localInvestmentChanges
            )}
            isOnline={isOnline}
            isLoadingData={
              isLoadingDriveMilk ||
              isLoadingDriveExpenses ||
              isLoadingDriveIncomes ||
              isLoadingDriveInvestments
            }
            anyDriveLoaded={
              driveMilkLoaded ||
              driveExpensesLoaded ||
              driveIncomesLoaded ||
              driveInvestmentsLoaded
            }
            onRefreshFromDrive={() => void loadAllFinancialData(false)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {!isWorkerMode && activeTab === 'drive' && (
          <DriveSyncSection
            user={user}
            hasAccessToken={hasAccessToken}
            isLoggingIn={isLoggingIn}
            isOnline={isOnline}
            isSyncing={isSyncing}
            isTestingBridge={isTestingBridge}
            isDiscovering={isDiscovering}
            isManagingAccess={isManagingAccess}
            milkRecords={localMilkChanges}
            cows={localCowChanges}
            calves={localCalfChanges}
            expenses={localExpenseChanges}
            incomes={localIncomeChanges}
            investments={localInvestmentChanges}
            syncState={syncState}
            permissions={permissions}
            canManageSharing={canManageSharing}
            onGoogleLogin={() => void handleGoogleLogin()}
            onGoogleLogout={() => void handleGoogleLogout()}
            onSaveBridgeUrl={(url) => void handleSaveBridgeUrl(url)}
            onClearBridgeUrl={handleClearBridgeUrl}
            onCopyBridgeScript={() => void handleCopyBridgeScript()}
            onRequestSync={initiateDriveSync}
            onRequestImport={(target) => {
              if (target === 'milk') void loadDriveMilk(false);
              else if (target === 'cows') void loadDriveCows(false);
              else if (target === 'calves') void loadDriveCalves(false);
              else if (target === 'expenses') void loadDriveExpenses(false);
              else if (target === 'incomes') void loadDriveIncomes(false);
              else if (target === 'investments') void loadDriveInvestments(false);
              else if (target === 'finances') void loadDriveFinances(false);
              else {
                void loadDriveMilk(false);
                void loadDriveCows(false);
                void loadDriveCalves(false);
                void loadDriveExpenses(false);
                void loadDriveIncomes(false);
                void loadDriveInvestments(false);
              }
            }}
            onDiscoverSharedFiles={() => void executeDiscoverSharedFiles()}
            onLinkManualIds={handleLinkManualIds}
            onRequestGrantEmail={(email) =>
              handleRequestShareIntent({kind: 'grant-email', email})
            }
            onRequestEnableLinkAccess={() =>
              handleRequestShareIntent({kind: 'enable-link'})
            }
            onRequestRevokePermission={(permission) =>
              handleRequestShareIntent({kind: 'revoke', permission})
            }
            onRefreshPermissions={() => void refreshPermissions()}
            onCopyFarmInviteLink={() => void handleCopyFarmInviteLink()}
            onOpenCowsDirectory={handleOpenCowsDirectory}
            onDownloadMilkExcel={handleDownloadMilkExcel}
            onDownloadCowsExcel={handleDownloadCowsExcel}
            onDownloadCalvesExcel={handleDownloadCalvesExcel}
            onDownloadExpensesExcel={handleDownloadExpensesExcel}
            onDownloadIncomesExcel={handleDownloadIncomesExcel}
            onDownloadInvestmentsExcel={handleDownloadInvestmentsExcel}
          />
        )}
      </main>

      {/* Barra inferior fija para celular (zona del pulgar) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E2E6DF] bg-white/95 backdrop-blur-md md:hidden"
      >
        <div
          className={`grid h-16 items-center ${
            isWorkerMode ? 'grid-cols-2' : 'grid-cols-6'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('leche')}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'leche'
                ? 'font-bold text-[#1B4332]'
                : 'font-medium text-[#526056]'
            }`}
          >
            <Droplets className="h-5 w-5" aria-hidden="true" />
            <span className="text-[10px] whitespace-nowrap">Leche</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('vacas')}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'vacas'
                ? 'font-bold text-[#1B4332]'
                : 'font-medium text-[#526056]'
            }`}
          >
            <Sprout className="h-5 w-5" aria-hidden="true" />
            <span className="text-[10px] whitespace-nowrap">Vacas</span>
          </button>

          {!isWorkerMode && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('gastos')}
                className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'gastos'
                    ? 'font-bold text-[#1B4332]'
                    : 'font-medium text-[#526056]'
                }`}
              >
                <Receipt className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] whitespace-nowrap">Gastos</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('inversiones')}
                className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'inversiones'
                    ? 'font-bold text-[#1B4332]'
                    : 'font-medium text-[#526056]'
                }`}
              >
                <Landmark className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] whitespace-nowrap">Inversión</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('finanzas')}
                className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'finanzas'
                    ? 'font-bold text-[#1B4332]'
                    : 'font-medium text-[#526056]'
                }`}
              >
                <TrendingUp className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] whitespace-nowrap">Finanzas</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('drive')}
                className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'drive'
                    ? 'font-bold text-[#1B4332]'
                    : 'font-medium text-[#526056]'
                }`}
              >
                <CloudUpload className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] whitespace-nowrap">
                  {hasPendingSync ? 'Drive*' : 'Drive'}
                </span>
              </button>
            </>
          )}
        </div>
      </nav>

      {/* Ventana organizada con el registro de animales (solo Propietario) */}
      {!isWorkerMode && (
        <CowsDirectoryModal
          open={showCowsDirectory}
          driveCows={driveCows}
          localChanges={localCowChanges}
          driveLoaded={driveCowsLoaded}
          isLoading={isLoadingDriveCows}
          isOnline={isOnline}
          hasAccessToken={hasAccessToken || Boolean(syncState.bridgeUrl)}
          isLoggingIn={isLoggingIn}
          lastSyncAt={syncState.lastCowsSyncAt}
          onClose={() => setShowCowsDirectory(false)}
          onRefreshFromDrive={() => void loadDriveCows(false)}
          onGoogleLogin={() => void handleGoogleLogin({kind: 'load-cows'})}
          onEditCow={(cow) => {
            setActiveTab('vacas');
            setCowToEdit({cow, token: Date.now()});
          }}
          onEditLocalCow={(local) => {
            setActiveTab('vacas');
            setCowToEdit({local, token: Date.now()});
          }}
          onDeleteDriveCow={(cow) =>
            setDeleteIntent({kind: 'drive-cow', item: cow})
          }
          onDeleteLocalChange={(change) =>
            setDeleteIntent({kind: 'local-cow', item: change})
          }
        />
      )}

      {/* Selector de perfil Trabajador / Propietario */}
      <RoleGateModal
        open={showRoleModal}
        canDismiss={userRole !== null}
        currentRole={userRole}
        onSelectWorker={handleSelectWorkerRole}
        onUnlockOwnerWithPassword={handleUnlockOwnerWithPassword}
        onClose={() => setShowRoleModal(false)}
      />

      {/* Confirmación de eliminación */}
      <ConfirmDialog
        open={Boolean(deleteIntent && deleteCopy)}
        variant="danger"
        title={deleteCopy?.title || ''}
        description={deleteCopy?.description || ''}
        confirmLabel="Sí, eliminar"
        loading={isSyncing}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteIntent(null)}
      />

      {/* Confirmación obligatoria antes de actualizar archivos en Google Drive */}
      <ConfirmDialog
        open={Boolean(pendingSyncTarget)}
        variant="primary"
        title="¿Actualizar archivo Excel en Google Drive?"
        description="Se subirán los datos pendientes a Google Drive y luego se borrarán automáticamente de la memoria de este celular:"
        details={confirmSyncDetails}
        confirmLabel="Confirmar y actualizar"
        loading={isSyncing}
        onConfirm={() => void handleExecuteDriveSync()}
        onCancel={() => setPendingSyncTarget(null)}
      />

      {/* Confirmación obligatoria antes de modificar permisos en Google Drive */}
      <ConfirmDialog
        open={Boolean(shareIntent && shareConfirmCopy)}
        variant={shareConfirmCopy?.variant || 'primary'}
        title={shareConfirmCopy?.title || ''}
        description={shareConfirmCopy?.description || ''}
        confirmLabel={shareConfirmCopy?.confirmLabel || 'Confirmar'}
        loading={isManagingAccess}
        onConfirm={() => void handleExecuteShareIntent()}
        onCancel={() => setShareIntent(null)}
      />

      {/* Modal de inicio de sesión cuando el usuario necesita conectar su cuenta Google */}
      {authPromptAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-prompt-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E6DF] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="auth-prompt-title"
                  className="text-lg font-bold text-[#18221B]"
                >
                  Conecta tu cuenta de Google
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#526056]">
                  {isWorkerMode
                    ? 'Para subir sin iniciar sesión con cuenta de Google, pídele al propietario que active el enlace directo en la pestaña Google Drive y te envíe tu enlace de trabajador.'
                    : 'Inicia sesión con tu cuenta de Google o activa abajo el enlace directo para que nadie tenga que volver a iniciar sesión.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthPromptAction(null)}
                aria-label="Cerrar"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#526056] hover:bg-[#F1F4EE]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <GoogleSignInButton
                onClick={() => void handleGoogleLogin(authPromptAction)}
                loading={isLoggingIn}
              />
              {!isWorkerMode && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthPromptAction(null);
                    setActiveTab('drive');
                  }}
                  className="h-11 rounded-xl border border-[#1B4332] bg-white text-sm font-semibold text-[#1B4332] hover:bg-[#E9F2EC]"
                >
                  Configurar conexión sin cuenta Google
                </button>
              )}
              <button
                type="button"
                onClick={() => setAuthPromptAction(null)}
                className="h-11 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] text-sm font-semibold text-[#3A473D] hover:bg-[#EEF2EB]"
              >
                Seguir sin conectar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
