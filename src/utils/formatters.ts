import { CollectionStatus, PaymentMethod, UserRole, UserStatus } from '../types/models';

export function formatCurrency(amount: number, currency = 'ج.م'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = safe < 0 ? '-' : '';
  return `${sign}${formatted} ${currency}`;
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  const datePart = date.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timePart = date.toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

export function toInputDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayInputDate(): string {
  return toInputDate(new Date());
}

export function getDaysAgoInputDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toInputDate(d);
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'مدير النظام';
    case 'treasurer':
      return 'أمين الخزينة';
    case 'rep':
      return 'مندوب تحصيلات';
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return method === 'cash' ? 'نقدي' : 'تحويل بنكي';
}

export function getStatusLabel(status: CollectionStatus): string {
  return status === 'confirmed' ? 'مؤكد' : 'قيد الانتظار';
}

export function getUserStatusLabel(status: UserStatus): string {
  return status === 'active' ? 'نشط' : 'موقوف';
}

export function isDateInRange(isoDate: string, fromDate: string, toDate: string): boolean {
  const itemTime = new Date(isoDate).getTime();
  if (Number.isNaN(itemTime)) return false;

  if (fromDate) {
    const start = new Date(`${fromDate}T00:00:00`).getTime();
    if (itemTime < start) return false;
  }

  if (toDate) {
    const end = new Date(`${toDate}T23:59:59.999`).getTime();
    if (itemTime > end) return false;
  }

  return true;
}

export function isDateBefore(isoDate: string, beforeDate: string): boolean {
  if (!beforeDate) return false;
  const itemTime = new Date(isoDate).getTime();
  const start = new Date(`${beforeDate}T00:00:00`).getTime();
  return itemTime < start;
}
