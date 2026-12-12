import React from 'react';
import { Link } from 'react-router-dom';
import { FirebaseUser } from '../firebase';
import { UserProfile } from '../types';
import { useOnboardingStatus } from '../hooks/useOnboardingStatus';
import { Lock, CheckCircle2, ArrowRight, ShieldAlert } from 'lucide-react';

interface InvestorDocumentGateProps {
  user: FirebaseUser;
  profile: UserProfile | null;
  requiredStep: 1 | 2 | 3 | 4;
  children: React.ReactNode;
}

const STEP_NAMES: Record<1 | 2 | 3 | 4, string> = {
  1: 'SBH Investment Contract Form',
  2: 'SBH KYC Verification Form',
  3: '6-Page Joint-Venture Farming Agreement',
  4: 'SBH Certificate of Investment',
};

export default function InvestorDocumentGate({
  user,
  profile,
  requiredStep,
  children,
}: InvestorDocumentGateProps) {
  const status = useOnboardingStatus(user, profile);

  if (status.loading) {
    return (
      <div className="flex items-center justify-center min-h-[420px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-600" />
      </div>
    );
  }

  const isAllowed =
    status.hasPaidAccessFee &&
    (requiredStep === 1 ||
      (requiredStep === 2 && status.hasContract) ||
      (requiredStep === 3 && status.hasContract && status.hasKyc) ||
      (requiredStep === 4 &&
        status.hasContract &&
        status.hasKyc &&
        status.hasAgreement));

  if (isAllowed) {
    return <>{children}</>;
  }

  const checklist = [
    {
      label: '₦5,000 Investment Access Fee',
      done: status.hasPaidAccessFee,
    },
    {
      label: 'Step 1: SBH Investment Contract Form',
      done: status.hasContract,
    },
    {
      label: 'Step 2: SBH KYC Verification Form',
      done: status.hasKyc,
    },
    {
      label: 'Step 3: 6-Page Joint-Venture Agreement',
      done: status.hasAgreement,
    },
    {
      label: 'Step 4: Certificate of Investment',
      done: status.hasCertificate,
    },
  ];

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 mb-2">
              <Lock className="w-3 h-3" /> Sequence Required
            </span>
            <h2 className="text-xl font-black text-gray-900">
              {STEP_NAMES[requiredStep]} is Locked
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              {!status.hasPaidAccessFee
                ? 'You must first pay the ₦5,000 Investment Access Fee before accessing investor onboarding documents.'
                : 'Salvage Biz-Hub onboarding documents must be completed strictly in sequence. Please complete your current required step first.'}
            </p>
          </div>
        </div>

        <div className="bg-gray-50 rounded-2xl border border-gray-200 p-4 space-y-2.5">
          {checklist.map((item) => (
            <div key={item.label} className="flex items-center justify-between text-sm">
              <span className={item.done ? 'font-semibold text-gray-900' : 'text-gray-600'}>
                {item.label}
              </span>
              {item.done ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Done
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-gray-500 bg-gray-200 px-2 py-0.5 rounded-full">
                  <Lock className="w-3 h-3" /> Pending
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to={status.nextUnlockedPath}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-green-700 hover:bg-green-800 text-white font-bold py-3.5 px-5 rounded-xl text-sm transition-all shadow-md"
          >
            <span>Continue to {status.nextStepLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/invest"
            className="inline-flex items-center justify-center bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold py-3.5 px-5 rounded-xl text-sm transition-colors"
          >
            Back to Invest
          </Link>
        </div>
      </div>
    </div>
  );
}
