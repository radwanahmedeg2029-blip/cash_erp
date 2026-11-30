import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileDown,
  Mail,
  MessageCircle,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import {
  buildEmailShareHref,
  buildWhatsAppShareHref,
  exportReportToPdf,
  ReportExportPayload,
} from '../services/reportExportService';
import {
  buildTreasuryReport,
  extractUniqueCustomers,
} from '../services/treasuryCalculations';
import { CollectionStatus, TreasuryMovementType } from '../types/models';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getDaysAgoInputDate,
  getPaymentMethodLabel,
  getStatusLabel,
  getTodayInputDate,
  isDateInRange,
} from '../utils/formatters';

type ReportTabId = 'rep' | 'customer' | 'treasury';

export function ReportsView() {
  const { db, currentUser, notify } = useAppData();
  const [exportingPdf, setExportingPdf] = useState(false);

  const isRep = currentUser?.role === 'rep';

  const availableTabs = useMemo(() => {
    if (!currentUser) return [];
    const tabs: Array<{ id: ReportTabId; label: string }> = [];
    if (currentUser.permissions.viewRepReport) {
      tabs.push({ id: 'rep', label: 'تقرير تحصيلات مندوب' });
    }
    if (currentUser.permissions.viewCustomerReport) {
      tabs.push({ id: 'customer', label: 'تقرير تحصيلات عميل' });
    }
    // Enforce strict data isolation: Sales Rep never accesses Treasury report
    if (currentUser.permissions.viewTreasuryReport && !isRep) {
      tabs.push({ id: 'treasury', label: 'تقرير حركة الخزينة' });
    }
    return tabs;
  }, [currentUser, isRep]);

  const [activeReport, setActiveReport] = useState<ReportTabId>(
    availableTabs[0]?.id || 'rep'
  );

  // Sync active report if Admin updates permissions in real time
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeReport)) {
      setActiveReport(availableTabs[0].id);
    }
  }, [availableTabs, activeReport]);

  // Shared Date Range Filters (default: last 30 days to today)
  const [dateFrom, setDateFrom] = useState(() => getDaysAgoInputDate(30));
  const [dateTo, setDateTo] = useState(() => getTodayInputDate());

  // Report-specific Filters
  const [selectedRepId, setSelectedRepId] = useState<string>('all');
  const [repStatusFilter, setRepStatusFilter] = useState<'all' | CollectionStatus>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<string>('all');
  const [treasuryTypeFilter, setTreasuryTypeFilter] = useState<'all' | TreasuryMovementType>('all');

  // Strict scope for collections if user is a Rep
  const scopedCollections = useMemo(() => {
    if (!currentUser) return [];
    return isRep
      ? db.collections.filter((c) => c.repId === currentUser.id)
      : db.collections;
  }, [db.collections, currentUser, isRep]);

  const repOptions = useMemo(() => {
    if (isRep && currentUser) {
      return [{ id: currentUser.id, name: currentUser.fullName }];
    }
    const map = new Map<string, string>();
    db.users
      .filter((u) => u.role === 'rep')
      .forEach((u) => map.set(u.id, u.fullName));
    scopedCollections.forEach((c) => {
      if (!map.has(c.repId)) map.set(c.repId, c.repName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [db.users, scopedCollections, isRep, currentUser]);

  const customerOptions = useMemo(
    () => extractUniqueCustomers(scopedCollections),
    [scopedCollections]
  );

  // 1. Rep Report Computed Data
  const repReportData = useMemo(() => {
    const effectiveRepId = isRep && currentUser ? currentUser.id : selectedRepId;
    const rows = scopedCollections.filter((c) => {
      if (effectiveRepId !== 'all' && c.repId !== effectiveRepId) return false;
      if (repStatusFilter !== 'all' && c.status !== repStatusFilter) return false;
      if (!isDateInRange(c.createdAt, dateFrom, dateTo)) return false;
      return true;
    });

    let totalReported = 0;
    let totalActual = 0;
    let totalVariance = 0;
    let pendingAmount = 0;

    for (const r of rows) {
      totalReported += r.reportedAmount;
      if (r.status === 'confirmed') {
        totalActual += r.actualAmount ?? r.reportedAmount;
        totalVariance += r.difference ?? 0;
      } else {
        pendingAmount += r.reportedAmount;
      }
    }

    return {
      rows,
      totalReported: Math.round(totalReported * 100) / 100,
      totalActual: Math.round(totalActual * 100) / 100,
      totalVariance: Math.round(totalVariance * 100) / 100,
      pendingAmount: Math.round(pendingAmount * 100) / 100,
    };
  }, [scopedCollections, isRep, currentUser, selectedRepId, repStatusFilter, dateFrom, dateTo]);

  // 2. Customer Report Computed Data
  const customerReportData = useMemo(() => {
    const rows = scopedCollections.filter((c) => {
      if (selectedCustomer !== 'all' && c.customerName !== selectedCustomer) return false;
      if (!isDateInRange(c.createdAt, dateFrom, dateTo)) return false;
      return true;
    });

    let totalConfirmed = 0;
    let totalPending = 0;
    for (const r of rows) {
      if (r.status === 'confirmed') {
        totalConfirmed += r.actualAmount ?? r.reportedAmount;
      } else {
        totalPending += r.reportedAmount;
      }
    }

    return {
      rows,
      totalConfirmed: Math.round(totalConfirmed * 100) / 100,
      totalPending: Math.round(totalPending * 100) / 100,
    };
  }, [scopedCollections, selectedCustomer, dateFrom, dateTo]);

  // 3. Treasury Movement Report Computed Data
  const treasuryReportData = useMemo(
    () => buildTreasuryReport(db, dateFrom, dateTo, treasuryTypeFilter),
    [db, dateFrom, dateTo, treasuryTypeFilter]
  );

  // Build standardized export payload for PDF / WhatsApp / Email
  const exportPayload = useMemo<ReportExportPayload>(() => {
    const periodLabel = `الفترة: ${dateFrom || 'البداية'} إلى ${dateTo || 'الآن'}`;
    const generatedBy = currentUser?.fullName || '';

    if (activeReport === 'rep') {
      const repLabel =
        isRep && currentUser
          ? currentUser.fullName
          : selectedRepId === 'all'
          ? 'جميع المناديب'
          : repOptions.find((r) => r.id === selectedRepId)?.name || 'مندوب محدد';

      return {
        fileName: `تقرير-تحصيلات-مندوب-${dateTo || 'اليوم'}.pdf`,
        reportTitle: 'تقرير تحصيلات مندوب',
        subtitle: 'كشف تفصيلي بالتحصيلات المسجلة والمبالغ المستلمة الفعلية والفروقات',
        filtersSummary: [
          `المندوب: ${repLabel}`,
          periodLabel,
          `الحالة: ${
            repStatusFilter === 'all' ? 'الكل' : getStatusLabel(repStatusFilter)
          }`,
        ],
        generatedBy,
        summaryItems: [
          {
            label: 'إجمالي المسجل',
            value: formatCurrency(repReportData.totalReported, db.currency),
          },
          {
            label: 'المستلم الفعلي المؤكد',
            value: formatCurrency(repReportData.totalActual, db.currency),
            tone: 'positive',
          },
          {
            label: 'صافي الفروقات',
            value:
              repReportData.totalVariance > 0
                ? `+${formatCurrency(repReportData.totalVariance, db.currency)}`
                : formatCurrency(repReportData.totalVariance, db.currency),
            tone: repReportData.totalVariance < 0 ? 'negative' : 'default',
          },
          {
            label: 'عدد العمليات',
            value: `${repReportData.rows.length} عملية`,
            tone: 'primary',
          },
        ],
        columns: [
          { header: 'التاريخ', widthRatio: 0.13, align: 'right' },
          { header: 'المندوب', widthRatio: 0.14, align: 'right' },
          { header: 'العميل', widthRatio: 0.21, align: 'right' },
          { header: 'الدفع', widthRatio: 0.1, align: 'center' },
          { header: 'الحالة', widthRatio: 0.1, align: 'center' },
          { header: 'المسجل', widthRatio: 0.11, align: 'left' },
          { header: 'الفعلي', widthRatio: 0.11, align: 'left' },
          { header: 'الفارق', widthRatio: 0.1, align: 'left' },
        ],
        rows: repReportData.rows.map((c) => [
          formatDate(c.createdAt),
          c.repName,
          c.customerName,
          getPaymentMethodLabel(c.paymentMethod),
          getStatusLabel(c.status),
          formatCurrency(c.reportedAmount, db.currency),
          c.actualAmount !== null ? formatCurrency(c.actualAmount, db.currency) : '—',
          c.difference === null
            ? '—'
            : c.difference === 0
            ? 'مطابق'
            : formatCurrency(c.difference, db.currency),
        ]),
        footerTotalsLine: `الإجمالي المسجل: ${formatCurrency(
          repReportData.totalReported,
          db.currency
        )}   |   المستلم الفعلي: ${formatCurrency(
          repReportData.totalActual,
          db.currency
        )}   |   الفروقات: ${formatCurrency(repReportData.totalVariance, db.currency)}`,
      };
    }

    if (activeReport === 'customer') {
      const custLabel = selectedCustomer === 'all' ? 'جميع العملاء' : selectedCustomer;
      return {
        fileName: `تقرير-تحصيلات-عميل-${dateTo || 'اليوم'}.pdf`,
        reportTitle: 'تقرير تحصيلات عميل',
        subtitle: 'سجل مدفوعات العملاء وتواريخها واسم المندوب المستلم',
        filtersSummary: [`العميل: ${custLabel}`, periodLabel],
        generatedBy,
        summaryItems: [
          {
            label: 'إجمالي المدفوعات المؤكدة',
            value: formatCurrency(customerReportData.totalConfirmed, db.currency),
            tone: 'positive',
          },
          {
            label: 'دفعات قيد الانتظار',
            value: formatCurrency(customerReportData.totalPending, db.currency),
            tone: 'warning',
          },
          {
            label: 'عدد الدفعات',
            value: `${customerReportData.rows.length} دفعة`,
            tone: 'primary',
          },
        ],
        columns: [
          { header: 'التاريخ', widthRatio: 0.13, align: 'right' },
          { header: 'العميل', widthRatio: 0.22, align: 'right' },
          { header: 'المندوب المستلم', widthRatio: 0.16, align: 'right' },
          { header: 'الدفع', widthRatio: 0.1, align: 'center' },
          { header: 'الحالة', widthRatio: 0.1, align: 'center' },
          { header: 'المبلغ الفعلي / المسجل', widthRatio: 0.14, align: 'left' },
          { header: 'ملاحظات', widthRatio: 0.15, align: 'right' },
        ],
        rows: customerReportData.rows.map((c) => [
          formatDate(c.createdAt),
          c.customerName,
          c.repName,
          getPaymentMethodLabel(c.paymentMethod),
          getStatusLabel(c.status),
          formatCurrency(c.actualAmount ?? c.reportedAmount, db.currency),
          c.confirmationNotes || c.notes || '—',
        ]),
        footerTotalsLine: `المدفوعات المؤكدة: ${formatCurrency(
          customerReportData.totalConfirmed,
          db.currency
        )}   |   قيد الانتظار: ${formatCurrency(customerReportData.totalPending, db.currency)}`,
      };
    }

    // Treasury Movement Report
    const typeLabel =
      treasuryTypeFilter === 'all'
        ? 'الكل (وارد ومنصرف)'
        : treasuryTypeFilter === 'inflow'
        ? 'وارد تحصيلات فقط'
        : 'منصرف دفعات فقط';

    return {
      fileName: `تقرير-حركة-الخزينة-${dateTo || 'اليوم'}.pdf`,
      reportTitle: 'تقرير حركة الخزينة',
      subtitle: 'كشف حساب تفصيلي بالمدين (الوارد) والدائن (المنصرف) والأرصدة الافتتاحية والختامية',
      filtersSummary: [periodLabel, `نوع الحركة: ${typeLabel}`],
      generatedBy,
      summaryItems: [
        {
          label: 'الرصيد الافتتاحي للفترة',
          value: formatCurrency(treasuryReportData.periodOpeningBalance, db.currency),
        },
        {
          label: 'إجمالي المدين (الوارد)',
          value: formatCurrency(treasuryReportData.periodInflow, db.currency),
          tone: 'positive',
        },
        {
          label: 'إجمالي الدائن (المنصرف)',
          value: formatCurrency(treasuryReportData.periodOutflow, db.currency),
          tone: 'negative',
        },
        {
          label: 'صافي الرصيد الحالي',
          value: formatCurrency(treasuryReportData.periodClosingBalance, db.currency),
          tone: 'primary',
        },
      ],
      columns: [
        { header: 'التاريخ', widthRatio: 0.12, align: 'right' },
        { header: 'البيان', widthRatio: 0.28, align: 'right' },
        { header: 'المسؤول', widthRatio: 0.13, align: 'right' },
        { header: 'مدين (وارد)', widthRatio: 0.15, align: 'left' },
        { header: 'دائن (منصرف)', widthRatio: 0.15, align: 'left' },
        { header: 'الرصيد التراكمي', widthRatio: 0.17, align: 'left' },
      ],
      rows: treasuryReportData.entries.map((e) => [
        formatDate(e.date),
        e.title,
        e.actorName,
        e.type === 'inflow' ? formatCurrency(e.amount, db.currency) : '—',
        e.type === 'outflow' ? formatCurrency(e.amount, db.currency) : '—',
        formatCurrency(e.runningBalance, db.currency),
      ]),
      footerTotalsLine: `افتتاحي: ${formatCurrency(
        treasuryReportData.periodOpeningBalance,
        db.currency
      )}   |   إجمالي المدين: ${formatCurrency(
        treasuryReportData.periodInflow,
        db.currency
      )}   |   إجمالي الدائن: ${formatCurrency(
        treasuryReportData.periodOutflow,
        db.currency
      )}   |   صافي الرصيد: ${formatCurrency(
        treasuryReportData.periodClosingBalance,
        db.currency
      )}`,
    };
  }, [
    activeReport,
    dateFrom,
    dateTo,
    currentUser,
    isRep,
    selectedRepId,
    repOptions,
    repStatusFilter,
    repReportData,
    selectedCustomer,
    customerReportData,
    treasuryTypeFilter,
    treasuryReportData,
    db.currency,
  ]);

  const whatsappHref = useMemo(() => buildWhatsAppShareHref(exportPayload), [exportPayload]);
  const emailHref = useMemo(() => buildEmailShareHref(exportPayload), [exportPayload]);

  if (!currentUser || availableTabs.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-base font-bold text-slate-800">
          لا توجد تقارير متاحة لصلاحيات حسابك حالياً
        </p>
        <p className="text-sm text-slate-500 mt-1">
          يمكن لمدير النظام منح صلاحية عرض التقارير والتصدير من شاشة إدارة المستخدمين.
        </p>
      </div>
    );
  }

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportReportToPdf(exportPayload);
      notify('تم إنشاء وتنزيل ملف PDF باللغة العربية بنجاح.', 'success');
    } catch {
      notify('حدث خطأ أثناء إنشاء ملف PDF. يرجى المحاولة مرة أخرى.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const { exportPdf, shareWhatsApp, shareEmail } = currentUser.permissions;

  return (
    <div className="space-y-6">
      {/* Header + Permission-Gated Export & Share Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">التقارير والتصدير</h2>
          <p className="text-sm text-slate-500 mt-1">
            تقارير مالية محدثة لحظياً مع إمكانية التصدير بصيغة PDF والمشاركة المباشرة
          </p>
        </div>

        {(exportPdf || shareWhatsApp || shareEmail) && (
          <div className="flex items-center gap-2.5 flex-wrap">
            {exportPdf && (
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                <span>{exportingPdf ? 'جاري إنشاء PDF...' : 'تصدير PDF'}</span>
              </button>
            )}

            {shareWhatsApp && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>مشاركة واتساب</span>
              </a>
            )}

            {shareEmail && (
              <a
                href={emailHref}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Mail className="w-4 h-4 text-slate-600" />
                <span>البريد الإلكتروني</span>
              </a>
            )}
          </div>
        )}
      </div>

      {/* Report Selector Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit overflow-x-auto">
        {availableTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveReport(tab.id)}
            className={`px-4 py-2.5 text-sm font-bold rounded-lg transition-colors whitespace-nowrap min-h-[42px] shrink-0 ${
              activeReport === tab.id
                ? 'bg-white text-blue-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {activeReport === 'rep' && (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">المندوب</label>
                <select
                  disabled={isRep}
                  value={isRep ? currentUser.id : selectedRepId}
                  onChange={(e) => setSelectedRepId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 disabled:opacity-75 min-h-[44px]"
                >
                  {!isRep && <option value="all">جميع المناديب</option>}
                  {repOptions.map((rep) => (
                    <option key={rep.id} value={rep.id}>
                      {rep.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">الحالة</label>
                <select
                  value={repStatusFilter}
                  onChange={(e) => setRepStatusFilter(e.target.value as 'all' | CollectionStatus)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[44px]"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="confirmed">مؤكد فقط</option>
                  <option value="pending">قيد الانتظار فقط</option>
                </select>
              </div>
            </>
          )}

          {activeReport === 'customer' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1.5">العميل</label>
              <select
                value={selectedCustomer}
                onChange={(e) => setSelectedCustomer(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[44px]"
              >
                <option value="all">جميع العملاء</option>
                {customerOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeReport === 'treasury' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1.5">نوع الحركة</label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'inflow', label: 'وارد تحصيلات' },
                    { id: 'outflow', label: 'منصرف دفعات' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTreasuryTypeFilter(opt.id)}
                    className={`py-2 px-2 text-xs font-bold rounded-md transition-colors whitespace-nowrap min-h-[36px] ${
                      treasuryTypeFilter === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">من تاريخ</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">إلى تاريخ</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 min-h-[44px]"
            />
          </div>
        </div>
      </div>

      {/* Report Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {exportPayload.summaryItems.map((item) => (
          <div
            key={item.label}
            className={`rounded-xl p-4 border ${
              item.tone === 'primary'
                ? 'bg-blue-900 text-white border-blue-800'
                : 'bg-white border-slate-200'
            }`}
          >
            <span
              className={`text-xs font-semibold ${
                item.tone === 'primary' ? 'text-blue-200' : 'text-slate-500'
              }`}
            >
              {item.label}
            </span>
            <div
              className={`mt-1.5 text-xl font-bold font-mono num-tabular ${
                item.tone === 'primary'
                  ? 'text-white'
                  : item.tone === 'positive'
                  ? 'text-emerald-700'
                  : item.tone === 'negative'
                  ? 'text-red-700'
                  : item.tone === 'warning'
                  ? 'text-amber-700'
                  : 'text-slate-900'
              }`}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Report Table Content */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {activeReport === 'rep' && (
          repReportData.rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              لا توجد تحصيلات مسجلة ضمن الفترة والفلاتر المحددة.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">المندوب</th>
                    <th className="py-3 px-4">العميل</th>
                    <th className="py-3 px-4">الدفع</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">المبلغ المسجل</th>
                    <th className="py-3 px-4">المستلم الفعلي</th>
                    <th className="py-3 px-4">الفارق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {repReportData.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {row.repName}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{row.customerName}</td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {getPaymentMethodLabel(row.paymentMethod)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            row.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {row.status === 'confirmed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{getStatusLabel(row.status)}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(row.reportedAmount, db.currency)}
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-bold text-emerald-700 whitespace-nowrap">
                        {row.actualAmount !== null
                          ? formatCurrency(row.actualAmount, db.currency)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-semibold whitespace-nowrap">
                        {row.difference === null ? (
                          <span className="text-slate-400">—</span>
                        ) : row.difference === 0 ? (
                          <span className="text-slate-500">مطابق</span>
                        ) : (
                          <span className={row.difference < 0 ? 'text-red-700' : 'text-blue-700'}>
                            {row.difference > 0
                              ? `+${formatCurrency(row.difference, db.currency)}`
                              : formatCurrency(row.difference, db.currency)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeReport === 'customer' && (
          customerReportData.rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              لا توجد مدفوعات مسجلة للعميل ضمن الفترة الزمنية المحددة.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">اسم العميل</th>
                    <th className="py-3 px-4">المندوب المستلم</th>
                    <th className="py-3 px-4">طريقة الدفع</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">المبلغ المسجل</th>
                    <th className="py-3 px-4">المستلم المؤكد</th>
                    <th className="py-3 px-4">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {customerReportData.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{row.customerName}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {row.repName}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {getPaymentMethodLabel(row.paymentMethod)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            row.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {row.status === 'confirmed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{getStatusLabel(row.status)}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(row.reportedAmount, db.currency)}
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-bold text-emerald-700 whitespace-nowrap">
                        {row.actualAmount !== null
                          ? formatCurrency(row.actualAmount, db.currency)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {row.confirmationNotes || row.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeReport === 'treasury' && (
          treasuryReportData.entries.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              لا توجد حركات خزينة مطابقة ضمن الفترة ونوع الحركة المحدد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">البيان والتفاصيل</th>
                    <th className="py-3 px-4">المسؤول</th>
                    <th className="py-3 px-4">مدين (وارد)</th>
                    <th className="py-3 px-4">دائن (منصرف)</th>
                    <th className="py-3 px-4">الرصيد التراكمي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {treasuryReportData.entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(entry.date)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{entry.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{entry.subtitle}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {entry.actorName}
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-bold text-emerald-700 whitespace-nowrap">
                        {entry.type === 'inflow' ? (
                          <span className="inline-flex items-center gap-1">
                            <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                            <span>{formatCurrency(entry.amount, db.currency)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-bold text-red-700 whitespace-nowrap">
                        {entry.type === 'outflow' ? (
                          <span className="inline-flex items-center gap-1">
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                            <span>{formatCurrency(entry.amount, db.currency)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono num-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(entry.runningBalance, db.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
}
