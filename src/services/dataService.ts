import {
  AppDatabaseState,
  CollectionRecord,
  ConfirmCollectionInput,
  CreateCollectionInput,
  CreateDisbursementInput,
  CreateUserInput,
  DisbursementRecord,
  UpdateCollectionInput,
  UpdateDisbursementInput,
  UpdateUserInput,
  User,
  UserPermissions,
} from '../types/models';
import { isSupabaseConfigured, supabaseClient } from './supabaseClient';
import { SupabaseRealtimeDataService } from './supabaseDataService';

const DB_STORAGE_KEY = 'khazeena_db_v2';
const LEGACY_DB_STORAGE_KEY = 'khazeena_db_v1';
const REALTIME_CHANNEL_NAME = 'khazeena_realtime_sync_v2';
const DB_VERSION = 2;

export type DataChangeListener = (state: AppDatabaseState) => void;
export type DataBackendMode = 'supabase' | 'local';

/**
 * Cloud-ready Real-Time Data Service Contract.
 * Automatically backed by Supabase Realtime when VITE_SUPABASE_URL &
 * VITE_SUPABASE_ANON_KEY are configured, or LocalRealtimeDataService otherwise.
 */
export interface IDataService {
  readonly mode: DataBackendMode;
  initialize(): Promise<AppDatabaseState>;
  getSnapshot(): AppDatabaseState;
  subscribe(listener: DataChangeListener): () => void;
  authenticate(username: string, password: string): Promise<{ user?: User; error?: string }>;
  createCollection(input: CreateCollectionInput): Promise<CollectionRecord>;
  confirmCollection(input: ConfirmCollectionInput): Promise<CollectionRecord>;
  updateCollection(input: UpdateCollectionInput): Promise<CollectionRecord>;
  deleteCollection(collectionId: string): Promise<void>;
  createDisbursement(input: CreateDisbursementInput): Promise<DisbursementRecord>;
  updateDisbursement(input: UpdateDisbursementInput): Promise<DisbursementRecord>;
  deleteDisbursement(id: string): Promise<void>;
  createUser(input: CreateUserInput): Promise<User>;
  updateUser(input: UpdateUserInput): Promise<User>;
  deleteUser(userId: string): Promise<void>;
  updateOpeningBalance(amount: number): Promise<void>;
  resetDemoData(): Promise<AppDatabaseState>;
}

export function getDefaultPermissionsForRole(role: User['role']): UserPermissions {
  if (role === 'admin' || role === 'treasurer') {
    return {
      viewRepReport: true,
      viewCustomerReport: true,
      viewTreasuryReport: true,
      exportPdf: true,
      shareWhatsApp: true,
      shareEmail: true,
    };
  }
  return {
    viewRepReport: false,
    viewCustomerReport: false,
    viewTreasuryReport: false,
    exportPdf: false,
    shareWhatsApp: false,
    shareEmail: false,
  };
}

function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

function isoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

function buildSeedState(): AppDatabaseState {
  const users: User[] = [
    {
      id: 'usr_admin_1',
      fullName: 'أحمد رضوان',
      username: 'admin',
      password: '123',
      role: 'admin',
      status: 'active',
      permissions: getDefaultPermissionsForRole('admin'),
      createdAt: isoHoursAgo(720),
    },
    {
      id: 'usr_treasurer_1',
      fullName: 'خالد المنصوري',
      username: 'treasurer',
      password: '123',
      role: 'treasurer',
      status: 'active',
      permissions: getDefaultPermissionsForRole('treasurer'),
      createdAt: isoHoursAgo(600),
    },
    {
      id: 'usr_rep_1',
      fullName: 'محمود سعيد',
      username: 'rep1',
      password: '123',
      role: 'rep',
      status: 'active',
      permissions: getDefaultPermissionsForRole('rep'),
      createdAt: isoHoursAgo(500),
    },
    {
      id: 'usr_rep_2',
      fullName: 'كريم عبد الله',
      username: 'rep2',
      password: '123',
      role: 'rep',
      status: 'active',
      permissions: getDefaultPermissionsForRole('rep'),
      createdAt: isoHoursAgo(480),
    },
  ];

  return {
    version: DB_VERSION,
    openingBalance: 0,
    currency: 'ج.م',
    users,
    collections: [],
    disbursements: [],
    lastUpdated: new Date().toISOString(),
  };
}

class LocalRealtimeDataService implements IDataService {
  readonly mode: DataBackendMode = 'local';
  private state: AppDatabaseState;
  private listeners: Set<DataChangeListener> = new Set();
  private channel: BroadcastChannel | null = null;

  constructor() {
    this.state = this.loadInitialState();
    this.initRealtimeListeners();
  }

  async initialize(): Promise<AppDatabaseState> {
    return this.getSnapshot();
  }

