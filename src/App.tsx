import React, { useEffect, useState } from 'react';
import { AppShell, NavTabId } from './components/AppShell';
import { CollectionsView } from './components/CollectionsView';
import { DisbursementModal, DisbursementsView } from './components/DisbursementsView';
import { LoginScreen } from './components/LoginScreen';
import { RepDashboard } from './components/RepDashboard';
import { ReportsView } from './components/ReportsView';
import { TreasuryOverview } from './components/TreasuryOverview';
import { UsersManagementView } from './components/UsersManagementView';
import { AppDataProvider, useAppData } from './context/AppDataContext';

function AuthenticatedWorkspace() {
  const { currentUser, isInitializing } = useAppData();
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [newDisbursementOpen, setNewDisbursementOpen] = useState(false);

  const isRep = currentUser?.role === 'rep';
  const isAdmin = currentUser?.role === 'admin';

  const canViewAnyReport = Boolean(
    currentUser &&
      (currentUser.permissions.viewRepReport ||
        currentUser.permissions.viewCustomerReport ||
        (!isRep && currentUser.permissions.viewTreasuryReport))
  );

  // Guard routes when user changes or permissions update in real time
  useEffect(() => {
    if (!currentUser) {
      setActiveTab('overview');
      return;
    }

    if (activeTab === 'users' && !isAdmin) {
      setActiveTab('overview');
    } else if (activeTab === 'reports' && !canViewAnyReport) {
      setActiveTab('overview');
    } else if (isRep && activeTab !== 'overview' && activeTab !== 'reports') {
      setActiveTab('overview');
    }
  }, [currentUser, activeTab, isAdmin, isRep, canViewAnyReport]);

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-6 text-center shadow-xs">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-900">جاري الاتصال بقاعدة البيانات...</p>
          <p className="text-xs text-slate-500 mt-1">خزينة الميدان</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      canViewAnyReport={canViewAnyReport}
    >
      {isRep ? (
        activeTab === 'reports' && canViewAnyReport ? (
          <ReportsView />
        ) : (
          <RepDashboard />
        )
      ) : (
        <>
          {activeTab === 'overview' && (
            <TreasuryOverview
              onNavigate={setActiveTab}
              onOpenNewDisbursement={() => setNewDisbursementOpen(true)}
            />
          )}
          {activeTab === 'collections' && <CollectionsView />}
          {activeTab === 'disbursements' && (
            <DisbursementsView
              onOpenNewDisbursement={() => setNewDisbursementOpen(true)}
            />
          )}
          {activeTab === 'reports' && canViewAnyReport && <ReportsView />}
          {activeTab === 'users' && isAdmin && <UsersManagementView />}

          <DisbursementModal
            open={newDisbursementOpen}
            onClose={() => setNewDisbursementOpen(false)}
          />
        </>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppDataProvider>
      <AuthenticatedWorkspace />
    </AppDataProvider>
  );
}
