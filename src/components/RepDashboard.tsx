import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Plus, Search } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { CollectionStatus } from '../types/models';
import {
  formatCurrency,
  formatDateTime,
  getPaymentMethodLabel,
  getStatusLabel,
} from '../utils/formatters';
import { NewCollectionModal } from './CollectionModals';

export function RepDashboard() {
  const { db, currentUser } = useAppData();
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | CollectionStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Strict data isolation: ONLY collections belonging to the logged-in rep
  const myCollections = useMemo(() => {
    if (!currentUser) return [];
    return db.collections.filter((c) => c.repId === currentUser.id);
  }, [db.collections, currentUser]);

  const metrics = useMemo(() => {
    let pendingTotal = 0;
    let pendingCount = 0;
    let confirmedTotal = 0;
    let confirmedCount = 0;
    let totalShortage = 0;
    let shortageCount = 0;

    for (const c of myCollections) {
      if (c.status === 'confirmed') {
        confirmedTotal += c.actualAmount ?? c.reportedAmount;
        confirmedCount += 1;
        if (c.difference !== null && c.difference < 0) {
          totalShortage += Math.abs(c.difference);
          shortageCount += 1;
        }
      } else {
        pendingTotal += c.reportedAmount;
        pendingCount += 1;
      }
    }

    return {
      pendingTotal,
      pendingCount,
      confirmedTotal,
      confirmedCount,
      totalShortage: Math.round(totalShortage * 100) / 100,
      shortageCount,
    };
  }, [myCollections]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myCollections.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q && !c.customerName.toLowerCase().includes(q) && !c.notes.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [myCollections, statusFilter, searchQuery]);

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      {/* Header & Dominant Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            تحصيلاتي الميدانية
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            سجّل تحصيلات العملاء وتابع حالة تأكيدها من أمين الخزينة لحظياً
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-bold text-sm rounded-lg transition-colors min-h-[48px] shadow-xs whitespace-nowrap shrink-0"
        >
          <Plus className="w-5 h-5" />
          <span>تسجيل تحصيل جديد</span>
        </button>
      </div>

      {/* KPI Strip (Strictly Isolated to Rep's Own Totals) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm text-slate-500 font-medium">
            <span>تحصيلاتي المعلقة (بانتظار التأكيد)</span>
            <span className="font-mono num-tabular text-xs text-amber-700 font-semibold">
              {metrics.pendingCount} عملية
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold font-mono num-tabular text-amber-700">
            {formatCurrency(metrics.pendingTotal, db.currency)}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            مبالغ تم تسجيلها ولم يؤكد أمين الخزينة استلامها بعد
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm text-slate-500 font-medium">
            <span>تحصيلاتي المؤكدة بالخزينة</span>
            <span className="font-mono num-tabular text-xs text-emerald-700 font-semibold">
              {metrics.confirmedCount} عملية
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold font-mono num-tabular text-emerald-700">
            {formatCurrency(metrics.confirmedTotal, db.currency)}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            إجمالي المبالغ الفعلية المستلمة والمؤكدة من الخزينة
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm text-slate-500 font-medium">
            <span>إجمالي العجز</span>
            <span
              className={`font-mono num-tabular text-xs font-semibold ${
                metrics.shortageCount > 0 ? 'text-red-700' : 'text-slate-500'
              }`}
            >
              {metrics.shortageCount} عملية
            </span>
          </div>
          <div
            className={`mt-3 text-2xl sm:text-3xl font-bold font-mono num-tabular ${
              metrics.totalShortage > 0 ? 'text-red-700' : 'text-slate-800'
            }`}
          >
            {formatCurrency(metrics.totalShortage, db.currency)}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            مجموع فروقات العجز المسجلة عند مراجعة أمين الخزينة
          </p>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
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

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم العميل أو الملاحظات..."
              className="w-full pr-9 pl-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 min-h-[42px]"
            />
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              لا توجد تحصيلات مسجلة تطابق معايير البحث الحالية.
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              يمكنك تسجيل تحصيل جديد للعملاء ليظهر فوراً لدى أمين الخزينة.
            </p>
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل أول تحصيل</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">العميل</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">طريقة الدفع</th>
                    <th className="py-3 px-4">المبلغ المسجل</th>
                    <th className="py-3 px-4">المستلم الفعلي</th>
                    <th className="py-3 px-4">مبلغ العجز / الفارق</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((item) => {
                    const diff = item.difference;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {item.customerName}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                          {getPaymentMethodLabel(item.paymentMethod)}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-semibold text-slate-900 whitespace-nowrap">
                          {formatCurrency(item.reportedAmount, db.currency)}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-semibold whitespace-nowrap">
                          {item.actualAmount !== null ? (
                            <span className="text-emerald-700">
                              {formatCurrency(item.actualAmount, db.currency)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono num-tabular font-bold whitespace-nowrap">
                          {diff === null ? (
                            <span className="text-slate-400 font-normal">—</span>
                          ) : diff < 0 ? (
                            <span className="text-red-700">
                              عجز {formatCurrency(Math.abs(diff), db.currency)}
                            </span>
                          ) : diff > 0 ? (
                            <span className="text-blue-700">
                              زيادة +{formatCurrency(diff, db.currency)}
                            </span>
                          ) : (
                            <span className="text-slate-500 font-normal">مطابق (0.00)</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                              item.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'confirmed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            <span>{getStatusLabel(item.status)}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                          {item.confirmationNotes || item.notes || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Responsive List */}
            <div className="md:hidden divide-y divide-slate-200">
              {filtered.map((item) => {
                const diff = item.difference;
                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {item.customerName}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {getPaymentMethodLabel(item.paymentMethod)} · {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                          item.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {item.status === 'confirmed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{getStatusLabel(item.status)}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                      <div>
                        <span className="text-slate-500 block">المسجل</span>
                        <span className="font-mono num-tabular font-bold text-slate-900">
                          {formatCurrency(item.reportedAmount, db.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">الفعلي</span>
                        <span className="font-mono num-tabular font-bold text-emerald-700">
                          {item.actualAmount !== null
                            ? formatCurrency(item.actualAmount, db.currency)
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">العجز / الفارق</span>
                        <span
                          className={`font-mono num-tabular font-bold ${
                            diff === null
                              ? 'text-slate-400 font-normal'
                              : diff < 0
                              ? 'text-red-700'
                              : diff > 0
                              ? 'text-blue-700'
                              : 'text-slate-600 font-normal'
                          }`}
                        >
                          {diff === null
                            ? '—'
                            : diff < 0
                            ? `عجز ${formatCurrency(Math.abs(diff), db.currency)}`
                            : diff > 0
                            ? `+${formatCurrency(diff, db.currency)}`
                            : 'مطابق'}
                        </span>
                      </div>
                    </div>

                    {(item.notes || item.confirmationNotes) && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.confirmationNotes ? `تأكيد الخزينة: ${item.confirmationNotes}` : item.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <NewCollectionModal open={newModalOpen} onClose={() => setNewModalOpen(false)} />
    </div>
  );
}
