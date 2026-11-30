import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { buildTreasuryReport } from '../services/treasuryCalculations';
import {
  DISBURSEMENT_CATEGORIES,
  DisbursementCategory,
  DisbursementRecord,
} from '../types/models';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { ConfirmDialog, Modal } from './Modal';

interface DisbursementModalProps {
  open: boolean;
  editing?: DisbursementRecord | null;
  onClose: () => void;
}

export function DisbursementModal({ open, editing = null, onClose }: DisbursementModalProps) {
  const { db, stats, createDisbursement, updateDisbursement } = useAppData();
  const [beneficiary, setBeneficiary] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<DisbursementCategory>('مصروفات تشغيلية');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      if (editing) {
        setBeneficiary(editing.beneficiary);
        setAmountStr(String(editing.amount));
        setCategory(editing.category);
        setNotes(editing.notes);
      } else {
        setBeneficiary('');
        setAmountStr('');
        setCategory('مصروفات تشغيلية');
        setNotes('');
      }
      setError(null);
      setSaving(false);
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = Number(amountStr);
    if (!beneficiary.trim()) {
      setError('يرجى إدخال البيان أو الجهة المستفيدة.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateDisbursement({
          id: editing.id,
          beneficiary,
          amount: parsed,
          category,
          notes,
        });
      } else {
        await createDisbursement({
          beneficiary,
          amount: parsed,
          category,
          notes,
        });
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ حركة الصرف.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل حركة صرف' : 'تسجيل صرف / دفعة خارجة من الخزينة'}
      subtitle={`الرصيد المتاح حالياً بالخزينة: ${formatCurrency(stats.currentBalance, db.currency)}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="dis-beneficiary"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            البيان / الجهة المستفيدة
          </label>
          <input
            id="dis-beneficiary"
            type="text"
            value={beneficiary}
            onChange={(e) => setBeneficiary(e.target.value)}
            placeholder="مثال: سداد دفعة مورد، إيجار مخزن، مصروفات نقل..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[46px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="dis-amount"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              المبلغ المنصرف ({db.currency})
            </label>
            <input
              id="dis-amount"
              type="number"
              step="0.01"
              min="0.01"
              inputMode="decimal"
              dir="ltr"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0.00"
              className="w-full px-3.5 py-2.5 text-base font-mono num-tabular font-bold bg-white border border-slate-300 rounded-lg text-slate-900 text-left focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[46px]"
            />
          </div>

          <div>
            <label
              htmlFor="dis-category"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              التصنيف
            </label>
            <select
              id="dis-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as DisbursementCategory)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[46px]"
            >
              {DISBURSEMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="dis-notes"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            ملاحظات (اختياري)
          </label>
          <textarea
            id="dis-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="رقم الإيصال أو تفاصيل الصرف..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors min-h-[44px]"
          >
            {saving ? 'جاري الحفظ...' : editing ? 'حفظ التعديل' : 'اعتماد الصرف والخصم الفوري'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface DisbursementsViewProps {
  onOpenNewDisbursement: () => void;
}

export function DisbursementsView({ onOpenNewDisbursement }: DisbursementsViewProps) {
  const { db, stats, currentUser, deleteDisbursement, updateOpeningBalance } = useAppData();
  const isAdmin = currentUser?.role === 'admin';

  const [viewMode, setViewMode] = useState<'disbursements' | 'ledger'>('disbursements');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editTarget, setEditTarget] = useState<DisbursementRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DisbursementRecord | null>(null);

  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [openingInput, setOpeningInput] = useState('');

  const filteredDisbursements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.disbursements.filter((d) => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (
        q &&
        !d.beneficiary.toLowerCase().includes(q) &&
        !d.category.toLowerCase().includes(q) &&
        !d.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [db.disbursements, categoryFilter, searchQuery]);

  const fullLedger = useMemo(() => buildTreasuryReport(db, '', '', 'all'), [db]);

  const handleSaveOpening = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(openingInput);
    if (!Number.isFinite(val) || val < 0) return;
    await updateOpeningBalance(val);
    setOpeningModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            حركة الصرف والخزينة
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            تسجيل الدفعات والمصروفات الفورية ومتابعة دفتر حركة الخزينة بالرصيد التراكمي
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setOpeningInput(String(db.openingBalance));
                setOpeningModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg min-h-[44px] whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-500" />
              <span>تعديل الرصيد الافتتاحي</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewDisbursement}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل صرف / دفعة</span>
          </button>
        </div>
      </div>

      {/* Live Treasury Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-blue-900 text-white rounded-xl p-4 border border-blue-800">
          <span className="text-xs text-blue-200 font-medium">صافي رصيد الخزينة الحالي</span>
          <div className="mt-1.5 text-2xl font-bold font-mono num-tabular">
            {formatCurrency(stats.currentBalance, db.currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-semibold text-slate-500">الرصيد الافتتاحي</span>
          <div className="mt-1.5 text-xl font-bold font-mono num-tabular text-slate-900">
            {formatCurrency(stats.openingBalance, db.currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-semibold text-slate-500">إجمالي الوارد المؤكد</span>
          <div className="mt-1.5 text-xl font-bold font-mono num-tabular text-emerald-700">
            {formatCurrency(stats.totalConfirmedInflow, db.currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-semibold text-slate-500">إجمالي المنصرف</span>
          <div className="mt-1.5 text-xl font-bold font-mono num-tabular text-red-700">
            {formatCurrency(stats.totalOutflow, db.currency)}
          </div>
        </div>
      </div>

      {/* View Switcher & Data Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('disbursements')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap min-h-[36px] ${
                  viewMode === 'disbursements'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                سجل الصرف والدفعات ({db.disbursements.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ledger')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap min-h-[36px] ${
                  viewMode === 'ledger'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                دفتر الخزينة الكامل ({fullLedger.entries.length})
              </button>
            </div>

            {viewMode === 'disbursements' && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="تصفية حسب التصنيف"
                className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 min-h-[42px]"
              >
                <option value="all">جميع التصنيفات</option>
                {DISBURSEMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          {viewMode === 'disbursements' && (
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالجهة المستفيدة أو الملاحظات..."
                className="w-full pr-9 pl-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[42px]"
              />
            </div>
          )}
        </div>

        {viewMode === 'disbursements' ? (
          filteredDisbursements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              لا توجد حركات صرف مسجلة مطابقة للبحث.
            </div>
          ) : (
            <>
              {/* Desktop Disbursements Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">البيان / الجهة المستفيدة</th>
                      <th className="py-3 px-4">التصنيف</th>
                      <th className="py-3 px-4">التاريخ</th>
                      <th className="py-3 px-4">المسؤول</th>
                      <th className="py-3 px-4">المبلغ</th>
                      <th className="py-3 px-4">ملاحظات</th>
                      {isAdmin && <th className="py-3 px-4 text-left">إجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredDisbursements.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {item.beneficiary}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                          {item.createdByName}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-bold text-red-700 whitespace-nowrap">
                          -{formatCurrency(item.amount, db.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                          {item.notes || '—'}
                        </td>
                        {isAdmin && (
                          <td className="py-3.5 px-4 whitespace-nowrap text-left">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditTarget(item)}
                                aria-label="تعديل"
                                className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                aria-label="حذف"
                                className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Disbursements List */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredDisbursements.map((item) => (
                  <div key={item.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900">{item.beneficiary}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.category} · {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      <span className="font-mono num-tabular text-sm font-bold text-red-700 shrink-0">
                        -{formatCurrency(item.amount, db.currency)}
                      </span>
                    </div>
                    {item.notes && <p className="text-xs text-slate-600">{item.notes}</p>}
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                      <span>بواسطة: {item.createdByName}</span>
                      {isAdmin && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditTarget(item)}
                            className="px-2.5 py-1.5 text-slate-700 border border-slate-300 rounded-md font-semibold"
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="px-2.5 py-1.5 text-red-700 border border-red-200 rounded-md font-semibold"
                          >
                            حذف
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )
        ) : fullLedger.entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            لا توجد حركات مسجلة في دفتر الخزينة حتى الآن.
          </div>
        ) : (
          /* Full Chronological Treasury Ledger */
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">البيان</th>
                  <th className="py-3 px-4">المسؤول</th>
                  <th className="py-3 px-4">مدين (وارد)</th>
                  <th className="py-3 px-4">دائن (منصرف)</th>
                  <th className="py-3 px-4">الرصيد التراكمي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {fullLedger.entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(entry.date)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{entry.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{entry.subtitle}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                      {entry.actorName}
                    </td>
                    <td className="py-3.5 px-4 font-mono num-tabular font-bold text-emerald-700 whitespace-nowrap">
                      {entry.type === 'inflow' ? (
                        <span className="inline-flex items-center gap-1">
                          <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatCurrency(entry.amount, db.currency)}</span>
                        </span>
                      ) : (
                        <span className="text-slate-300 font-normal">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono num-tabular font-bold text-red-700 whitespace-nowrap">
                      {entry.type === 'outflow' ? (
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatCurrency(entry.amount, db.currency)}</span>
                        </span>
                      ) : (
                        <span className="text-slate-300 font-normal">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono num-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(entry.runningBalance, db.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Disbursement Modal */}
      <DisbursementModal
        open={Boolean(editTarget)}
        editing={editTarget}
        onClose={() => setEditTarget(null)}
      />

      {/* Delete Disbursement Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="تأكيد حذف حركة الصرف"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف حركة الصرف "${deleteTarget.beneficiary}" بمبلغ ${formatCurrency(
                deleteTarget.amount,
                db.currency
              )}؟ سيتم رد المبلغ تلقائياً إلى رصيد الخزينة.`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) {
            deleteDisbursement(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Opening Balance Modal (Admin Only) */}
      <Modal
        open={openingModalOpen}
        onClose={() => setOpeningModalOpen(false)}
        title="تعديل الرصيد الافتتاحي للخزينة"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveOpening} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              الرصيد الافتتاحي ({db.currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              dir="ltr"
              value={openingInput}
              onChange={(e) => setOpeningInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-base font-mono num-tabular font-bold bg-white border border-slate-300 rounded-lg text-slate-900 text-left min-h-[46px]"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setOpeningModalOpen(false)}
              className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg min-h-[44px]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg min-h-[44px]"
            >
              حفظ الرصيد
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