  private loadInitialState(): AppDatabaseState {
    try {
      localStorage.removeItem(LEGACY_DB_STORAGE_KEY);
      const raw = localStorage.getItem(DB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppDatabaseState;
        if (
          parsed &&
          parsed.version === DB_VERSION &&
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.collections) &&
          Array.isArray(parsed.disbursements)
        ) {
          return parsed;
        }
      }
    } catch {
      // Fallback to clean state if corrupted or unavailable
    }

    const seeded = buildSeedState();
    this.persistToStorage(seeded);
    return seeded;
  }

  private persistToStorage(nextState: AppDatabaseState): void {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // Ignore storage quota errors
    }
  }

  private initRealtimeListeners(): void {
    if (typeof window === 'undefined') return;

    if ('BroadcastChannel' in window) {
      try {
        this.channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent) => {
          const incoming = event.data as AppDatabaseState | undefined;
          if (
            incoming &&
            incoming.version === DB_VERSION &&
            incoming.lastUpdated !== this.state.lastUpdated
          ) {
            this.state = incoming;
            this.emit();
          }
        };
      } catch {
        this.channel = null;
      }
    }

    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key === DB_STORAGE_KEY && event.newValue) {
        try {
          const incoming = JSON.parse(event.newValue) as AppDatabaseState;
          if (incoming && incoming.version === DB_VERSION) {
            this.state = incoming;
            this.emit();
          }
        } catch {
          // Ignore invalid JSON from storage event
        }
      }
    });
  }

  private commit(nextState: AppDatabaseState): void {
    const stamped: AppDatabaseState = {
      ...nextState,
      lastUpdated: new Date().toISOString(),
    };
    this.state = stamped;
    this.persistToStorage(stamped);
    this.emit();

    if (this.channel) {
      try {
        this.channel.postMessage(stamped);
      } catch {
        // Channel might be closed
      }
    }
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  getSnapshot(): AppDatabaseState {
    return this.state;
  }

  subscribe(listener: DataChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async authenticate(username: string, password: string): Promise<{ user?: User; error?: string }> {
    const cleanUsername = username.trim().toLowerCase();
    const matched = this.state.users.find(
      (u) => u.username.trim().toLowerCase() === cleanUsername && u.password === password
    );

    if (!matched) {
      return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
    }

    if (matched.status !== 'active') {
      return { error: 'هذا الحساب موقوف حالياً. يرجى مراجعة مدير النظام.' };
    }

    return { user: matched };
  }

  async createCollection(input: CreateCollectionInput): Promise<CollectionRecord> {
    const record: CollectionRecord = {
      id: generateId('col'),
      repId: input.repId,
      repName: input.repName,
      customerName: input.customerName.trim(),
      reportedAmount: Math.round(input.reportedAmount * 100) / 100,
      actualAmount: null,
      difference: null,
      paymentMethod: input.paymentMethod,
      status: 'pending',
      notes: input.notes.trim(),
      createdAt: new Date().toISOString(),
      confirmedAt: null,
      confirmedById: null,
      confirmedByName: null,
      confirmationNotes: '',
    };

    this.commit({
      ...this.state,
      collections: [record, ...this.state.collections],
    });

    return record;
  }

  async confirmCollection(input: ConfirmCollectionInput): Promise<CollectionRecord> {
    const existing = this.state.collections.find((c) => c.id === input.collectionId);
    if (!existing) {
      throw new Error('لم يتم العثور على عملية التحصيل المطلوبة.');
    }

    const actual = Math.round(input.actualAmount * 100) / 100;
    const diff = Math.round((actual - existing.reportedAmount) * 100) / 100;

    const updated: CollectionRecord = {
      ...existing,
      actualAmount: actual,
      difference: diff,
      status: 'confirmed',
      confirmedAt: new Date().toISOString(),
      confirmedById: input.confirmedById,
      confirmedByName: input.confirmedByName,
      confirmationNotes: input.confirmationNotes.trim(),
    };

    this.commit({
      ...this.state,
      collections: this.state.collections.map((c) => (c.id === updated.id ? updated : c)),
    });

    return updated;
  }

  async updateCollection(input: UpdateCollectionInput): Promise<CollectionRecord> {
    const existing = this.state.collections.find((c) => c.id === input.collectionId);
    if (!existing) {
      throw new Error('عملية التحصيل غير موجودة.');
    }

    const reported = Math.round(input.reportedAmount * 100) / 100;
    const isConfirmed = input.status === 'confirmed';
    const actual = isConfirmed
      ? Math.round((input.actualAmount ?? reported) * 100) / 100
      : null;
    const diff = isConfirmed && actual !== null ? Math.round((actual - reported) * 100) / 100 : null;

    const updated: CollectionRecord = {
      ...existing,
      customerName: input.customerName.trim(),
      reportedAmount: reported,
      actualAmount: actual,
      difference: diff,
      paymentMethod: input.paymentMethod,
      status: input.status,
      notes: input.notes.trim(),
      confirmationNotes: isConfirmed ? input.confirmationNotes.trim() : '',
      confirmedAt: isConfirmed ? existing.confirmedAt || new Date().toISOString() : null,
      confirmedById: isConfirmed ? existing.confirmedById || input.confirmedById || null : null,
      confirmedByName: isConfirmed ? existing.confirmedByName || input.confirmedByName || null : null,
    };

    this.commit({
      ...this.state,
      collections: this.state.collections.map((c) => (c.id === updated.id ? updated : c)),
    });

    return updated;
  }

  async deleteCollection(collectionId: string): Promise<void> {
    this.commit({
      ...this.state,
      collections: this.state.collections.filter((c) => c.id !== collectionId),
    });
  }

  async createDisbursement(input: CreateDisbursementInput): Promise<DisbursementRecord> {
    const record: DisbursementRecord = {
      id: generateId('dis'),
      beneficiary: input.beneficiary.trim(),
      amount: Math.round(input.amount * 100) / 100,
      category: input.category,
      notes: input.notes.trim(),
      createdAt: new Date().toISOString(),
      createdById: input.createdById,
      createdByName: input.createdByName,
    };

    this.commit({
      ...this.state,
      disbursements: [record, ...this.state.disbursements],
    });

    return record;
  }

  async updateDisbursement(input: UpdateDisbursementInput): Promise<DisbursementRecord> {
    const existing = this.state.disbursements.find((d) => d.id === input.id);
    if (!existing) {
      throw new Error('حركة الصرف غير موجودة.');
    }

    const updated: DisbursementRecord = {
      ...existing,
      beneficiary: input.beneficiary.trim(),
      amount: Math.round(input.amount * 100) / 100,
      category: input.category,
      notes: input.notes.trim(),
    };

    this.commit({
      ...this.state,
      disbursements: this.state.disbursements.map((d) => (d.id === updated.id ? updated : d)),
    });

    return updated;
  }

  async deleteDisbursement(id: string): Promise<void> {
    this.commit({
      ...this.state,
      disbursements: this.state.disbursements.filter((d) => d.id !== id),
    });
  }

  async createUser(input: CreateUserInput): Promise<User> {
    const normalizedUsername = input.username.trim().toLowerCase();
    const duplicate = this.state.users.some(
      (u) => u.username.trim().toLowerCase() === normalizedUsername
    );
    if (duplicate) {
      throw new Error('اسم الدخول مستخدم بالفعل، يرجى اختيار اسم آخر.');
    }

    const user: User = {
      id: generateId('usr'),
      fullName: input.fullName.trim(),
      username: input.username.trim(),
      password: input.password,
      role: input.role,
      status: input.status,
      permissions: { ...input.permissions },
      createdAt: new Date().toISOString(),
    };

    this.commit({
      ...this.state,
      users: [...this.state.users, user],
    });

    return user;
  }

  async updateUser(input: UpdateUserInput): Promise<User> {
    const existing = this.state.users.find((u) => u.id === input.id);
    if (!existing) {
      throw new Error('المستخدم غير موجود.');
    }

    const normalizedUsername = input.username.trim().toLowerCase();
    const duplicate = this.state.users.some(
      (u) => u.id !== input.id && u.username.trim().toLowerCase() === normalizedUsername
    );
    if (duplicate) {
      throw new Error('اسم الدخول مستخدم لحساب آخر بالفعل.');
    }

    const updated: User = {
      ...existing,
      fullName: input.fullName.trim(),
      username: input.username.trim(),
      password: input.password && input.password.length > 0 ? input.password : existing.password,
      role: input.role,
      status: input.status,
      permissions: { ...input.permissions },
    };

    this.commit({
      ...this.state,
      users: this.state.users.map((u) => (u.id === updated.id ? updated : u)),
      collections: this.state.collections.map((c) =>
        c.repId === updated.id ? { ...c, repName: updated.fullName } : c
      ),
    });

    return updated;
  }

  async deleteUser(userId: string): Promise<void> {
    const activeAdmins = this.state.users.filter(
      (u) => u.role === 'admin' && u.status === 'active' && u.id !== userId
    );
    const target = this.state.users.find((u) => u.id === userId);
    if (target?.role === 'admin' && activeAdmins.length === 0) {
      throw new Error('لا يمكن حذف مدير النظام الوحيد النشط.');
    }

    this.commit({
      ...this.state,
      users: this.state.users.filter((u) => u.id !== userId),
    });
  }

  async updateOpeningBalance(amount: number): Promise<void> {
    this.commit({
      ...this.state,
      openingBalance: Math.round(amount * 100) / 100,
    });
  }

  async resetDemoData(): Promise<AppDatabaseState> {
    const seeded = buildSeedState();
    this.commit(seeded);
    return seeded;
  }
}

export const dataService: IDataService =
  isSupabaseConfigured && supabaseClient
    ? new SupabaseRealtimeDataService(supabaseClient)
    : new LocalRealtimeDataService();
