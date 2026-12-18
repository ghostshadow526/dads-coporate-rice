export interface RawInvestmentInput {
  id?: string;
  plan?: string;
  slots?: number;
  amount?: number;
  status?: string;
  createdAt?: unknown;
}

export interface ComputedInvestmentSchedule {
  id: string;
  plan: string;
  slots: number;
  principal: number;
  status: 'pending' | 'active' | 'completed';
  tenureMonths: number;
  cyclesCount: number;
  startDateIso: string;
  partialMaturityDateIso: string;
  nextMilestoneDateIso: string;
  finalMaturityDateIso: string;
  roiPerSixMonths: number;
  totalProjectedRoi: number;
  projectedTotalPayout: number;
  estimatedAccruedRoi: number;
  progressPct: number;
  daysUntilNextMilestone: number;
  daysUntilFinalMaturity: number;
  isMatured: boolean;
}

export interface PortfolioMetricsSummary {
  totalInvestments: number;
  activeCount: number;
  completedCount: number;
  pendingCount: number;
  totalSlots: number;
  totalPrincipal: number;
  estimatedAccruedRoi: number;
  totalProjectedRoi: number;
  projectedFinalMaturityValue: number;
  nextSixMonthPayoutEstimate: number;
  nextMilestoneDateIso: string | null;
  finalMaturityDateIso: string | null;
  overallProgressPct: number;
  roiRatePerSixMonthsPct: number;
  schedules: ComputedInvestmentSchedule[];
}

export const ROI_RATE_PER_SIX_MONTHS = 0.38;

export function parseDateInput(value: unknown, fallback = new Date()): Date {
  if (!value) return fallback;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      if (!Number.isNaN(d.getTime())) return d;
    }
    const secs = typeof maybeTs.seconds === 'number' ? maybeTs.seconds : maybeTs._seconds;
    if (typeof secs === 'number') {
      const d = new Date(secs * 1000);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return fallback;
}

export function parseTenureMonths(plan?: string): number {
  if (!plan) return 12;
  const match = plan.match(/(\d+)\s*(?:months?|mos?|mo\b)/i);
  if (match) {
    const parsed = parseInt(match[1], 10);
    if (parsed >= 6 && parsed <= 60) return parsed;
  }
  const lower = plan.toLowerCase();
  if (lower.includes('elite')) return 24;
  if (lower.includes('premium')) return 18;
  return 12;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const targetMonth = result.getMonth() + months;
  result.setMonth(targetMonth);
  return result;
}

