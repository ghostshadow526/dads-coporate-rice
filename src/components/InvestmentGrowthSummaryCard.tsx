import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Sparkles,
  RefreshCw,
  TrendingUp,
  CalendarClock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { auth } from '../firebase';
import { Investment } from '../types';
import { computePortfolioMetrics } from '../utils/investmentMetrics';

interface AiSummaryPayload {
  headline: string;
  executiveSummary: string;
  growthBreakdown: string;
  maturityOutlook: string;
  nextMilestoneLabel: string;
  actionItems: string[];
}

interface InvestmentGrowthSummaryCardProps {
  investments: Investment[];
  walletBalance: number;
  cooperativeActive: boolean;
  onboardingCompleted: boolean;
}

export default function InvestmentGrowthSummaryCard({
  investments,
  walletBalance,
  cooperativeActive,
  onboardingCompleted,
}: InvestmentGrowthSummaryCardProps) {
  const [summary, setSummary] = useState<AiSummaryPayload | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastFetchedSignatureRef = useRef<string | null>(null);

  const metrics = useMemo(() => computePortfolioMetrics(investments), [investments]);

  const portfolioSignature = useMemo(() => {
    const invKey = investments
      .map((inv) => `${inv.id || ''}:${inv.plan}:${inv.slots}:${inv.amount}:${inv.status}`)
      .join('|');
    return `${invKey}::w=${Math.round(walletBalance)}::c=${cooperativeActive ? 1 : 0}::o=${onboardingCompleted ? 1 : 0}`;
  }, [investments, walletBalance, cooperativeActive, onboardingCompleted]);

  const fetchSummary = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    setLoading(true);
    setError(null);

    try {
      const idToken = await currentUser.getIdToken();
      const serializedInvestments = investments.map((inv) => ({
        id: inv.id,
        plan: inv.plan,
        slots: inv.slots,
        amount: inv.amount,
        status: inv.status,
        createdAt:
          inv.createdAt && typeof inv.createdAt.toDate === 'function'
            ? inv.createdAt.toDate().toISOString()
            : typeof inv.createdAt === 'string'
              ? inv.createdAt
              : new Date().toISOString(),
      }));

      const response = await fetch('/api/ai/investment-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          investments: serializedInvestments,
          walletBalance,
          cooperativeActive,
          onboardingCompleted,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || 'Unable to generate AI investment summary right now.');
      }

      if (!data?.summary) {
        throw new Error('Unexpected response format from AI summary service.');
      }

      setSummary(data.summary as AiSummaryPayload);
      setGeneratedAt(data.generatedAt || new Date().toISOString());
      lastFetchedSignatureRef.current = portfolioSignature;
    } catch (err: any) {
      setError(err?.message || 'Unable to generate AI investment summary.');
    } finally {
      setLoading(false);
    }
  }, [investments, walletBalance, cooperativeActive, onboardingCompleted, portfolioSignature]);

  useEffect(() => {
    if (investments.length > 0 && lastFetchedSignatureRef.current !== portfolioSignature && !loading) {
      fetchSummary();
    }
  }, [investments.length, portfolioSignature, loading, fetchSummary]);

  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-green-50/70 via-white to-orange-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-green-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-sm font-bold text-gray-900">
                AI Investment Growth &amp; Maturity Summary
              </h2>
              {summary?.nextMilestoneLabel && (
                <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-green-100 text-green-800">
                  {summary.nextMilestoneLabel}
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Live portfolio projection (38% ROI per 6-month cycle) with AI-generated growth insights
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchSummary}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-green-700 text-white hover:bg-green-800 transition-colors disabled:opacity-60 shrink-0 shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Summarizing...' : summary ? 'Refresh AI Summary' : 'Generate AI Summary'}</span>
        </button>
      </div>

      <div className="p-5 space-y-5">
        {/* Deterministic Growth & Maturity KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
              Active Principal
            </p>
            <p className="text-base font-bold text-gray-900 mt-1">
              NGN {metrics.totalPrincipal.toLocaleString()}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {metrics.totalSlots} {metrics.totalSlots === 1 ? 'Slot' : 'Slots'} across {metrics.totalInvestments}{' '}
              {metrics.totalInvestments === 1 ? 'Plan' : 'Plans'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
              Est. Accrued Growth
            </p>
            <p className="text-base font-bold text-emerald-900 mt-1">
              +NGN {metrics.estimatedAccruedRoi.toLocaleString()}
            </p>
            <p className="text-[11px] text-emerald-700 mt-0.5">
              38% per 6-month cycle ({metrics.overallProgressPct}% elapsed)
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-orange-50/60 border border-orange-100">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-700">
              Next 6-Mo Payout
            </p>
            <p className="text-base font-bold text-gray-900 mt-1">
              {metrics.nextSixMonthPayoutEstimate > 0
                ? `NGN ${metrics.nextSixMonthPayoutEstimate.toLocaleString()}`
                : 'No upcoming payout'}
            </p>
            <p className="text-[11px] text-gray-600 mt-0.5">
              {metrics.nextMilestoneDateIso
                ? format(new Date(metrics.nextMilestoneDateIso), 'MMM d, yyyy')
                : 'Start an investment to schedule'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-green-50 border border-green-100">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">
              Projected Final Maturity
            </p>
            <p className="text-base font-bold text-green-900 mt-1">
              NGN {metrics.projectedFinalMaturityValue.toLocaleString()}
            </p>
            <p className="text-[11px] text-green-700 mt-0.5">
              {metrics.finalMaturityDateIso
                ? `Full maturity by ${format(new Date(metrics.finalMaturityDateIso), 'MMM d, yyyy')}`
                : `Includes +${metrics.roiRatePerSixMonthsPct}% / 6mo projected ROI`}
            </p>
          </div>
        </div>

        {/* AI Narrative Section */}
        {loading && !summary && (
          <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/60 space-y-2.5 animate-pulse">
            <div className="h-4 w-2/5 bg-gray-200 rounded" />
            <div className="h-3 w-full bg-gray-200 rounded" />
            <div className="h-3 w-4/5 bg-gray-200 rounded" />
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-red-900">AI Summary Unavailable</p>
                <p className="text-xs text-red-700 mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchSummary}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors shrink-0"
            >
              Try Again
            </button>
          </div>
        )}

        {summary && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <h3 className="text-sm font-bold text-gray-900">{summary.headline}</h3>
              <p className="text-xs text-gray-700 leading-relaxed mt-1.5">
                {summary.executiveSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-gray-100 bg-white">
                <div className="flex items-center gap-2 mb-1.5">
                  <TrendingUp className="w-4 h-4 text-green-700" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-900">
                    Growth Breakdown
                  </h4>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {summary.growthBreakdown}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-gray-100 bg-white">
                <div className="flex items-center gap-2 mb-1.5">
                  <CalendarClock className="w-4 h-4 text-brand-orange" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-900">
                    Maturity Outlook
                  </h4>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {summary.maturityOutlook}
                </p>
              </div>
            </div>

            {summary.actionItems && summary.actionItems.length > 0 && (
              <div className="p-4 rounded-xl bg-green-50/60 border border-green-100">
                <h4 className="text-xs font-bold uppercase tracking-wide text-green-900 mb-2">
                  Recommended Next Steps
                </h4>
                <ul className="space-y-1.5">
                  {summary.actionItems.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-green-900">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-700 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {!summary && !loading && !error && (
          <div className="p-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-gray-600">
              {investments.length === 0
                ? 'You have no active investment slots yet. Generate an AI readiness summary or open your first rice farming slot.'
                : 'Click "Generate AI Summary" for a personalized breakdown of your growth and upcoming maturity dates.'}
            </p>
            <Link
              to="/invest"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-green-700 hover:text-green-800 shrink-0"
            >
              <span>Explore Plans</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Per-Investment Maturity Timeline */}
        {metrics.schedules.length > 0 && (
          <div className="pt-2 border-t border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-800">
                Maturity Timeline by Plan
              </h4>
              {generatedAt && (
                <span className="inline-flex items-center gap-1 text-[10px] text-gray-400">
                  <Clock className="w-3 h-3" />
                  Updated {format(new Date(generatedAt), 'MMM d, h:mm a')}
                </span>
              )}
            </div>

            <div className="space-y-3">
              {metrics.schedules.map((schedule) => (
                <div
                  key={schedule.id}
                  className="p-3.5 rounded-xl border border-gray-100 bg-gray-50/60 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">{schedule.plan}</span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            schedule.status === 'completed'
                              ? 'bg-green-100 text-green-800'
                              : schedule.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {schedule.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {schedule.slots} {schedule.slots === 1 ? 'Slot' : 'Slots'} • Principal NGN{' '}
                        {schedule.principal.toLocaleString()} • Started{' '}
                        {format(new Date(schedule.startDateIso), 'MMM d, yyyy')}
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-xs font-bold text-green-800">
                        Maturity Value: NGN {schedule.projectedTotalPayout.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {schedule.isMatured
                          ? `Matured ${format(new Date(schedule.finalMaturityDateIso), 'MMM d, yyyy')}`
                          : `Next 6-mo payout: ${format(new Date(schedule.nextMilestoneDateIso), 'MMM d, yyyy')} • Final: ${format(new Date(schedule.finalMaturityDateIso), 'MMM d, yyyy')}`}
                      </p>
                    </div>
                  </div>

                  <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-700 rounded-full transition-all duration-500"
                      style={{ width: `${schedule.progressPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-gray-500">
                    <span>{schedule.progressPct}% maturity progress</span>
                    <span>
                      Est. accrued ROI: +NGN {schedule.estimatedAccruedRoi.toLocaleString()} / +NGN{' '}
                      {schedule.totalProjectedRoi.toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
