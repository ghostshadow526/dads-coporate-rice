import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import type { OnboardingStatus } from '../hooks/useOnboardingStatus';

interface OnboardingStepStripProps {
  currentStep: 1 | 2 | 3 | 4;
  status: OnboardingStatus;
  rightText?: string;
  onBeforeNavigate?: () => void;
}

export default function OnboardingStepStrip({
  currentStep,
  status,
  rightText,
  onBeforeNavigate,
}: OnboardingStepStripProps) {
  const steps: Array<{
    step: 1 | 2 | 3 | 4;
    label: string;
    to: string;
    done: boolean;
    unlocked: boolean;
    activeClass: string;
  }> = [
    {
      step: 1,
      label: '1. Contract Form',
      to: '/contract?onboarding=true',
      done: status.hasContract,
      unlocked: status.hasPaidAccessFee,
      activeClass: 'bg-green-600 text-white font-bold',
    },
    {
      step: 2,
      label: '2. KYC Form',
      to: '/kyc?onboarding=true',
      done: status.hasKyc,
      unlocked: status.hasPaidAccessFee && status.hasContract,
      activeClass: 'bg-brand-orange text-white font-bold',
    },
    {
      step: 3,
      label: '3. JV Agreement',
      to: '/agreement',
      done: status.hasAgreement,
      unlocked: status.hasPaidAccessFee && status.hasContract && status.hasKyc,
      activeClass: 'bg-emerald-600 text-white font-bold',
    },
    {
      step: 4,
      label: '4. Certificate',
      to: '/certificate',
      done: status.hasCertificate,
      unlocked:
        status.hasPaidAccessFee &&
        status.hasContract &&
        status.hasKyc &&
        status.hasAgreement,
      activeClass: 'bg-amber-500 text-slate-950 font-black',
    },
  ];

  return (
    <div className="w-full max-w-5xl mb-4 bg-slate-800/80 border border-white/10 rounded-2xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
      <div className="flex items-center flex-wrap gap-2">
        {steps.map((s, idx) => {
          const isCurrent = s.step === currentStep;
          return (
            <React.Fragment key={s.step}>
              {isCurrent ? (
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl ${s.activeClass}`}>
                  {s.done && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {s.label}
                </span>
              ) : s.unlocked ? (
                <Link
                  to={s.to}
                  onClick={onBeforeNavigate}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 font-semibold transition-colors ${
                    s.done ? 'text-emerald-400' : 'text-slate-200'
                  }`}
                >
                  {s.done && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{s.label}</span>
                </Link>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/5 text-slate-500 font-semibold cursor-not-allowed opacity-70"
                  title="Complete the previous required step first"
                >
                  <Lock className="w-3 h-3" />
                  <span>{s.label}</span>
                </span>
              )}
              {idx < steps.length - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </div>
      {rightText && <span className="text-[11px] text-slate-400">{rightText}</span>}
    </div>
  );
}
