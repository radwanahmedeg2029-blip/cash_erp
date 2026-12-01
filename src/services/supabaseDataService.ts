import { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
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
} from '../types/models';
import type { DataChangeListener, IDataService } from './dataService';

interface DbUserRow {
  id: string;
  full_name: string;
  username: string;
  role: User['role'];
  status: User['status'];
  view_rep_report: boolean;
  view_customer_report: boolean;
  view_treasury_report: boolean;
  export_pdf: boolean;
  share_whatsapp: boolean;
  share_email: boolean;
  created_at: string;
}

interface DbCollectionRow {
  id: string;
  rep_id: string;
  rep_name: string;
  customer_name: string;
  reported_amount: number | string;
  actual_amount: number | string | null;
  difference: number | string | null;
  payment_method: CollectionRecord['paymentMethod'];
  status: CollectionRecord['status'];
  notes: string;
  created_at: string;
  confirmed_at: string | null;
  confirmed_by_id: string | null;
  confirmed_by_name: string | null;
  confirmation_notes: string;
}

interface DbDisbursementRow {
  id: string;
  beneficiary: string;
  amount: number | string;
  category: DisbursementRecord['category'];
  notes: string;
  created_at: string;
  created_by_id: string;
  created_by_name: string;
}

const SAFE_USER_COLUMNS =
  'id, full_name, username, role, status, view_rep_report, view_customer_report, view_treasury_report, export_pdf, share_whatsapp, share_email, created_at';

function mapUser(row: DbUserRow): User {
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    password: '',
    role: row.role,
    status: row.status,
    permissions: {
      viewRepReport: Boolean(row.view_rep_report),
      viewCustomerReport: Boolean(row.view_customer_report),
      viewTreasuryReport: Boolean(row.view_treasury_report),
      exportPdf: Boolean(row.export_pdf),
      shareWhatsApp: Boolean(row.share_whatsapp),
      shareEmail: Boolean(row.share_email),
    },
    createdAt: row.created_at,
  };
}

function mapCollection(row: DbCollectionRow): CollectionRecord {
  return {
    id: row.id,
    repId: row.rep_id,
    repName: row.rep_name,
    customerName: row.customer_name,
    reportedAmount: Number(row.reported_amount),
    actualAmount: row.actual_amount === null ? null : Number(row.actual_amount),
    difference: row.difference === null ? null : Number(row.difference),
    paymentMethod: row.payment_method,
    status: row.status,
    notes: row.notes || '',
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
    confirmedById: row.confirmed_by_id,
    confirmedByName: row.confirmed_by_name,
    confirmationNotes: row.confirmation_notes || '',
  };
}

function mapDisbursement(row: DbDisbursementRow): DisbursementRecord {
  return {
    id: row.id,
    beneficiary: row.beneficiary,
    amount: Number(row.amount),
    category: row.category,
    notes: row.notes || '',
    createdAt: row.created_at,
    createdById: row.created_by_id,
    createdByName: row.created_by_name,
  };
}

function formatSupabaseError(error: { message?: string; code?: string } | null, fallback: string): Error {
  if (!error) return new Error(fallback);
  if (error.message?.toLowerCase().includes('secret api key')) {
    return new Error(
      'تم إدخال المفتاح السري (Secret key) في VITE_SUPABASE_ANON_KEY. يرجى استبداله بالمفتاح العام (Publishable key الذي يبدأ بـ sb_publishable_ أو مفتاح anon public) من إعدادات Supabase → API Keys.'
    );
  }
  if (error.code === '23505') return new Error('اسم الدخول مستخدم بالفعل، يرجى اختيار اسم آخر.');
  if (error.code === '23503') return new Error('لا يمكن حذف هذا السجل لارتباطه بعمليات مالية مسجلة.');
  return new Error(error.message || fallback);
}

