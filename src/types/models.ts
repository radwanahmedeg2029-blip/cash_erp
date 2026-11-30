export type UserRole = 'admin' | 'treasurer' | 'rep';

export type UserStatus = 'active' | 'suspended';

export interface UserPermissions {
  viewRepReport: boolean;
  viewCustomerReport: boolean;
  viewTreasuryReport: boolean;
  exportPdf: boolean;
  shareWhatsApp: boolean;
  shareEmail: boolean;
}

export interface User {
  id: string;
  fullName: string;
  username: string;
  password: string;
  role: UserRole;
  status: UserStatus;
  permissions: UserPermissions;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'transfer';

export type CollectionStatus = 'pending' | 'confirmed';

export interface CollectionRecord {
  id: string;
  repId: string;
  repName: string;
  customerName: string;
  reportedAmount: number;
  actualAmount: number | null;
  difference: number | null;
  paymentMethod: PaymentMethod;
  status: CollectionStatus;
  notes: string;
  createdAt: string;
  confirmedAt: string | null;
  confirmedById: string | null;
  confirmedByName: string | null;
  confirmationNotes: string;
}

export type DisbursementCategory =
  | 'مصروفات تشغيلية'
  | 'دفعات موردين'
  | 'رواتب وعهد'
  | 'إيجارات ومرافق'
  | 'نقل وشحن'
  | 'أخرى';

export const DISBURSEMENT_CATEGORIES: DisbursementCategory[] = [
  'مصروفات تشغيلية',
  'دفعات موردين',
  'رواتب وعهد',
  'إيجارات ومرافق',
  'نقل وشحن',
  'أخرى',
];

export interface DisbursementRecord {
  id: string;
  beneficiary: string;
  amount: number;
  category: DisbursementCategory;
  notes: string;
  createdAt: string;
  createdById: string;
  createdByName: string;
}

export type TreasuryMovementType = 'inflow' | 'outflow';

export interface TreasuryLedgerEntry {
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
  runningBalance: number;
}

export interface AppDatabaseState {
  version: number;
  openingBalance: number;
  currency: string;
  users: User[];
  collections: CollectionRecord[];
  disbursements: DisbursementRecord[];
  lastUpdated: string;
}

export interface CreateCollectionInput {
  repId: string;
  repName: string;
  customerName: string;
  reportedAmount: number;
  paymentMethod: PaymentMethod;
  notes: string;
}

export interface ConfirmCollectionInput {
  collectionId: string;
  actualAmount: number;
  confirmedById: string;
  confirmedByName: string;
  confirmationNotes: string;
}

export interface UpdateCollectionInput {
  collectionId: string;
  customerName: string;
  reportedAmount: number;
  actualAmount: number | null;
  paymentMethod: PaymentMethod;
  status: CollectionStatus;
  notes: string;
  confirmationNotes: string;
  confirmedById?: string | null;
  confirmedByName?: string | null;
}

export interface CreateDisbursementInput {
  beneficiary: string;
  amount: number;
  category: DisbursementCategory;
  notes: string;
  createdById: string;
  createdByName: string;
}

export interface UpdateDisbursementInput {
  id: string;
  beneficiary: string;
  amount: number;
  category: DisbursementCategory;
  notes: string;
}

export interface CreateUserInput {
  fullName: string;
  username: string;
  password: string;
  role: UserRole;
  status: UserStatus;
  permissions: UserPermissions;
}

export interface UpdateUserInput {
  id: string;
  fullName: string;
  username: string;
  password?: string;
  role: UserRole;
  status: UserStatus;
  permissions: UserPermissions;
}
