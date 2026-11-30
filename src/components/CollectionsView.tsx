import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { CollectionRecord, CollectionStatus } from '../types/models';
import {
  formatCurrency,
  formatDateTime,
  getPaymentMethodLabel,
  getStatusLabel,
} from '../utils/formatters';
import {
  ConfirmCollectionModal,
  EditCollectionModal,
  NewCollectionModal,
} from './CollectionModals';
import { ConfirmDialog } from './Modal';

export function CollectionsView() {
  const { db, currentUser, deleteCollection } = useAppData();
  const isAdmin = currentUser?.role === 'admin';

  const [statusFilter, setStatusFilter] = useState<'all' | CollectionStatus>('all');
  const [repFilter, setRepFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<CollectionRecord | null>(null);
  const [editTarget, setEditTarget] = useState<CollectionRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CollectionRecord | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);

  const repOptions = useMemo(() => {
    const map = new Map<string, string>();
    db.users
      .filter((u) => u.role === 'rep')
      .forEach((u) => map.set(u.id, u.fullName));
    db.collections.forEach((c) => {
      if (!map.has(c.repId)) map.set(c.repId, c.repName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [db.users, db.collections]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.collections.filter((col) => {
      if (statusFilter !== 'all' && col.status !== statusFilter) return false;
      if (repFilter !== 'all' && col.repId !== repFilter) return false;
      if (
        q &&
        !col.customerName.toLowerCase().includes(q) &&
        !col.repName.toLowerCase().includes(q) &&
        !col.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [db.collections, statusFilter, repFilter, searchQuery]);

  const summary = useMemo(() => {
    let reported = 0;
    let actual = 0;
    let variance = 0;
    for (const c of filtered) {
      reported += c.reportedAmount;
      if (c.status === 'confirmed') {
        actual += c.actualAmount ?? c.reportedAmount;
        variance += c.difference ?? 0;
      }
    }
    return { reported, actual, variance };
  }, [filtered]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            التحصيلات الواردة من المناديب
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            مراجعة وتأكيد الاستلامات الفعلية ومتابعة الفروقات بشكل لحظي
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setNewModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-lg transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة تحصيل</span>
          </button>
        )}
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-semibold text-slate-500">إجمالي المسجل (ضمن الفلتر)</span>
          <div className="mt-1.5 text-xl font-bold font-mono num-tabular text-slate-900">
            {formatCurrency(summary.reported, db.currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-semibold text-slate-500">إجمالي المستلم الفعلي المؤكد</span>
          <div className="mt-1.5 text-xl font-bold font-mono num-tabular text-emerald-700">
            {formatCurrency(summary.actual, db.currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-semibold text-slate-500">صافي الفروقات المؤكدة</span>
          <div
            className={`mt-1.5 text-xl font-bold font-mono num-tabular ${
              summary.variance < 0
                ? 'text-red-700'
                : summary.variance > 0
                ? 'text-blue-700'
                : 'text-slate-800'
            }`}
          >
            {summary.variance > 0
              ? `+${formatCurrency(summary.variance, db.currency)}`
              : formatCurrency(summary.variance, db.currency)}
          </div>
        </div>
      </div>

      {/* Filter Bar + Table/Cards Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'pending', label: 'قيد الانتظار' },
                  { id: 'confirmed', label: 'مؤكد' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap min-h-[36px] ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={repFilter}
              onChange={(e) => setRepFilter(e.target.value)}
              aria-label="تصفية حسب المندوب"
              className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[42px]"
            >
              <option value="all">جميع المناديب</option>
              {repOptions.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعميل أو المندوب أو الملاحظات..."
              className="w-full pr-9 pl-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[42px]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            لا توجد تحصيلات مطابقة لمعايير التصفية الحالية.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">العميل / التاريخ</th>
                    <th className="py-3 px-4">المندوب</th>
                    <th className="py-3 px-4">طريقة الدفع</th>
                    <th className="py-3 px-4">المسجل</th>
                    <th className="py-3 px-4">المستلم الفعلي</th>
                    <th className="py-3 px-4">الفارق</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4 text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((col) => {
                    const diff = col.difference;
                    return (
                      <tr key={col.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{col.customerName}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {formatDateTime(col.createdAt)}
                          </div>
                          {col.notes && (
                            <div className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                              {col.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                          {col.repName}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                          {getPaymentMethodLabel(col.paymentMethod)}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-semibold text-slate-900 whitespace-nowrap">
                          {formatCurrency(col.reportedAmount, db.currency)}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-bold whitespace-nowrap">
                          {col.actualAmount !== null ? (
                            <span className="text-emerald-700">
                              {formatCurrency(col.actualAmount, db.currency)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-semibold whitespace-nowrap">
                          {diff === null ? (
                            <span className="text-slate-400">—</span>
                          ) : diff === 0 ? (
                            <span className="text-slate-500">مطابق</span>
                          ) : (
                            <span className={diff < 0 ? 'text-red-700' : 'text-blue-700'}>
                              {diff > 0
                                ? `+${formatCurrency(diff, db.currency)}`
                                : formatCurrency(diff, db.currency)}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                              col.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {col.status === 'confirmed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            <span>{getStatusLabel(col.status)}</span>
                          </span>
                          {col.confirmedByName && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              بواسطة: {col.confirmedByName}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-left">
                          <div className="inline-flex items-center justify-end gap-2">
                            {col.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => setConfirmTarget(col)}
                                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg transition-colors min-h-[36px]"
                              >
                                تأكيد الاستلام
                              </button>
                            )}
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditTarget(col)}
                                  aria-label="تعديل"
                                  className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(col)}
                                  aria-label="حذف"
                                  className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Responsive Cards */}
            <div className="lg:hidden divide-y divide-slate-200">
              {filtered.map((col) => (
                <div key={col.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">{col.customerName}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {col.repName} · {getPaymentMethodLabel(col.paymentMethod)} ·{' '}
                        {formatDateTime(col.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                        col.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {col.status === 'confirmed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{getStatusLabel(col.status)}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div>
                      <span className="text-slate-500 block">المسجل</span>
                      <span className="font-mono num-tabular font-bold text-slate-900">
                        {formatCurrency(col.reportedAmount, db.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">الفعلي</span>
                      <span className="font-mono num-tabular font-bold text-emerald-700">
                        {col.actualAmount !== null
                          ? formatCurrency(col.actualAmount, db.currency)
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">الفارق</span>
                      <span
                        className={`font-mono num-tabular font-bold ${
                          col.difference === null
                            ? 'text-slate-400'
                            : col.difference < 0
                            ? 'text-red-700'
                            : col.difference > 0
                            ? 'text-blue-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {col.difference === null
                          ? '—'
                          : col.difference === 0
                          ? 'مطابق'
                          : formatCurrency(col.difference, db.currency)}
                      </span>
                    </div>
                  </div>

                  {(col.notes || col.confirmationNotes) && (
                    <p className="text-xs text-slate-600">
                      {col.confirmationNotes ? `ملاحظة التأكيد: ${col.confirmationNotes}` : col.notes}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {col.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(col)}
                        className="flex-1 sm:flex-none px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg min-h-[42px]"
                      >
                        تأكيد الاستلام
                      </button>
                    )}
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditTarget(col)}
                          className="px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg min-h-[42px]"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(col)}
                          className="px-3 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-lg min-h-[42px]"
                        >
                          حذف
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <NewCollectionModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        allowSelectRep
      />

      <ConfirmCollectionModal
        collection={confirmTarget}
        onClose={() => setConfirmTarget(null)}
      />

      <EditCollectionModal
        collection={editTarget}
        onClose={() => setEditTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="تأكيد حذف عملية التحصيل"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف تحصيل العميل "${deleteTarget.customerName}" بمبلغ ${formatCurrency(
                deleteTarget.reportedAmount,
                db.currency
              )}؟ سيتم تحديث رصيد الخزينة تلقائياً إذا كانت العملية مؤكدة.`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) {
            deleteCollection(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
