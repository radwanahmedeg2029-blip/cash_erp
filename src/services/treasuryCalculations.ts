import {
  AppDatabaseState,
  CollectionRecord,
  TreasuryLedgerEntry,
  TreasuryMovementType,
} from '../types/models';
import { getPaymentMethodLabel, isDateBefore, isDateInRange } from '../utils/formatters';

export interface TreasuryStats {
  openingBalance: number;
  totalConfirmedInflow: number;
  totalPendingAmount: number;
  pendingCount: number;
  confirmedCount: number;
  totalOutflow: number;
  currentBalance: number;
  totalVariance: number;
}

export function calculateTreasuryStats(state: AppDatabaseState): TreasuryStats {
  let totalConfirmedInflow = 0;
  let totalPendingAmount = 0;
  let pendingCount = 0;
  let confirmedCount = 0;
  let totalVariance = 0;

  for (const col of state.collections) {
    if (col.status === 'confirmed') {
      const actual = col.actualAmount ?? col.reportedAmount;
      totalConfirmedInflow += actual;
      totalVariance += col.difference ?? 0;
      confirmedCount += 1;
    } else {
      totalPendingAmount += col.reportedAmount;
      pendingCount += 1;
    }
  }

  let totalOutflow = 0;
  for (const dis of state.disbursements) {
    totalOutflow += dis.amount;
  }

  const currentBalance =
    Math.round((state.openingBalance + totalConfirmedInflow - totalOutflow) * 100) / 100;

  return {
    openingBalance: state.openingBalance,
    totalConfirmedInflow: Math.round(totalConfirmedInflow * 100) / 100,
    totalPendingAmount: Math.round(totalPendingAmount * 100) / 100,
    pendingCount,
    confirmedCount,
    totalOutflow: Math.round(totalOutflow * 100) / 100,
    currentBalance,
    totalVariance: Math.round(totalVariance * 100) / 100,
  };
}

export interface TreasuryReportResult {
  periodOpeningBalance: number;
  periodInflow: number;
  periodOutflow: number;
  periodClosingBalance: number;
  currentOverallBalance: number;
  entries: TreasuryLedgerEntry[];
}

export function buildTreasuryReport(
  state: AppDatabaseState,
  dateFrom: string,
  dateTo: string,
  typeFilter: 'all' | TreasuryMovementType = 'all'
): TreasuryReportResult {
  interface RawEvent {
    id: string;
    sourceId: string;
    type: TreasuryMovementType;
    date: string;
    title: string;
    subtitle: string;
    category: string;
    amount: number;
    actorName: string;
    notes: string;
  }

  const allEvents: RawEvent[] = [];

  for (const col of state.collections) {
    if (col.status === 'confirmed') {
      const effectiveDate = col.confirmedAt || col.createdAt;
      const actual = col.actualAmount ?? col.reportedAmount;
      allEvents.push({
        id: `in_${col.id}`,
        sourceId: col.id,
        type: 'inflow',
        date: effectiveDate,
        title: `تحصيل مؤكد — ${col.customerName}`,
        subtitle: `المندوب: ${col.repName} · ${getPaymentMethodLabel(col.paymentMethod)}`,
        category: 'وارد تحصيلات',
        amount: actual,
        actorName: col.confirmedByName || col.repName,
        notes: col.confirmationNotes || col.notes || '',
      });
    }
  }

  for (const dis of state.disbursements) {
    allEvents.push({
      id: `out_${dis.id}`,
      sourceId: dis.id,
      type: 'outflow',
      date: dis.createdAt,
      title: dis.beneficiary,
      subtitle: dis.category,
      category: dis.category,
      amount: dis.amount,
      actorName: dis.createdByName,
      notes: dis.notes || '',
    });
  }

  // Chronological ascending order for accurate running balance calculation
  allEvents.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let periodOpeningBalance = state.openingBalance;
  let runningBalance = state.openingBalance;
  let periodInflow = 0;
  let periodOutflow = 0;
  const rangedEntries: TreasuryLedgerEntry[] = [];

  for (const ev of allEvents) {
    const delta = ev.type === 'inflow' ? ev.amount : -ev.amount;

    if (dateFrom && isDateBefore(ev.date, dateFrom)) {
      periodOpeningBalance = Math.round((periodOpeningBalance + delta) * 100) / 100;
      runningBalance = periodOpeningBalance;
      continue;
    }

    if (isDateInRange(ev.date, dateFrom, dateTo)) {
      runningBalance = Math.round((runningBalance + delta) * 100) / 100;
      if (ev.type === 'inflow') {
        periodInflow = Math.round((periodInflow + ev.amount) * 100) / 100;
      } else {
        periodOutflow = Math.round((periodOutflow + ev.amount) * 100) / 100;
      }

      rangedEntries.push({
        ...ev,
        runningBalance,
      });
    }
  }

  const periodClosingBalance =
    Math.round((periodOpeningBalance + periodInflow - periodOutflow) * 100) / 100;

  const filteredEntries =
    typeFilter === 'all'
      ? rangedEntries
      : rangedEntries.filter((entry) => entry.type === typeFilter);

  const overallStats = calculateTreasuryStats(state);

  return {
    periodOpeningBalance,
    periodInflow,
    periodOutflow,
    periodClosingBalance,
    currentOverallBalance: overallStats.currentBalance,
    // Display newest first in tables while preserving each row's true running balance
    entries: [...filteredEntries].reverse(),
  };
}

export function extractUniqueCustomers(collections: CollectionRecord[]): string[] {
  const set = new Set<string>();
  for (const col of collections) {
    if (col.customerName.trim()) {
      set.add(col.customerName.trim());
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
}
