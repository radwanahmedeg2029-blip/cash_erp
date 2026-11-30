import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Wallet,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { buildTreasuryReport } from '../services/treasuryCalculations';
import { CollectionRecord } from '../types/models';
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from '../utils/formatters';
import { ConfirmCollectionModal } from './CollectionModals';
import { NavTabId } from './AppShell';

interface TreasuryOverviewProps {
  onNavigate: (tab: NavTabId) => void;
  onOpenNewDisbursement: () => void;
}

export function TreasuryOverview({
  onNavigate,
  onOpenNewDisbursement,
}: TreasuryOverviewProps) {
  const { db, stats, currentUser } = useAppData();
  const [confirmTarget, setConfirmTarget] = useState<CollectionRecord | null>(null);

  const pendingCollections = useMemo(
    () => db.collections.filter((c) => c.status === 'pending'),
    [db.collections]
  );

  const recentMovements = useMemo(() => {
    const report = buildTreasuryReport(db, '', '', 'all');
    return report.entries.slice(0, 6);
  }, [db]);

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            {currentUser?.role === 'admin' ? 'الملخص المالي وحركة الخزينة' : 'لوحة أمين الخزينة'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            متابعة لحظية لرصيد الخزينة، التحصيلات الواردة من المناديب، وحركات الصرف الفورية
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewDisbursement}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white text-sm font-bold rounded-lg transition-colors min-h-[46px] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>تسجيل صرف / دفعة فورية</span>
        </button>
      </div>

      {/* 4-Column Institutional KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-blue-900 text-white rounded-xl p-5 border border-blue-800">
          <div className="flex items-center justify-between text-xs text-blue-200 font-medium">
            <span>رصيد الخزينة الحالي</span>
            <Wallet className="w-4 h-4 text-blue-200" />
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold font-mono num-tabular tracking-tight">
            {formatCurrency(stats.currentBalance, db.currency)}
          </div>
          <div className="mt-2.5 text-xs text-blue-200/90 font-mono num-tabular">
            رصيد افتتاحي: {formatCurrency(stats.openingBalance, db.currency)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>تحصيلات بانتظار التأكيد</span>
            <span className="font-mono num-tabular text-amber-700 font-bold">
              {stats.pendingCount} عملية
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold font-mono num-tabular text-amber-700">
            {formatCurrency(stats.totalPendingAmount, db.currency)}
          </div>
          <div className="mt-2.5 text-xs text-slate-500">
            لا تُضاف للرصيد إلا بعد تأكيد الاستلام الفعلي
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>إجمالي الوارد المؤكد</span>
            <span className="font-mono num-tabular text-emerald-700 font-bold">
              {stats.confirmedCount} عملية
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold font-mono num-tabular text-emerald-700">
            {formatCurrency(stats.totalConfirmedInflow, db.currency)}
          </div>
          <div className="mt-2.5 text-xs text-slate-500 font-mono num-tabular">
            صافي الفروقات:{' '}
            <span
              className={
                stats.totalVariance < 0
                  ? 'text-red-700 font-bold'
                  : stats.totalVariance > 0
                  ? 'text-blue-700 font-bold'
                  : 'text-slate-700'
              }
            >
              {stats.totalVariance > 0
                ? `+${formatCurrency(stats.totalVariance, db.currency)}`
                : formatCurrency(stats.totalVariance, db.currency)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>إجمالي المنصرف والدفعات</span>
            <span className="font-mono num-tabular text-red-700 font-bold">
              {db.disbursements.length} حركة
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold font-mono num-tabular text-red-700">
            {formatCurrency(stats.totalOutflow, db.currency)}
          </div>
          <div className="mt-2.5 text-xs text-slate-500">
            مخصومة فوراً من رصيد الخزينة
          </div>
        </div>
      </div>

      {/* Main Operational Split: Pending Queue + Recent Treasury Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Pending Collections Queue */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                تحصيلات معلقة بانتظار المراجعة والتأكيد
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                راجع المبلغ المستلم الفعلي واضغط تأكيد لترحيله فوراً لرصيد الخزينة
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('collections')}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              عرض الكل
            </button>
          </div>

          {pendingCollections.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800">
                لا توجد تحصيلات معلقة حالياً
              </p>
              <p className="text-xs text-slate-500 mt-1">
                جميع تحصيلات المناديب تمت مراجعتها وترحيلها إلى الخزينة.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {pendingCollections.map((col) => (
                <div
                  key={col.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">{col.customerName}</span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-xs font-semibold text-blue-700">{col.repName}</span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                      <span>{getPaymentMethodLabel(col.paymentMethod)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(col.createdAt)}</span>
                    </div>
                    {col.notes && (
                      <p className="text-xs text-slate-600 truncate max-w-md">{col.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-1 sm:pt-0">
                    <div className="text-right sm:text-left">
                      <span className="text-[11px] text-slate-500 block">المبلغ المسجل</span>
                      <span className="font-mono num-tabular text-base font-bold text-slate-900">
                        {formatCurrency(col.reportedAmount, db.currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(col)}
                      className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg transition-colors min-h-[42px] whitespace-nowrap"
                    >
                      تأكيد الاستلام
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Treasury Movements */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">أحدث حركات الخزينة</h3>
              <p className="text-xs text-slate-500 mt-0.5">آخر العمليات المؤكدة والمصروفات</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('disbursements')}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              سجل الخزينة
            </button>
          </div>

          {recentMovements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              لا توجد حركات مسجلة بالخزينة حتى الآن.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {recentMovements.map((entry) => (
                <div
                  key={entry.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/60"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${
                        entry.type === 'inflow'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {entry.type === 'inflow' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{entry.title}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {entry.subtitle} · {formatDateTime(entry.date)}
                      </p>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <div
                      className={`font-mono num-tabular text-sm font-bold ${
                        entry.type === 'inflow' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {entry.type === 'inflow' ? '+' : '-'}
                      {formatCurrency(entry.amount, db.currency)}
                    </div>
                    <div className="font-mono num-tabular text-[11px] text-slate-400 mt-0.5">
                      الرصيد: {formatCurrency(entry.runningBalance, db.currency)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Confirm Pending Collection Modal */}
      <ConfirmCollectionModal
        collection={confirmTarget}
        onClose={() => setConfirmTarget(null)}
      />
    </div>
  );
}
