import { useState, type FormEvent } from 'react';
import { ArrowRight, Building2, LogOut } from 'lucide-react';
import { createClinicWorkspace } from '../lib/clinicService';

interface ClinicOnboardingProps {
  uid: string;
  userEmail: string | null;
  onCreated: (clinicId: string) => void;
  onSignOut: () => Promise<void>;
}

export function ClinicOnboarding({
  uid,
  userEmail,
  onCreated,
  onSignOut,
}: ClinicOnboardingProps) {
  const [name, setName] = useState('Aarogya Family Clinic');
  const [specialty, setSpecialty] = useState('General Medicine & OPD');
  const [city, setCity] = useState('Pune');
  const [fee, setFee] = useState('500');
  const [dailyTarget, setDailyTarget] = useState('1000');
  const [upiId, setUpiId] = useState('clinicflow@upi');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent, seedSampleDay: boolean) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const clinicId = await createClinicWorkspace(uid, {
        name,
        specialty,
        city,
        consultationFeeInr: Number(fee) || 500,
        dailyRevenueTargetInr: Number(dailyTarget) || 1000,
        upiId,
        seedSampleDay,
      });
      onCreated(clinicId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create clinic workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-6">
      <div className="max-w-xl w-full mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-lg font-bold text-slate-900">ClinicFlow</div>
              <div className="text-xs text-slate-500">{userEmail || 'Verified Account'}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e, true)}
          className="bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-5"
        >
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 mb-1.5">
              Set up your clinic workspace
            </h1>
            <p className="text-sm text-slate-600">
              Starts on Starter Free (₹0/mo, up to 25 daily tokens). Upgrade anytime to Clinic Pro.
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="clinic-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Clinic Name
              </label>
              <input
                id="clinic-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="clinic-specialty" className="block text-xs font-medium text-slate-700 mb-1.5">
                Specialty
              </label>
              <input
                id="clinic-specialty"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="clinic-city" className="block text-xs font-medium text-slate-700 mb-1.5">
                City
              </label>
              <input
                id="clinic-city"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="clinic-fee" className="block text-xs font-medium text-slate-700 mb-1.5">
                Standard OPD Fee (₹)
              </label>
              <input
                id="clinic-fee"
                type="number"
                min={0}
                max={100000}
                required
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="clinic-target" className="block text-xs font-medium text-slate-700 mb-1.5">
                Daily Revenue Goal (₹)
              </label>
              <input
                id="clinic-target"
                type="number"
                min={0}
                max={1000000}
                required
                value={dailyTarget}
                onChange={(e) => setDailyTarget(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="clinic-upi" className="block text-xs font-medium text-slate-700 mb-1.5">
                Clinic UPI VPA (Optional)
              </label>
              <input
                id="clinic-upi"
                type="text"
                maxLength={80}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourclinic@okicici"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {submitting ? 'Creating Workspace...' : 'Create & Load Sample OPD Day'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={(e) => void handleSubmit(e, false)}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              Start Empty
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