export class SupabaseRealtimeDataService implements IDataService {
  readonly mode = 'supabase' as const;
  private client: SupabaseClient;
  private state: AppDatabaseState;
  private listeners: Set<DataChangeListener> = new Set();
  private channel: RealtimeChannel | null = null;
  private refreshPromise: Promise<AppDatabaseState> | null = null;

  constructor(client: SupabaseClient) {
    this.client = client;
    this.state = {
      version: 2,
      openingBalance: 0,
      currency: 'ج.م',
      users: [],
      collections: [],
      disbursements: [],
      lastUpdated: new Date().toISOString(),
    };
  }

  getSnapshot(): AppDatabaseState {
    return this.state;
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  async initialize(): Promise<AppDatabaseState> {
    const loaded = await this.refreshAll();
    this.startRealtimeChannel();
    return loaded;
  }

  private startRealtimeChannel(): void {
    if (this.channel) return;
    const handleChange = () => {
      void this.refreshAll();
    };

    this.channel = this.client
      .channel('khazeena-supabase-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collections' }, handleChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'disbursements' }, handleChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_users' }, handleChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'treasury_settings' }, handleChange)
      .subscribe();
  }

  async refreshAll(): Promise<AppDatabaseState> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      const [settingsRes, usersRes, collectionsRes, disbursementsRes] = await Promise.all([
        this.client.from('treasury_settings').select('opening_balance, currency, updated_at').eq('id', 1).maybeSingle(),
        this.client.from('app_users').select(SAFE_USER_COLUMNS).order('created_at', { ascending: true }),
        this.client.from('collections').select('*').order('created_at', { ascending: false }),
        this.client.from('disbursements').select('*').order('created_at', { ascending: false }),
      ]);

      if (settingsRes.error) throw formatSupabaseError(settingsRes.error, 'تعذر تحميل إعدادات الخزينة.');
      if (usersRes.error) throw formatSupabaseError(usersRes.error, 'تعذر تحميل المستخدمين.');
      if (collectionsRes.error) throw formatSupabaseError(collectionsRes.error, 'تعذر تحميل التحصيلات.');
      if (disbursementsRes.error) throw formatSupabaseError(disbursementsRes.error, 'تعذر تحميل الصرف.');

      this.state = {
        version: 2,
        openingBalance: settingsRes.data ? Number(settingsRes.data.opening_balance) : 0,
        currency: settingsRes.data?.currency || 'ج.م',
        users: ((usersRes.data || []) as DbUserRow[]).map(mapUser),
        collections: ((collectionsRes.data || []) as DbCollectionRow[]).map(mapCollection),
        disbursements: ((disbursementsRes.data || []) as DbDisbursementRow[]).map(mapDisbursement),
        lastUpdated: new Date().toISOString(),
      };

