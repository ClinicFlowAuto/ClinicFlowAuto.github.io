import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Activity,
  CalendarClock,
  CreditCard,
  Layers,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import type {
  AppointmentRecord,
  ClinicRecord,
  ExamTemplateRecord,
  InvoiceRecord,
  PatientRecord,
  UpgradeRequestRecord,
} from '../types/clinic';
import { BillingView } from './workspace/BillingView';
import { PatientsView } from './workspace/PatientsView';
import { PlansDeployView } from './workspace/PlansDeployView';
import { PrescriptionInsightsView } from './workspace/PrescriptionInsightsView';
import { QueueView } from './workspace/QueueView';

type WorkspaceTab = 'queue' | 'patients' | 'insights' | 'billing' | 'plans';

interface WorkspaceAppProps {
  uid: string;
  userEmail: string | null;
  clinicId: string;
  onSignOut: () => Promise<void>;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof CalendarClock;
}> = [
  { id: 'queue', label: 'OPD Queue', icon: CalendarClock },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'insights', label: 'Rx Insights', icon: Activity },
  { id: 'billing', label: 'Billing & Target', icon: CreditCard },
  { id: 'plans', label: 'Clinic & Plans', icon: Layers },
];

export function WorkspaceApp({
  uid,
  userEmail,
  clinicId,
  onSignOut,
}: WorkspaceAppProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('queue');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clinic, setClinic] = useState<ClinicRecord | null>(null);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [examTemplates, setExamTemplates] = useState<ExamTemplateRecord[]>([]);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequestRecord[]>([]);
  const [adminUpgradeRequests, setAdminUpgradeRequests] = useState<UpgradeRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const isPlatformAdmin = (userEmail || '').toLowerCase() === 'hello.shrikantai@gmail.com';

  useEffect(() => {
    if (!uid || !clinicId) return;

    const clinicPath = `clinics/${clinicId}`;
    const unsubClinic = onSnapshot(
      doc(db, 'clinics', clinicId),
      (snap) => {
        if (snap.exists()) {
          setClinic({
            id: snap.id,
            ...(snap.data() as Omit<ClinicRecord, 'id'>),
          });
        }
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, clinicPath);
      },
    );

    const patientsPath = `clinics/${clinicId}/patients`;
    const unsubPatients = onSnapshot(
      query(collection(db, patientsPath), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        setPatients(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PatientRecord, 'id'>),
          })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, patientsPath);
      },
    );

    const apptsPath = `clinics/${clinicId}/appointments`;
    const unsubAppts = onSnapshot(
      query(collection(db, apptsPath), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        setAppointments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AppointmentRecord, 'id'>),
          })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, apptsPath);
      },
    );

    const invoicesPath = `clinics/${clinicId}/invoices`;
    const unsubInvoices = onSnapshot(
      query(collection(db, invoicesPath), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        setInvoices(
          snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<InvoiceRecord, 'id'>),
            }))
            .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate)),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, invoicesPath);
      },
    );

    const templatesPath = `clinics/${clinicId}/examTemplates`;
    const unsubTemplates = onSnapshot(
      query(collection(db, templatesPath), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        setExamTemplates(
          snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ExamTemplateRecord, 'id'>),
            }))
            .sort((a, b) => a.title.localeCompare(b.title)),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, templatesPath);
      },
    );

    const upgradePath = 'upgradeRequests';
    const unsubUpgrades = onSnapshot(
      query(collection(db, upgradePath), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        setUpgradeRequests(
          snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<UpgradeRequestRecord, 'id'>),
            }))
            .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, upgradePath);
      },
    );

    const unsubAdminUpgrades = isPlatformAdmin
      ? onSnapshot(
          query(collection(db, upgradePath), limit(50)),
          (snap) => {
            setAdminUpgradeRequests(
              snap.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<UpgradeRequestRecord, 'id'>),
                }))
                .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)),
            );
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, upgradePath);
          },
        )
      : () => {};

    return () => {
      unsubClinic();
      unsubPatients();
      unsubAppts();
      unsubInvoices();
      unsubTemplates();
      unsubUpgrades();
      unsubAdminUpgrades();
    };
  }, [uid, clinicId, isPlatformAdmin]);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  if (loading || !clinic) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-24 w-full bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-40 w-full bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 justify-between">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-slate-200">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              ClinicFlow
            </span>
          </div>

          <div className="px-4 py-4 border-b border-slate-100">
            <div className="text-sm font-semibold text-slate-900 truncate">{clinic.name}</div>
            <div className="text-xs text-slate-500 truncate mt-0.5">
              {clinic.city} · <span className="uppercase font-mono">{clinic.plan === 'free' ? 'Starter' : clinic.plan}</span>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs text-slate-500 truncate">{userEmail || 'Signed in'}</div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
          <div className="text-[11px] text-slate-400 leading-tight pt-1">
            By ShrikantAI Innovation, Pune
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex">
          <div className="w-64 bg-white h-full border-r border-slate-200 flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-3">
                <span className="font-display text-lg font-bold text-slate-900">ClinicFlow</span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                        isActive
                          ? 'bg-teal-50 text-teal-800'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">{clinic.name} / </span>
              <span className="font-semibold text-slate-900">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline font-mono text-xs text-slate-500 tabular-nums">
              Fee ₹{clinic.consultationFeeInr} · Target ₹{clinic.dailyRevenueTargetInr}/day
            </span>
            {clinic.plan === 'free' && (
              <button
                type="button"
                onClick={() => setActiveTab('plans')}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Upgrade Pro
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1200px] w-full mx-auto">
          {activeTab === 'queue' && (
            <QueueView
              uid={uid}
              clinic={clinic}
              patients={patients}
              appointments={appointments}
              examTemplates={examTemplates}
              onNavigatePlans={() => setActiveTab('plans')}
            />
          )}
          {activeTab === 'patients' && (
            <PatientsView
              uid={uid}
              clinic={clinic}
              patients={patients}
              appointments={appointments}
            />
          )}
          {activeTab === 'insights' && (
            <PrescriptionInsightsView
              clinic={clinic}
              patients={patients}
              appointments={appointments}
              onNavigateQueue={() => setActiveTab('queue')}
            />
          )}
          {activeTab === 'billing' && (
            <BillingView
              clinic={clinic}
              appointments={appointments}
              invoices={invoices}
            />
          )}
          {activeTab === 'plans' && (
            <PlansDeployView
              uid={uid}
              userEmail={userEmail}
              isPlatformAdmin={isPlatformAdmin}
              clinic={clinic}
              appointments={appointments}
              upgradeRequests={upgradeRequests}
              adminUpgradeRequests={adminUpgradeRequests}
            />
          )}
        </main>
      </div>
    </div>
  );
}