export function computePortfolioMetrics(
  investments: RawInvestmentInput[],
  referenceDate = new Date()
): PortfolioMetricsSummary {
  const nowMs = referenceDate.getTime();
  const msPerDay = 1000 * 60 * 60 * 24;

  const schedules: ComputedInvestmentSchedule[] = investments.map((inv, index) => {
    const principal = Math.max(0, Number(inv.amount) || 0);
    const slots = Math.max(0, Number(inv.slots) || 0);
    const plan = (inv.plan || 'Standard Plan (12 Months)').trim();
    const rawStatus = (inv.status || 'active').toLowerCase();
    const status: 'pending' | 'active' | 'completed' =
      rawStatus === 'completed' ? 'completed' : rawStatus === 'pending' ? 'pending' : 'active';

    const tenureMonths = parseTenureMonths(plan);
    const cyclesCount = Math.max(1, Math.round(tenureMonths / 6));
    const startDate = parseDateInput(inv.createdAt, referenceDate);
    const partialMaturityDate = addMonths(startDate, 6);
    const finalMaturityDate = addMonths(startDate, tenureMonths);

    const roiPerSixMonths = Math.round(principal * ROI_RATE_PER_SIX_MONTHS);
    const totalProjectedRoi = roiPerSixMonths * cyclesCount;
    const projectedTotalPayout = principal + totalProjectedRoi;

    const totalMs = Math.max(msPerDay, finalMaturityDate.getTime() - startDate.getTime());
    const elapsedMs = Math.max(0, nowMs - startDate.getTime());

    const rawProgress = status === 'completed' ? 100 : (elapsedMs / totalMs) * 100;
    const progressPct = Math.round(Math.min(100, Math.max(0, rawProgress)) * 10) / 10;

    const isMatured = status === 'completed' || nowMs >= finalMaturityDate.getTime();

    // Determine next 6-month cycle milestone that hasn't passed yet
    let nextMilestoneDate = finalMaturityDate;
    if (!isMatured) {
      for (let cycle = 1; cycle <= cyclesCount; cycle++) {
        const candidate = addMonths(startDate, cycle * 6);
        if (candidate.getTime() > nowMs) {
          nextMilestoneDate = candidate;
          break;
        }
      }
    }

    const estimatedAccruedRoi =
      status === 'pending'
        ? 0
        : status === 'completed' || isMatured
          ? totalProjectedRoi
          : Math.round(totalProjectedRoi * Math.min(1, elapsedMs / totalMs));

    const daysUntilNextMilestone = Math.max(
      0,
      Math.ceil((nextMilestoneDate.getTime() - nowMs) / msPerDay)
    );
    const daysUntilFinalMaturity = Math.max(
      0,
      Math.ceil((finalMaturityDate.getTime() - nowMs) / msPerDay)
    );

    return {
      id: inv.id || `inv_${index + 1}`,
      plan,
      slots,
      principal,
      status,
      tenureMonths,
      cyclesCount,
      startDateIso: startDate.toISOString(),
      partialMaturityDateIso: partialMaturityDate.toISOString(),
      nextMilestoneDateIso: nextMilestoneDate.toISOString(),
      finalMaturityDateIso: finalMaturityDate.toISOString(),
      roiPerSixMonths,
      totalProjectedRoi,
      projectedTotalPayout,
      estimatedAccruedRoi,
      progressPct,
      daysUntilNextMilestone,
      daysUntilFinalMaturity,
      isMatured,
    };
  });

  const totalPrincipal = schedules.reduce((sum, s) => sum + s.principal, 0);
  const totalSlots = schedules.reduce((sum, s) => sum + s.slots, 0);
  const estimatedAccruedRoi = schedules.reduce((sum, s) => sum + s.estimatedAccruedRoi, 0);
  const totalProjectedRoi = schedules.reduce((sum, s) => sum + s.totalProjectedRoi, 0);
  const projectedFinalMaturityValue = schedules.reduce((sum, s) => sum + s.projectedTotalPayout, 0);

  const activeCount = schedules.filter((s) => s.status === 'active').length;
  const completedCount = schedules.filter((s) => s.status === 'completed').length;
  const pendingCount = schedules.filter((s) => s.status === 'pending').length;

  const upcomingSchedules = schedules
    .filter((s) => !s.isMatured && s.status !== 'pending')
    .sort((a, b) => a.daysUntilNextMilestone - b.daysUntilNextMilestone);

  const nextSchedule = upcomingSchedules[0] || schedules[0] || null;
  const nextMilestoneDateIso = nextSchedule ? nextSchedule.nextMilestoneDateIso : null;

  // Sum payouts due at the nearest milestone window (within same day if multiple)
  const nextSixMonthPayoutEstimate = nextSchedule
    ? upcomingSchedules
        .filter((s) => Math.abs(s.daysUntilNextMilestone - nextSchedule.daysUntilNextMilestone) <= 3)
        .reduce((sum, s) => {
          const isFinalCycle =
            s.nextMilestoneDateIso === s.finalMaturityDateIso;
          return sum + s.roiPerSixMonths + (isFinalCycle ? s.principal : 0);
        }, 0)
    : 0;

  const latestFinal = schedules
    .slice()
    .sort(
      (a, b) =>
        new Date(b.finalMaturityDateIso).getTime() - new Date(a.finalMaturityDateIso).getTime()
    )[0];

  const overallProgressPct =
    totalPrincipal > 0
      ? Math.round(
          (schedules.reduce((sum, s) => sum + s.progressPct * s.principal, 0) / totalPrincipal) *
            10
        ) / 10
      : 0;

  return {
    totalInvestments: schedules.length,
    activeCount,
    completedCount,
    pendingCount,
    totalSlots,
    totalPrincipal,
    estimatedAccruedRoi,
    totalProjectedRoi,
    projectedFinalMaturityValue,
    nextSixMonthPayoutEstimate,
    nextMilestoneDateIso,
    finalMaturityDateIso: latestFinal ? latestFinal.finalMaturityDateIso : null,
    overallProgressPct,
    roiRatePerSixMonthsPct: Math.round(ROI_RATE_PER_SIX_MONTHS * 100),
    schedules,
  };
}
