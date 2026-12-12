import { useState, useEffect, useCallback } from 'react';
import { FirebaseUser, db, collection, query, where, getDocs } from '../firebase';
import { UserProfile } from '../types';

export interface OnboardingStatus {
  loading: boolean;
  hasPaidAccessFee: boolean;
  hasContract: boolean;
  hasKyc: boolean;
  hasAgreement: boolean;
  hasCertificate: boolean;
  allDocsCompleted: boolean;
  nextUnlockedPath: string;
  nextStepLabel: string;
  refresh: () => Promise<void>;
}

export function useOnboardingStatus(
  user: FirebaseUser | null,
  profile: UserProfile | null
): OnboardingStatus {
  const [loading, setLoading] = useState<boolean>(true);
  const [hasPaidAccessFee, setHasPaidAccessFee] = useState<boolean>(Boolean(profile?.isUpgraded));
  const [hasContract, setHasContract] = useState<boolean>(Boolean(profile?.contractCompleted));
  const [hasKyc, setHasKyc] = useState<boolean>(Boolean(profile?.kycCompleted));
  const [hasAgreement, setHasAgreement] = useState<boolean>(Boolean(profile?.agreementCompleted));
  const [hasCertificate, setHasCertificate] = useState<boolean>(Boolean(profile?.certificateCompleted));

  const refresh = useCallback(async () => {
    if (!user) {
      setHasPaidAccessFee(false);
      setHasContract(false);
      setHasKyc(false);
      setHasAgreement(false);
      setHasCertificate(false);
      setLoading(false);
      return;
    }

    try {
      const [accessSnap, contractSnap, kycSnap, agreementSnap, certSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'payments'),
            where('uid', '==', user.uid),
            where('purpose', '==', 'Investment Access Fee'),
            where('status', '==', 'success')
          )
        ),
        getDocs(query(collection(db, 'contractSubmissions'), where('uid', '==', user.uid))),
        getDocs(query(collection(db, 'kycSubmissions'), where('uid', '==', user.uid))),
        getDocs(query(collection(db, 'agreementSubmissions'), where('uid', '==', user.uid))),
        getDocs(query(collection(db, 'certificateSubmissions'), where('uid', '==', user.uid))),
      ]);

      setHasPaidAccessFee(!accessSnap.empty || Boolean(profile?.isUpgraded));
      setHasContract(!contractSnap.empty || Boolean(profile?.contractCompleted));
      setHasKyc(!kycSnap.empty || Boolean(profile?.kycCompleted));
      setHasAgreement(!agreementSnap.empty || Boolean(profile?.agreementCompleted));
      setHasCertificate(!certSnap.empty || Boolean(profile?.certificateCompleted));
    } catch (error) {
      console.error('Error checking onboarding document status:', error);
      // Fall back safely to profile flags
      setHasPaidAccessFee(Boolean(profile?.isUpgraded));
      setHasContract(Boolean(profile?.contractCompleted));
      setHasKyc(Boolean(profile?.kycCompleted));
      setHasAgreement(Boolean(profile?.agreementCompleted));
      setHasCertificate(Boolean(profile?.certificateCompleted));
    } finally {
      setLoading(false);
    }
  }, [
    user?.uid,
    profile?.isUpgraded,
    profile?.contractCompleted,
    profile?.kycCompleted,
    profile?.agreementCompleted,
    profile?.certificateCompleted,
  ]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const allDocsCompleted =
    hasPaidAccessFee && hasContract && hasKyc && hasAgreement && hasCertificate;

  let nextUnlockedPath = '/invest';
  let nextStepLabel = 'Pay ₦5,000 Investment Access Fee';

  if (hasPaidAccessFee) {
    if (!hasContract) {
      nextUnlockedPath = '/contract?onboarding=true';
      nextStepLabel = 'Step 1: SBH Contract Form';
    } else if (!hasKyc) {
      nextUnlockedPath = '/kyc?onboarding=true';
      nextStepLabel = 'Step 2: SBH KYC Form';
    } else if (!hasAgreement) {
      nextUnlockedPath = '/agreement';
      nextStepLabel = 'Step 3: Joint-Venture Agreement';
    } else if (!hasCertificate) {
      nextUnlockedPath = '/certificate';
      nextStepLabel = 'Step 4: Certificate of Investment';
    } else {
      nextUnlockedPath = '/invest';
      nextStepLabel = 'Select Investment Package';
    }
  }

  return {
    loading,
    hasPaidAccessFee,
    hasContract,
    hasKyc,
    hasAgreement,
    hasCertificate,
    allDocsCompleted,
    nextUnlockedPath,
    nextStepLabel,
    refresh,
  };
}
