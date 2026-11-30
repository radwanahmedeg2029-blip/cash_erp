import React, { useEffect, useState } from 'react';
import {
  Check,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { getDefaultPermissionsForRole } from '../services/dataService';
import { User, UserPermissions, UserRole, UserStatus } from '../types/models';
import { getRoleLabel, getUserStatusLabel } from '../utils/formatters';
import { ConfirmDialog, Modal } from './Modal';

const PERMISSION_LABELS: Array<{ key: keyof UserPermissions; label: string; group: 'reports' | 'actions' }> = [
  { key: 'viewRepReport', label: 'تقرير تحصيلات مندوب', group: 'reports' },
  { key: 'viewCustomerReport', label: 'تقرير تحصيلات عميل', group: 'reports' },
  { key: 'viewTreasuryReport', label: 'تقرير حركة الخزينة', group: 'reports' },
  { key: 'exportPdf', label: 'تصدير التقارير PDF', group: 'actions' },
  { key: 'shareWhatsApp', label: 'مشاركة عبر واتساب', group: 'actions' },
  { key: 'shareEmail', label: 'مشاركة عبر البريد الإلكتروني', group: 'actions' },
];

export function UsersManagementView() {
  const { db, currentUser, createUser, updateUser, deleteUser, resetDemoData, notify } =
    useAppData();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('rep');
  const [status, setStatus] = useState<UserStatus>('active');
  const [permissions, setPermissions] = useState<UserPermissions>(
    getDefaultPermissionsForRole('rep')
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    setFormError(null);
    setSaving(false);
    if (editingUser) {
      setFullName(editingUser.fullName);
      setUsername(editingUser.username);
      setPassword('');
      setRole(editingUser.role);
      setStatus(editingUser.status);
      setPermissions({ ...editingUser.permissions });
    } else {
      setFullName('');
      setUsername('');
      setPassword('');
      setRole('rep');
      setStatus('active');
      setPermissions(getDefaultPermissionsForRole('rep'));
    }
  }, [modalOpen, editingUser]);

  // Strict RBAC guard: Only Admin can view or interact with User Management
  if (currentUser?.role !== 'admin') {
    return null;
  }

  const handleOpenCreate = () => {
    setEditingUser(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (user: User) => {
    setEditingUser(user);
    setModalOpen(true);
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (!editingUser) {
      setPermissions(getDefaultPermissionsForRole(nextRole));
    } else if (nextRole === 'rep') {
      // Sales Rep must remain isolated from Treasury Report
      setPermissions((prev) => ({ ...prev, viewTreasuryReport: false }));
    }
  };

  const togglePermission = (key: keyof UserPermissions) => {
    // Enforce strict data isolation: Sales Reps can never be granted Treasury Report access
    if (role === 'rep' && key === 'viewTreasuryReport') {
      return;
    }
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim()) {
      setFormError('يرجى إدخال الاسم الكامل للمستخدم.');
      return;
    }
    if (!username.trim()) {
      setFormError('يرجى إدخال اسم الدخول.');
      return;
    }
    if (!editingUser && password.trim().length < 3) {
      setFormError('يرجى إدخال كلمة مرور لا تقل عن 3 أحرف.');
      return;
    }

    const sanitizedPermissions: UserPermissions =
      role === 'rep' ? { ...permissions, viewTreasuryReport: false } : permissions;

    setSaving(true);
    try {
      if (editingUser) {
        await updateUser({
          id: editingUser.id,
          fullName,
          username,
          password: password.trim() || undefined,
          role,
          status,
          permissions: sanitizedPermissions,
        });
      } else {
        await createUser({
          fullName,
          username,
          password: password.trim(),
          role,
          status,
          permissions: sanitizedPermissions,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المستخدم.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user: User) => {
    if (user.id === currentUser.id && user.status === 'active') {
      notify('لا يمكنك إيقاف حسابك الحالي أثناء تسجيل الدخول.', 'error');
      return;
    }
    try {
      await updateUser({
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        role: user.role,
        status: user.status === 'active' ? 'suspended' : 'active',
        permissions: user.permissions,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر تحديث حالة الحساب.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.id === currentUser.id) {
      notify('لا يمكنك حذف حسابك الحالي.', 'error');
      setDeleteTarget(null);
      return;
    }
    try {
      await deleteUser(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حذف المستخدم.', 'error');
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            تكويد المستخدمين ومصفوفة الصلاحيات
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            إدارة حسابات المديرين وأمناء الخزينة والمناديب وتحديد صلاحيات التقارير والتصدير لكل مستخدم بدقة
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg min-h-[44px] whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 text-slate-500" />
            <span>إفراغ بيانات الحركات</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>تكويد مستخدم جديد</span>
          </button>
        </div>
      </div>

      {/* Users & Permissions Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Desktop Full Matrix */}
        <div className="hidden xl:block overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-4">المستخدم</th>
                <th className="py-3.5 px-4">الدور</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-3 text-center">تقرير مندوب</th>
                <th className="py-3.5 px-3 text-center">تقرير عميل</th>
                <th className="py-3.5 px-3 text-center">تقرير خزينة</th>
                <th className="py-3.5 px-3 text-center">تصدير PDF</th>
                <th className="py-3.5 px-3 text-center">واتساب</th>
                <th className="py-3.5 px-3 text-center">بريد إلكتروني</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {db.users.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{user.fullName}</div>
                    <div className="text-xs text-slate-500 font-mono" dir="ltr">
                      @{user.username}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                    {getRoleLabel(user.role)}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                        user.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {user.status === 'active' ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <UserX className="w-3.5 h-3.5" />
                      )}
                      <span>{getUserStatusLabel(user.status)}</span>
                    </span>
                  </td>
                  {PERMISSION_LABELS.map((perm) => {
                    const allowed = user.permissions[perm.key];
                    return (
                      <td key={perm.key} className="py-3.5 px-3 text-center">
                        {allowed ? (
                          <Check className="w-4 h-4 text-emerald-600 mx-auto" aria-label="مسموح" />
                        ) : (
                          <Minus className="w-4 h-4 text-slate-300 mx-auto" aria-label="غير مسموح" />
                        )}
                      </td>
                    );
                  })}
                  <td className="py-3.5 px-4 whitespace-nowrap text-left">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(user)}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                      >
                        تعديل والصلاحيات
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(user)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        {user.status === 'active' ? 'إيقاف' : 'تفعيل'}
                      </button>
                      {user.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(user)}
                          aria-label="حذف المستخدم"
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Tablet & Mobile Responsive List */}
        <div className="xl:hidden divide-y divide-slate-200">
          {db.users.map((user) => {
            const enabledLabels = PERMISSION_LABELS.filter((p) => user.permissions[p.key]).map(
              (p) => p.label
            );
            return (
              <div key={user.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{user.fullName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {getRoleLabel(user.role)} ·{' '}
                      <span className="font-mono" dir="ltr">
                        @{user.username}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                      user.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {user.status === 'active' ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <UserX className="w-3.5 h-3.5" />
                    )}
                    <span>{getUserStatusLabel(user.status)}</span>
                  </span>
                </div>

                <div className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-slate-700">الصلاحيات المفعّلة: </span>
                  {enabledLabels.length > 0 ? enabledLabels.join(' · ') : 'لا توجد صلاحيات تقارير مفعّلة'}
                </div>

                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(user)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg min-h-[40px]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل والصلاحيات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(user)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg min-h-[40px]"
                  >
                    {user.status === 'active' ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                  </button>
                  {user.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(user)}
                      className="px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-lg min-h-[40px]"
                    >
                      حذف
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create / Edit User & Permissions Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `تعديل المستخدم: ${editingUser.fullName}` : 'تكويد مستخدم جديد'}
        subtitle="تُطبّق تعديلات الصلاحيات أو إيقاف الحساب فورياً على جلسة المستخدم المفتوحة"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                الاسم الكامل
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: طارق محمود"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                اسم الدخول (Username)
              </label>
              <input
                type="text"
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="tarek_rep"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 text-left min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                {editingUser ? 'كلمة المرور الجديدة (اتركها فارغة للإبقاء على الحالية)' : 'كلمة المرور'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingUser ? '••••••••' : 'أدخل كلمة المرور'}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                الدور الوظيفي
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 min-h-[44px]"
              >
                <option value="rep">مندوب تحصيلات</option>
                <option value="treasurer">أمين الخزينة</option>
                <option value="admin">مدير النظام</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold text-slate-800 mb-1.5">حالة الحساب</span>
            <div className="grid grid-cols-2 gap-2.5 max-w-xs">
              {(['active', 'suspended'] as UserStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`py-2 px-4 text-sm font-semibold rounded-lg border min-h-[42px] ${
                    status === st
                      ? st === 'active'
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-red-700 border-red-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {getUserStatusLabel(st)}
                </button>
              ))}
            </div>
          </div>

          {/* Granular Permissions Matrix */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <h3 className="text-sm font-bold text-slate-900">
                مصفوفة صلاحيات التقارير والتصدير والمشاركة
              </h3>
            </div>
            {role === 'rep' && (
              <p className="text-xs text-slate-500">
                ملاحظة: يظل مندوب التحصيلات معزولاً تماماً عن رصيد الخزينة وحركات الصرف وتحصيلات المناديب الآخرين.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PERMISSION_LABELS.map((perm) => {
                const disabled = role === 'rep' && perm.key === 'viewTreasuryReport';
                const checked = disabled ? false : permissions[perm.key];
                return (
                  <label
                    key={perm.key}
                    className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg border transition-colors min-h-[48px] ${
                      disabled
                        ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed'
                        : checked
                        ? 'bg-blue-50/70 border-blue-300 cursor-pointer'
                        : 'bg-white border-slate-200 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <span className="text-sm font-semibold text-slate-800">{perm.label}</span>
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => togglePermission(perm.key)}
                      className="w-4 h-4 accent-blue-700 rounded cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg min-h-[44px]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg min-h-[44px]"
            >
              {saving ? 'جاري الحفظ...' : editingUser ? 'حفظ التعديلات' : 'إنشاء المستخدم'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="تأكيد حذف المستخدم"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف حساب "${deleteTarget.fullName}" (@${deleteTarget.username})؟ ستظل العمليات المالية السابقة مسجلة في الأرشيف.`
            : ''
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="إفراغ جميع بيانات الحركات"
        message="سيتم حذف جميع التحصيلات والمصروفات وتصفير الرصيد الافتتاحي مع الإبقاء على حسابات النظام الأساسية، وسيُحدَّث ذلك فورياً في جميع النوافذ المفتوحة."
        confirmLabel="نعم، إفراغ البيانات"
        danger={true}
        onConfirm={() => {
          resetDemoData();
          setResetConfirmOpen(false);
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
