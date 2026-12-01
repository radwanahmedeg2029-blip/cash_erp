import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DataBackendMode, dataService } from '../services/dataService';
import { sessionService } from '../services/sessionService';
import { calculateTreasuryStats, TreasuryStats } from '../services/treasuryCalculations';
import {
  AppDatabaseState,
  ConfirmCollectionInput,
  CreateCollectionInput,
  CreateDisbursementInput,
  CreateUserInput,
  UpdateCollectionInput,
  UpdateDisbursementInput,
  UpdateUserInput,
  User,
} from '../types/models';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface AppDataContextValue {
  db: AppDatabaseState;
  stats: TreasuryStats;
  dataMode: DataBackendMode;
  isInitializing: boolean;
  initError: string | null;
  currentUser: User | null;
  loginNotice: string | null;
  toasts: ToastMessage[];
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  createCollection: (
    input: Omit<CreateCollectionInput, 'repId' | 'repName'>,
    overrideRep?: { id: string; name: string }
  ) => Promise<void>;
  confirmCollection: (
    collectionId: string,
    actualAmount: number,
    confirmationNotes: string
  ) => Promise<void>;
  updateCollection: (input: UpdateCollectionInput) => Promise<void>;
  deleteCollection: (collectionId: string) => Promise<void>;
  createDisbursement: (
    input: Omit<CreateDisbursementInput, 'createdById' | 'createdByName'>
  ) => Promise<void>;
  updateDisbursement: (input: UpdateDisbursementInput) => Promise<void>;
  deleteDisbursement: (id: string) => Promise<void>;
  createUser: (input: CreateUserInput) => Promise<void>;
  updateUser: (input: UpdateUserInput) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
  updateOpeningBalance: (amount: number) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<AppDatabaseState>(() => dataService.getSnapshot());
  const [isInitializing, setIsInitializing] = useState<boolean>(dataService.mode === 'supabase');
  const [initError, setInitError] = useState<string | null>(null);
  // Strict session restoration: only 'admin' and 'treasurer' can restore from sessionStorage.
  // 'rep' always starts logged out on page load / refresh.
  const [currentUser, setCurrentUser] = useState<User | null>(() =>
    dataService.mode === 'local'
      ? sessionService.restoreSession(dataService.getSnapshot().users)
      : null
  );
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Initialize data backend (loads initial Supabase tables + attaches Realtime channel)
  useEffect(() => {
    let active = true;

    const unsubscribe = dataService.subscribe((nextState) => {
      if (active) {
        setDb(nextState);
      }
    });

    const boot = async () => {
      try {
        const snapshot = await dataService.initialize();
        if (!active) return;
        setDb(snapshot);
        setInitError(null);
        // Restore sessionStorage for admin/treasurer after remote users list loads
        const restored = sessionService.restoreSession(snapshot.users);
        if (restored) {
          setCurrentUser(restored);
        }
      } catch (err) {
        if (!active) return;
        setInitError(
          err instanceof Error
            ? err.message
            : 'تعذر الاتصال بقاعدة البيانات. تأكد من تنفيذ ملف schema.sql وصحة بيانات الاتصال.'
        );
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    };

    void boot();

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Keep active user's permissions/status synced in real-time
  useEffect(() => {
    if (!currentUser || isInitializing || db.users.length === 0) return;
    const latest = db.users.find((u) => u.id === currentUser.id);
    if (!latest) {
      sessionService.clearSession();
      setCurrentUser(null);
      setLoginNotice('تم إنهاء الجلسة لأن الحساب لم يعد موجوداً.');
      return;
    }
    if (latest.status !== 'active') {
      sessionService.clearSession();
      setCurrentUser(null);
      setLoginNotice('تم إيقاف حسابك من قبل مدير النظام وإنهاء الجلسة.');
      return;
    }
    if (
      latest.fullName !== currentUser.fullName ||
      latest.role !== currentUser.role ||
      latest.username !== currentUser.username ||
      JSON.stringify(latest.permissions) !== JSON.stringify(currentUser.permissions)
    ) {
      setCurrentUser(latest);
      sessionService.saveSession(latest);
    }
  }, [db.users, currentUser, isInitializing]);

  const stats = useMemo(() => calculateTreasuryStats(db), [db]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await dataService.authenticate(username, password);
    if (result.error || !result.user) {
      return { ok: false, error: result.error || 'تعذر تسجيل الدخول.' };
    }
    setDb(dataService.getSnapshot());
    setLoginNotice(null);
    setCurrentUser(result.user);
    // Strict policy: rep is NOT stored in sessionStorage; admin & treasurer ARE stored in sessionStorage
    sessionService.saveSession(result.user);
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    sessionService.clearSession();
    setCurrentUser(null);
    setLoginNotice(null);
  }, []);

  const createCollection = useCallback(
    async (
      input: Omit<CreateCollectionInput, 'repId' | 'repName'>,
      overrideRep?: { id: string; name: string }
    ) => {
      if (!currentUser) return;
      const repId = overrideRep ? overrideRep.id : currentUser.id;
      const repName = overrideRep ? overrideRep.name : currentUser.fullName;
      await dataService.createCollection({
        ...input,
        repId,
        repName,
      });
      notify('تم تسجيل التحصيل بنجاح وإرساله لأمين الخزينة للتأكيد.', 'success');
    },
    [currentUser, notify]
  );

  const confirmCollection = useCallback(
    async (collectionId: string, actualAmount: number, confirmationNotes: string) => {
      if (!currentUser) return;
      const payload: ConfirmCollectionInput = {
        collectionId,
        actualAmount,
        confirmedById: currentUser.id,
        confirmedByName: currentUser.fullName,
        confirmationNotes,
      };
      await dataService.confirmCollection(payload);
      notify('تم تأكيد الاستلام وترحيل المبلغ الفعلي إلى رصيد الخزينة فوراً.', 'success');
    },
    [currentUser, notify]
  );

  const updateCollection = useCallback(
    async (input: UpdateCollectionInput) => {
      if (!currentUser) return;
      await dataService.updateCollection({
        ...input,
        confirmedById: input.confirmedById ?? currentUser.id,
        confirmedByName: input.confirmedByName ?? currentUser.fullName,
      });
      notify('تم تحديث بيانات التحصيل وإعادة احتساب الأرصدة.', 'success');
    },
    [currentUser, notify]
  );

  const deleteCollection = useCallback(
    async (collectionId: string) => {
      try {
        await dataService.deleteCollection(collectionId);
        notify('تم حذف عملية التحصيل بنجاح.', 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر حذف عملية التحصيل.', 'error');
      }
    },
    [notify]
  );

  const createDisbursement = useCallback(
    async (input: Omit<CreateDisbursementInput, 'createdById' | 'createdByName'>) => {
      if (!currentUser) return;
      await dataService.createDisbursement({
        ...input,
        createdById: currentUser.id,
        createdByName: currentUser.fullName,
      });
      notify('تم تسجيل حركة الصرف وخصم المبلغ من رصيد الخزينة فوراً.', 'success');
    },
    [currentUser, notify]
  );

  const updateDisbursement = useCallback(
    async (input: UpdateDisbursementInput) => {
      await dataService.updateDisbursement(input);
      notify('تم تحديث حركة الصرف بنجاح.', 'success');
    },
    [notify]
  );

  const deleteDisbursement = useCallback(
    async (id: string) => {
      try {
        await dataService.deleteDisbursement(id);
        notify('تم حذف حركة الصرف وإعادة احتساب رصيد الخزينة.', 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر حذف حركة الصرف.', 'error');
      }
    },
    [notify]
  );

  const createUser = useCallback(
    async (input: CreateUserInput) => {
      await dataService.createUser(input);
      notify(`تم إنشاء حساب "${input.fullName}" بنجاح.`, 'success');
    },
    [notify]
  );

  const updateUser = useCallback(
    async (input: UpdateUserInput) => {
      await dataService.updateUser(input);
      notify(`تم حفظ تعديلات المستخدم "${input.fullName}".`, 'success');
    },
    [notify]
  );

  const deleteUser = useCallback(
    async (userId: string) => {
      await dataService.deleteUser(userId);
      notify('تم حذف المستخدم من النظام.', 'info');
    },
    [notify]
  );

  const updateOpeningBalance = useCallback(
    async (amount: number) => {
      try {
        await dataService.updateOpeningBalance(amount);
        notify('تم تحديث الرصيد الافتتاحي للخزينة.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر تحديث الرصيد الافتتاحي.', 'error');
      }
    },
    [notify]
  );

  const resetDemoData = useCallback(async () => {
    try {
      const fresh = await dataService.resetDemoData();
      notify('تم إفراغ جميع بيانات الحركات وتصفير الأرصدة بنجاح.', 'info');
      if (currentUser) {
        const stillExists = fresh.users.find((u) => u.id === currentUser.id);
        if (!stillExists) {
          sessionService.clearSession();
          setCurrentUser(null);
        }
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر إفراغ البيانات.', 'error');
    }
  }, [currentUser, notify]);

  const value = useMemo<AppDataContextValue>(
    () => ({
      db,
      stats,
      dataMode: dataService.mode,
      isInitializing,
      initError,
      currentUser,
      loginNotice,
      toasts,
      login,
      logout,
      notify,
      dismissToast,
      createCollection,
      confirmCollection,
      updateCollection,
      deleteCollection,
      createDisbursement,
      updateDisbursement,
      deleteDisbursement,
      createUser,
      updateUser,
      deleteUser,
      updateOpeningBalance,
      resetDemoData,
    }),
    [
      db,
      stats,
      isInitializing,
      initError,
      currentUser,
      loginNotice,
      toasts,
      login,
      logout,
      notify,
      dismissToast,
      createCollection,
      confirmCollection,
      updateCollection,
      deleteCollection,
      createDisbursement,
      updateDisbursement,
      deleteDisbursement,
      createUser,
      updateUser,
      deleteUser,
      updateOpeningBalance,
      resetDemoData,
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used inside AppDataProvider');
  }
  return ctx;
}