      this.emit();
      return this.state;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  subscribe(listener: DataChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async authenticate(username: string, password: string): Promise<{ user?: User; error?: string }> {
    const { data, error } = await this.client.rpc('authenticate_app_user', {
      p_username: username.trim(),
      p_password: password,
    });
    if (error) return { error: 'تعذر الاتصال بقاعدة بيانات Supabase للتحقق من الدخول.' };

    const row = Array.isArray(data) ? (data[0] as DbUserRow | undefined) : undefined;
    if (!row) return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
    if (row.status !== 'active') return { error: 'هذا الحساب موقوف حالياً. يرجى مراجعة مدير النظام.' };

    const refreshed = await this.refreshAll();
    const mapped = mapUser(row);
    if (refreshed.users.length === 0) {
      return {
        error:
          'تم التحقق من بيانات الدخول، لكن سياسات الأمان (RLS) في Supabase تمنع قراءة الجداول. يرجى تنفيذ أوامر الصلاحيات (RLS / Policies) في SQL Editor.',
      };
    }
    return { user: mapped };
  }

  async createCollection(input: CreateCollectionInput): Promise<CollectionRecord> {
    const { data, error } = await this.client
      .from('collections')
      .insert({
        rep_id: input.repId,
        rep_name: input.repName,
        customer_name: input.customerName.trim(),
        reported_amount: Math.round(input.reportedAmount * 100) / 100,
        payment_method: input.paymentMethod,
        status: 'pending',
        notes: input.notes.trim(),
      })
      .select('*')
      .single();

    if (error || !data) throw formatSupabaseError(error, 'تعذر حفظ عملية التحصيل.');
    await this.refreshAll();
    return mapCollection(data as DbCollectionRow);
  }

  async confirmCollection(input: ConfirmCollectionInput): Promise<CollectionRecord> {
    const { data, error } = await this.client
      .from('collections')
      .update({
        actual_amount: Math.round(input.actualAmount * 100) / 100,
        status: 'confirmed',
        confirmed_at: new Date().toISOString(),
        confirmed_by_id: input.confirmedById,
        confirmed_by_name: input.confirmedByName,
        confirmation_notes: input.confirmationNotes.trim(),
      })
      .eq('id', input.collectionId)
      .select('*')
      .single();

    if (error || !data) throw formatSupabaseError(error, 'تعذر تأكيد استلام التحصيل.');
    await this.refreshAll();
    return mapCollection(data as DbCollectionRow);
  }

  async updateCollection(input: UpdateCollectionInput): Promise<CollectionRecord> {
    const reported = Math.round(input.reportedAmount * 100) / 100;
    const isConfirmed = input.status === 'confirmed';
    const actual = isConfirmed ? Math.round((input.actualAmount ?? reported) * 100) / 100 : null;

    const { data, error } = await this.client
      .from('collections')
      .update({
        customer_name: input.customerName.trim(),
        reported_amount: reported,
        actual_amount: actual,
        payment_method: input.paymentMethod,
        status: input.status,
        notes: input.notes.trim(),
        confirmation_notes: isConfirmed ? input.confirmationNotes.trim() : '',
        confirmed_at: isConfirmed ? new Date().toISOString() : null,
        confirmed_by_id: isConfirmed ? input.confirmedById || null : null,
        confirmed_by_name: isConfirmed ? input.confirmedByName || null : null,
      })
      .eq('id', input.collectionId)
      .select('*')
      .single();

    if (error || !data) throw formatSupabaseError(error, 'تعذر تحديث بيانات التحصيل.');
    await this.refreshAll();
    return mapCollection(data as DbCollectionRow);
  }

  async deleteCollection(collectionId: string): Promise<void> {
    const { error } = await this.client.from('collections').delete().eq('id', collectionId);
    if (error) throw formatSupabaseError(error, 'تعذر حذف عملية التحصيل.');
    await this.refreshAll();
  }

  async createDisbursement(input: CreateDisbursementInput): Promise<DisbursementRecord> {
    const { data, error } = await this.client
      .from('disbursements')
      .insert({
        beneficiary: input.beneficiary.trim(),
        amount: Math.round(input.amount * 100) / 100,
        category: input.category,
        notes: input.notes.trim(),
        created_by_id: input.createdById,
        created_by_name: input.createdByName,
      })
      .select('*')
      .single();

    if (error || !data) throw formatSupabaseError(error, 'تعذر تسجيل حركة الصرف.');
    await this.refreshAll();
    return mapDisbursement(data as DbDisbursementRow);
  }

  async updateDisbursement(input: UpdateDisbursementInput): Promise<DisbursementRecord> {
    const { data, error } = await this.client
      .from('disbursements')
      .update({
        beneficiary: input.beneficiary.trim(),
        amount: Math.round(input.amount * 100) / 100,
        category: input.category,
        notes: input.notes.trim(),
      })
      .eq('id', input.id)
      .select('*')
      .single();

    if (error || !data) throw formatSupabaseError(error, 'تعذر تعديل حركة الصرف.');
    await this.refreshAll();
    return mapDisbursement(data as DbDisbursementRow);
  }

  async deleteDisbursement(id: string): Promise<void> {
    const { error } = await this.client.from('disbursements').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'تعذر حذف حركة الصرف.');
    await this.refreshAll();
  }

