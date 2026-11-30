import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { extractUniqueCustomers } from '../services/treasuryCalculations';
import { CollectionRecord, CollectionStatus, PaymentMethod } from '../types/models';
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from '../utils/formatters';
import { Modal } from './Modal';

interface NewCollectionModalProps {
  open: boolean;
  onClose: () => void;
  allowSelectRep?: boolean;
}

export function NewCollectionModal({
  open,
  onClose,
  allowSelectRep = false,
}: NewCollectionModalProps) {
  const { db, currentUser, createCollection } = useAppData();
  const knownCustomers = useMemo(
    () => extractUniqueCustomers(db.collections),
    [db.collections]
  );
  const activeReps = useMemo(
    () => db.users.filter((u) => u.role === 'rep' && u.status === 'active'),
    [db.users]
  );

  const [customerName, setCustomerName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [selectedRepId, setSelectedRepId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCustomerName('');
      setAmountStr('');
      setPaymentMethod('cash');
      setNotes('');
      setError(null);
      setSaving(false);
      if (allowSelectRep && activeReps.length > 0) {
        setSelectedRepId(activeReps[0].id);
      } else {
        setSelectedRepId(currentUser?.id || '');
      }
    }
  }, [open, allowSelectRep, activeReps, currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amountStr);
    if (!customerName.trim()) {
      setError('يرجى إدخال أو اختيار اسم العميل.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }

    setSaving(true);
    try {
      if (allowSelectRep) {
        const rep = activeReps.find((r) => r.id === selectedRepId);
        if (!rep) {
          setError('يرجى اختيار المندوب.');
          return;
        }
        await createCollection(
          {
            customerName,
            reportedAmount: parsedAmount,
            paymentMethod,
            notes,
          },
          { id: rep.id, name: rep.fullName }
        );
      } else {
        await createCollection({
          customerName,
          reportedAmount: parsedAmount,
          paymentMethod,
          notes,
        });
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التحصيل.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تسجيل تحصيل جديد"
      subtitle="يُحفظ التحصيل بحالة قيد الانتظار حتى يراجعه أمين الخزينة ويؤكد المبلغ الفعلي المستلم"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
            {error}
          </div>
        )}

        {allowSelectRep && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              المندوب الميداني
            </label>
            <select
              value={selectedRepId}
              onChange={(e) => setSelectedRepId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[46px]"
            >
              {activeReps.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.fullName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="new-col-customer"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            اسم العميل
          </label>
          <input
            id="new-col-customer"
            type="text"
            list="known-customers-list"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="اختر عميلاً سابقاً أو اكتب اسم عميل جديد"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[46px]"
          />
          <datalist id="known-customers-list">
            {knownCustomers.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor="new-col-amount"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            المبلغ المُحصّل ({db.currency})
          </label>
          <input
            id="new-col-amount"
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="0.00"
            dir="ltr"
            className="w-full px-3.5 py-2.5 text-base font-mono num-tabular font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 text-left placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[46px]"
          />
        </div>

        <div>
          <span className="block text-sm font-semibold text-slate-800 mb-1.5">طريقة الدفع</span>
          <div className="grid grid-cols-2 gap-2.5">
            {(['cash', 'transfer'] as PaymentMethod[]).map((method) => {
              const selected = paymentMethod === method;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`py-2.5 px-4 text-sm font-semibold rounded-lg border transition-colors min-h-[46px] ${
                    selected
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {getPaymentMethodLabel(method)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="new-col-notes"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            ملاحظات (اختياري)
          </label>
          <textarea
            id="new-col-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="رقم الفاتورة أو مرجع التحويل أو أي تفاصيل إضافية..."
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
            {saving ? 'جاري الحفظ...' : 'حفظ التحصيل'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface ConfirmCollectionModalProps {
  collection: CollectionRecord | null;
  onClose: () => void;
}

export function ConfirmCollectionModal({ collection, onClose }: ConfirmCollectionModalProps) {
  const { db, confirmCollection } = useAppData();
  const [actualAmountStr, setActualAmountStr] = useState('');
  const [confirmationNotes, setConfirmationNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (collection) {
      setActualAmountStr(String(collection.reportedAmount));
      setConfirmationNotes('');
      setError(null);
      setSaving(false);
    }
  }, [collection]);

  if (!collection) return null;

  const parsedActual = Number(actualAmountStr);
  const validNumber = actualAmountStr.trim() !== '' && Number.isFinite(parsedActual) && parsedActual >= 0;
  const diff = validNumber
    ? Math.round((parsedActual - collection.reportedAmount) * 100) / 100
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validNumber || parsedActual <= 0) {
      setError('يرجى إدخال المبلغ الفعلي المستلم بشكل صحيح (أكبر من صفر).');
      return;
    }

    setSaving(true);
    try {
      await confirmCollection(collection.id, parsedActual, confirmationNotes);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تأكيد الاستلام.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(collection)}
      onClose={onClose}
      title="تأكيد استلام تحصيل وترحيله للخزينة"
      subtitle="أدخل المبلغ الفعلي الذي تم استلامه بعد المراجعة ليُضاف تلقائياً إلى رصيد الخزينة"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
            {error}
          </div>
        )}

        {/* Original Record Summary */}
        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">العميل</span>
            <span className="font-bold text-slate-900">{collection.customerName}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">المندوب</span>
            <span className="font-semibold text-slate-800">{collection.repName}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">طريقة الدفع · التاريخ</span>
            <span className="text-slate-700 text-xs">
              {getPaymentMethodLabel(collection.paymentMethod)} · {formatDateTime(collection.createdAt)}
            </span>
          </div>
          <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">المبلغ المسجل من المندوب</span>
            <span className="font-mono num-tabular font-bold text-base text-slate-900">
              {formatCurrency(collection.reportedAmount, db.currency)}
            </span>
          </div>
          {collection.notes && (
            <div className="pt-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-700">ملاحظة المندوب: </span>
              {collection.notes}
            </div>
          )}
        </div>

        {/* Actual Amount Input */}
        <div>
          <label
            htmlFor="confirm-actual-amount"
            className="block text-sm font-bold text-slate-900 mb-1.5"
          >
            المبلغ الفعلي المستلم ({db.currency})
          </label>
          <input
            id="confirm-actual-amount"
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            value={actualAmountStr}
            onChange={(e) => setActualAmountStr(e.target.value)}
            dir="ltr"
            className="w-full px-4 py-3 text-lg font-mono num-tabular font-bold bg-white border-2 border-blue-700 rounded-lg text-slate-900 text-left focus:outline-none focus:ring-2 focus:ring-blue-700/20 min-h-[50px]"
          />
        </div>

        {/* Live Difference Indicator */}
        {validNumber && (
          <div
            className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 text-sm ${
              diff === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : diff < 0
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {diff === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : diff < 0 ? (
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-amber-700 shrink-0" />
              )}
              <span>
                {diff === 0
                  ? 'المبلغ مطابق تماماً لمسجل المندوب'
                  : diff < 0
                  ? 'يوجد عجز عن المبلغ المسجل'
                  : 'توجد زيادة عن المبلغ المسجل'}
              </span>
            </div>
            <span className="font-mono num-tabular font-bold shrink-0">
              {diff > 0 ? `+${formatCurrency(diff, db.currency)}` : formatCurrency(diff, db.currency)}
            </span>
          </div>
        )}

        <div>
          <label
            htmlFor="confirm-notes"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            ملاحظات أمين الخزينة (اختياري)
          </label>
          <textarea
            id="confirm-notes"
            rows={2}
            value={confirmationNotes}
            onChange={(e) => setConfirmationNotes(e.target.value)}
            placeholder="سبب الفارق إن وجد أو رقم إيصال التوريد..."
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
            {saving ? 'جاري التأكيد...' : 'تأكيد الاستلام والترحيل'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface EditCollectionModalProps {
  collection: CollectionRecord | null;
  onClose: () => void;
}

export function EditCollectionModal({ collection, onClose }: EditCollectionModalProps) {
  const { db, updateCollection } = useAppData();
  const [customerName, setCustomerName] = useState('');
  const [reportedAmountStr, setReportedAmountStr] = useState('');
  const [actualAmountStr, setActualAmountStr] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [status, setStatus] = useState<CollectionStatus>('pending');
  const [notes, setNotes] = useState('');
  const [confirmationNotes, setConfirmationNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (collection) {
      setCustomerName(collection.customerName);
      setReportedAmountStr(String(collection.reportedAmount));
      setActualAmountStr(
        collection.actualAmount !== null
          ? String(collection.actualAmount)
          : String(collection.reportedAmount)
      );
      setPaymentMethod(collection.paymentMethod);
      setStatus(collection.status);
      setNotes(collection.notes);
      setConfirmationNotes(collection.confirmationNotes);
      setError(null);
      setSaving(false);
    }
  }, [collection]);

  if (!collection) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const reported = Number(reportedAmountStr);
    const actual = status === 'confirmed' ? Number(actualAmountStr) : null;

    if (!customerName.trim()) {
      setError('يرجى إدخال اسم العميل.');
      return;
    }
    if (!Number.isFinite(reported) || reported <= 0) {
      setError('يرجى إدخال مبلغ مسجل صحيح.');
      return;
    }
    if (status === 'confirmed' && (!Number.isFinite(actual) || (actual ?? 0) <= 0)) {
      setError('يرجى إدخال مبلغ فعلي مستلم صحيح.');
      return;
    }

    setSaving(true);
    try {
      await updateCollection({
        collectionId: collection.id,
        customerName,
        reportedAmount: reported,
        actualAmount: actual,
        paymentMethod,
        status,
        notes,
        confirmationNotes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(collection)}
      onClose={onClose}
      title="تعديل عملية تحصيل"
      subtitle={`المندوب: ${collection.repName}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">اسم العميل</label>
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[44px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              المبلغ المسجل ({db.currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              dir="ltr"
              value={reportedAmountStr}
              onChange={(e) => setReportedAmountStr(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono num-tabular bg-white border border-slate-300 rounded-lg text-slate-900 text-left min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">الحالة</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CollectionStatus)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 min-h-[44px]"
            >
              <option value="pending">قيد الانتظار</option>
              <option value="confirmed">مؤكد بالخزينة</option>
            </select>
          </div>
        </div>

        {status === 'confirmed' && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              المبلغ الفعلي المستلم ({db.currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              dir="ltr"
              value={actualAmountStr}
              onChange={(e) => setActualAmountStr(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono num-tabular bg-white border border-slate-300 rounded-lg text-slate-900 text-left min-h-[44px]"
            />
          </div>
        )}

        <div>
          <span className="block text-sm font-semibold text-slate-800 mb-1.5">طريقة الدفع</span>
          <div className="grid grid-cols-2 gap-2.5">
            {(['cash', 'transfer'] as PaymentMethod[]).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`py-2.5 px-3 text-sm font-semibold rounded-lg border min-h-[44px] ${
                  paymentMethod === method
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {getPaymentMethodLabel(method)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">ملاحظات المندوب</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 min-h-[44px]"
          />
        </div>

        {status === 'confirmed' && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              ملاحظات التأكيد
            </label>
            <input
              type="text"
              value={confirmationNotes}
              onChange={(e) => setConfirmationNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 min-h-[44px]"
            />
          </div>
        )}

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
            className="px-6 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg min-h-[44px]"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