  async createUser(input: CreateUserInput): Promise<User> {
    const { data, error } = await this.client.rpc('create_app_user', {
      p_full_name: input.fullName.trim(),
      p_username: input.username.trim(),
      p_password: input.password,
      p_role: input.role,
      p_status: input.status,
      p_view_rep_report: input.permissions.viewRepReport,
      p_view_customer_report: input.permissions.viewCustomerReport,
      p_view_treasury_report: input.role === 'rep' ? false : input.permissions.viewTreasuryReport,
      p_export_pdf: input.permissions.exportPdf,
      p_share_whatsapp: input.permissions.shareWhatsApp,
      p_share_email: input.permissions.shareEmail,
    });

    if (error) throw formatSupabaseError(error, 'تعذر إنشاء المستخدم الجديد.');
    const row = Array.isArray(data) ? (data[0] as DbUserRow | undefined) : undefined;
    if (!row) throw new Error('تعذر قراءة بيانات المستخدم بعد الإنشاء.');
    await this.refreshAll();
    return mapUser(row);
  }

  async updateUser(input: UpdateUserInput): Promise<User> {
    const { data, error } = await this.client.rpc('update_app_user', {
      p_id: input.id,
      p_full_name: input.fullName.trim(),
      p_username: input.username.trim(),
      p_password: input.password && input.password.trim().length > 0 ? input.password.trim() : null,
      p_role: input.role,
      p_status: input.status,
      p_view_rep_report: input.permissions.viewRepReport,
      p_view_customer_report: input.permissions.viewCustomerReport,
      p_view_treasury_report: input.role === 'rep' ? false : input.permissions.viewTreasuryReport,
      p_export_pdf: input.permissions.exportPdf,
      p_share_whatsapp: input.permissions.shareWhatsApp,
      p_share_email: input.permissions.shareEmail,
    });

    if (error) throw formatSupabaseError(error, 'تعذر حفظ تعديلات المستخدم.');
    const row = Array.isArray(data) ? (data[0] as DbUserRow | undefined) : undefined;
    if (!row) throw new Error('المستخدم غير موجود.');
    await this.refreshAll();
    return mapUser(row);
  }

  async deleteUser(userId: string): Promise<void> {
    const activeAdmins = this.state.users.filter(
      (u) => u.role === 'admin' && u.status === 'active' && u.id !== userId
    );
    const target = this.state.users.find((u) => u.id === userId);
    if (target?.role === 'admin' && activeAdmins.length === 0) {
      throw new Error('لا يمكن حذف مدير النظام الوحيد النشط.');
    }

    const { error } = await this.client.from('app_users').delete().eq('id', userId);
    if (error) throw formatSupabaseError(error, 'تعذر حذف المستخدم.');
    await this.refreshAll();
  }

  async updateOpeningBalance(amount: number): Promise<void> {
    const { error } = await this.client.from('treasury_settings').upsert({
      id: 1,
      opening_balance: Math.round(amount * 100) / 100,
      currency: this.state.currency,
      updated_at: new Date().toISOString(),
    });
    if (error) throw formatSupabaseError(error, 'تعذر تحديث الرصيد الافتتاحي.');
    await this.refreshAll();
  }

  async resetDemoData(): Promise<AppDatabaseState> {
    const delCol = await this.client
      .from('collections')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (delCol.error) throw formatSupabaseError(delCol.error, 'تعذر إفراغ جدول التحصيلات.');

    const delDis = await this.client
      .from('disbursements')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (delDis.error) throw formatSupabaseError(delDis.error, 'تعذر إفراغ جدول الصرف.');

    await this.updateOpeningBalance(0);
    return this.refreshAll();
  }
}
