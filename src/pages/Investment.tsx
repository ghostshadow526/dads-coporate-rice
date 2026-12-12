import { useState, useEffect, useRef } from 'react';
import { FirebaseUser, db, collection, addDoc, Timestamp, query, where, getDocs, doc, updateDoc } from '../firebase';
import { UserProfile, Investment as InvestmentType, PaymentRecord } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { TrendingUp, CheckCircle, ArrowRight, ShieldCheck, DollarSign, Info, FileText, UserCheck, FileSignature, Award } from 'lucide-react';
import { sendCompanyNotification } from '../services/notificationService';
import { toast } from 'sonner';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ensureWalletBalanceOrPay } from '../services/walletGuard';

interface InvestmentProps {
  user: FirebaseUser;
  profile: UserProfile | null;
}

export default function Investment({ user, profile }: InvestmentProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [slots, setSlots] = useState(1);
  const [plan, setPlan] = useState('Standard Plan');
  const [hasPaidAccessFee, setHasPaidAccessFee] = useState(false);
  const [hasContract, setHasContract] = useState(false);
  const [hasKyc, setHasKyc] = useState(false);
  const [hasAgreement, setHasAgreement] = useState(false);
  const [hasCertificate, setHasCertificate] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const autoPayTriggeredRef = useRef(false);
  const navigate = useNavigate();

  const REGISTRATION_FEE = 5000;
  const SLOT_PRICE = 10000;

  useEffect(() => {
    const checkAccess = async () => {
      if (!user) return;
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

        const paid = !accessSnap.empty || Boolean(profile?.isUpgraded);
        const contractDone = !contractSnap.empty || Boolean(profile?.contractCompleted);
        const kycDone = !kycSnap.empty || Boolean(profile?.kycCompleted);
        const agreementDone = !agreementSnap.empty || Boolean(profile?.agreementCompleted);
        const certDone = !certSnap.empty || Boolean(profile?.certificateCompleted);

        setHasPaidAccessFee(paid);
        setHasContract(contractDone);
        setHasKyc(kycDone);
        setHasAgreement(agreementDone);
        setHasCertificate(certDone);

        if (paid) {
          if (contractDone && kycDone && agreementDone && certDone) {
            setStep(2);
          } else {
            setStep(1);
          }
        }
      } catch (error) {
        console.error('Error checking access:', error);
      } finally {
        setLoading(false);
      }
    };
    checkAccess();
  }, [user, profile?.contractCompleted, profile?.kycCompleted, profile?.agreementCompleted, profile?.certificateCompleted]);

  // If user returned from Korapay wallet funding to complete the 5k fee
  useEffect(() => {
    if (
      !loading &&
      !hasPaidAccessFee &&
      searchParams.get('completeAccessFee') === '1' &&
      !autoPayTriggeredRef.current &&
      typeof profile?.walletBalance === 'number' &&
      profile.walletBalance >= REGISTRATION_FEE
    ) {
      autoPayTriggeredRef.current = true;
      setSearchParams({}, { replace: true });
      handlePayRegistration();
    }
  }, [loading, hasPaidAccessFee, searchParams, profile?.walletBalance]);

  const handlePayRegistration = async () => {
    setProcessing(true);
    try {
      const currentBalance = typeof profile?.walletBalance === 'number' ? profile.walletBalance : 0;

      // If wallet already has funds, use it directly.
      if (currentBalance >= REGISTRATION_FEE) {
        await addDoc(collection(db, 'payments'), {
          uid: user.uid,
          amount: REGISTRATION_FEE,
          purpose: 'Investment Access Fee',
          status: 'success',
          createdAt: Timestamp.now(),
        } as Omit<PaymentRecord, 'id'>);

        await updateDoc(doc(db, 'users', user.uid), {
          walletBalance: currentBalance - REGISTRATION_FEE,
          isUpgraded: true,
        });

        sessionStorage.removeItem('postPaymentRedirect');
        toast.success('₦5,000 fee paid! Opening Form 1: SBH Investment Contract Form...');
        navigate('/contract?onboarding=true');
        return;
      }

      // Otherwise redirect to pay (wallet funding) and return here to finish unlocking.
      sessionStorage.setItem('postPaymentRedirect', '/invest?completeAccessFee=1');
      await ensureWalletBalanceOrPay({
        profile,
        requiredAmount: REGISTRATION_FEE,
        uid: user.uid,
        metadata: {
          email: user.email || profile?.email || '',
          displayName: profile?.displayName || user.displayName || 'Customer',
        },
        description: 'You need to fund your wallet to pay the ₦5,000 form & access fee.',
      });
    } catch (error) {
      console.error('Payment error:', error);
      toast.error('Payment failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  const [formData, setFormData] = useState({
    fullName: profile?.displayName || '',
    address: '',
    phone: profile?.phoneNumber || '',
    nextOfKin: '',
    nextOfKinPhone: '',
    relationship: '',
    bankName: '',
    accountNumber: '',
    accountName: '',
  });

  const handleInvest = async () => {
    const totalAmount = slots * SLOT_PRICE;
    const canContinue = await ensureWalletBalanceOrPay({
      profile,
      requiredAmount: totalAmount,
      uid: user.uid,
      metadata: {
        email: user.email || profile?.email || '',
        displayName: profile?.displayName || user.displayName || formData.fullName || 'Customer',
      },
      description: 'Please fund your wallet to continue with this investment.',
    });
    if (!canContinue) return;

    setProcessing(true);
    try {
      const investmentData: Omit<InvestmentType, 'id'> = {
        uid: user.uid,
        plan,
        slots,
        amount: totalAmount,
        ...formData,
        createdAt: Timestamp.now(),
        status: 'active',
      };

      await addDoc(collection(db, 'investments'), investmentData);

      // Deduct from wallet
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        walletBalance: (profile?.walletBalance || 0) - totalAmount,
      });

      await sendCompanyNotification(
        'investment',
        `${profile?.displayName || user.email} has invested NGN ${totalAmount.toLocaleString()} in the ${plan}.`
      );

      toast.success('Investment Successful!', {
        description: 'Your investment has been recorded.',
      });

      setStep(3);
    } catch (error) {
      console.error('Investment error:', error);
      toast.error('Investment failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <>
      <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-lg font-bold text-gray-900 mb-0.5 tracking-tight uppercase">Invest in salvagebizhub Rice</h1>
        <p className="text-gray-500 text-[11px]">Secure your future by investing in sustainable agriculture.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Progress Bar */}
        <div className="bg-gray-50 px-4 py-2 border-b border-gray-100 flex justify-between items-center">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center space-x-2">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                step >= i ? 'bg-green-700 text-white' : 'bg-gray-200 text-gray-500'
              }`}>
                {step > i ? <CheckCircle className="w-4 h-4" /> : i}
              </div>
              <span className={`text-[10px] font-bold uppercase tracking-wider ${
                step >= i ? 'text-green-700' : 'text-gray-400'
              }`}>
                {i === 1 ? 'Access' : i === 2 ? 'Invest' : 'Complete'}
              </span>
              {i < 3 && <div className="w-10 h-px bg-gray-200 hidden sm:block"></div>}
            </div>
          ))}
        </div>

        <div className="p-5 md:p-6">
          <AnimatePresence mode="wait">
            {step === 1 && !hasPaidAccessFee && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <div className="bg-blue-50 p-6 rounded-2xl flex items-start space-x-4 border border-blue-100">
                  <Info className="w-6 h-6 text-blue-600 mt-1" />
                  <div>
                    <h3 className="font-bold text-blue-900 mb-1 uppercase">Investment Access & Form Fee</h3>
                    <p className="text-blue-800 text-sm">
                      To access our investment opportunities, a one-time fee of <strong>NGN 5,000</strong> is required. Once paid, you will complete: <strong>1. Contract Form</strong>, <strong>2. KYC Form</strong>, <strong>3. Joint-Venture Agreement</strong>, and <strong>4. Certificate of Investment</strong>.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-xl font-bold text-gray-900 uppercase">Why invest with us?</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      'Guaranteed returns on investment.',
                      'Transparent management of funds.',
                      'Support local farmers and communities.',
                      'Secure digital tracking of your assets.',
                    ].map((item) => (
                      <div key={item} className="flex items-center space-x-3 text-gray-600 text-sm">
                        <ShieldCheck className="w-5 h-5 text-green-600" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <motion.button
                  onClick={handlePayRegistration}
                  disabled={processing}
                  whileHover={{ 
                    borderTopLeftRadius: "2rem",
                    borderBottomRightRadius: "2rem",
                    scale: 1.02
                  }}
                  transition={{ type: "spring", stiffness: 400, damping: 10 }}
                  className="w-full bg-green-700 text-white py-4 rounded-xl font-bold text-lg hover:bg-green-800 transition-all shadow-lg hover:shadow-xl flex items-center justify-center space-x-2 disabled:opacity-50"
                >
                  {processing ? 'Processing...' : `Pay NGN ${REGISTRATION_FEE.toLocaleString()} to Unlock`}
                  {!processing && <ArrowRight className="w-5 h-5" />}
                </motion.button>
              </motion.div>
            )}

            {step === 1 && hasPaidAccessFee && (
              <motion.div
                key="step1-forms"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="bg-green-50 p-6 rounded-2xl flex items-start space-x-4 border border-green-200">
                  <CheckCircle className="w-6 h-6 text-green-700 mt-1 shrink-0" />
                  <div>
                    <h3 className="font-bold text-green-900 mb-1 uppercase">₦5,000 Fee Paid — Complete Required Documents</h3>
                    <p className="text-green-800 text-sm">
                      Complete your four official Salvage Biz-Hub documents in sequence before selecting your investment slots: <strong>1. Contract Form</strong> → <strong>2. KYC Form</strong> → <strong>3. Joint-Venture Agreement</strong> → <strong>4. Certificate of Investment</strong>.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Form 1: Contract Form */}
                  <div className={`p-4 rounded-2xl border-2 transition-all flex flex-col ${hasContract ? 'bg-green-50/60 border-green-300' : 'bg-white border-green-600 shadow-md'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-green-700 text-white">
                        Step 1
                      </span>
                      {hasContract && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700">
                          <CheckCircle className="w-4 h-4" /> Done
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="w-5 h-5 text-green-700 shrink-0" />
                      <h4 className="font-bold text-gray-900 text-sm">Contract Form</h4>
                    </div>
                    <p className="text-xs text-gray-600 mb-4 flex-grow">
                      Official Salvage Biz-Hub Rice Farming Investment (EOP) Contract.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/contract?onboarding=true')}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                        hasContract
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : 'bg-green-700 text-white hover:bg-green-800 shadow-md'
                      }`}
                    >
                      <span>{hasContract ? 'Review' : 'Fill Form 1'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Form 2: KYC Form */}
                  <div className={`p-4 rounded-2xl border-2 transition-all flex flex-col ${hasKyc ? 'bg-green-50/60 border-green-300' : hasContract ? 'bg-white border-brand-orange shadow-md' : 'bg-gray-50 border-gray-200'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${hasContract ? 'bg-brand-orange text-white' : 'bg-gray-300 text-gray-700'}`}>
                        Step 2
                      </span>
                      {hasKyc && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700">
                          <CheckCircle className="w-4 h-4" /> Done
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <UserCheck className="w-5 h-5 text-brand-orange shrink-0" />
                      <h4 className="font-bold text-gray-900 text-sm">KYC Form</h4>
                    </div>
                    <p className="text-xs text-gray-600 mb-4 flex-grow">
                      Compliance KYC document. Pops up Agreement upon submit.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/kyc?onboarding=true')}
                      disabled={!hasContract}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                        hasKyc
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : hasContract
                            ? 'bg-brand-orange text-white hover:bg-brand-orange/90 shadow-md'
                            : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      <span>{!hasContract ? 'Locked' : hasKyc ? 'Review' : 'Fill KYC'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Form 3: Joint-Venture Agreement */}
                  <div className={`p-4 rounded-2xl border-2 transition-all flex flex-col ${hasAgreement ? 'bg-green-50/60 border-green-300' : hasKyc ? 'bg-white border-emerald-600 shadow-md' : 'bg-gray-50 border-gray-200'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${hasKyc ? 'bg-emerald-700 text-white' : 'bg-gray-300 text-gray-700'}`}>
                        Step 3
                      </span>
                      {hasAgreement && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700">
                          <CheckCircle className="w-4 h-4" /> Signed
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <FileSignature className="w-5 h-5 text-emerald-700 shrink-0" />
                      <h4 className="font-bold text-gray-900 text-sm">JV Agreement</h4>
                    </div>
                    <p className="text-xs text-gray-600 mb-4 flex-grow">
                      6-page Joint-Venture Farming Agreement. Pops up Certificate on submit.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/agreement')}
                      disabled={!hasKyc}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                        hasAgreement
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : hasKyc
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800 shadow-md'
                            : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      <span>{!hasKyc ? 'Locked' : hasAgreement ? 'Review' : 'Sign Agreement'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Form 4: Certificate of Investment */}
                  <div className={`p-4 rounded-2xl border-2 transition-all flex flex-col ${hasCertificate ? 'bg-green-50/60 border-green-300' : hasAgreement ? 'bg-white border-amber-500 shadow-md' : 'bg-gray-50 border-gray-200'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${hasAgreement ? 'bg-amber-600 text-white' : 'bg-gray-300 text-gray-700'}`}>
                        Step 4 (Last)
                      </span>
                      {hasCertificate && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700">
                          <CheckCircle className="w-4 h-4" /> Issued
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <Award className="w-5 h-5 text-amber-600 shrink-0" />
                      <h4 className="font-bold text-gray-900 text-sm">Certificate</h4>
                    </div>
                    <p className="text-xs text-gray-600 mb-4 flex-grow">
                      Final SBH Certificate of Investment to complete onboarding.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/certificate')}
                      disabled={!hasAgreement}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                        hasCertificate
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : hasAgreement
                            ? 'bg-amber-600 text-white hover:bg-amber-700 shadow-md'
                            : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      <span>{!hasAgreement ? 'Locked' : hasCertificate ? 'Review' : 'Complete Certificate'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-6">
                    <h3 className="text-xl font-bold text-gray-900 uppercase">Personal Details</h3>
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Full Name</label>
                        <input
                          type="text"
                          value={formData.fullName}
                          onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          placeholder="John Doe"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Residential Address</label>
                        <input
                          type="text"
                          value={formData.address}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          placeholder="123 Main St, Abuja"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Phone</label>
                          <input
                            type="text"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Relationship</label>
                          <input
                            type="text"
                            value={formData.relationship}
                            onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                            placeholder="Spouse, Child, etc."
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Next of Kin</label>
                          <input
                            type="text"
                            value={formData.nextOfKin}
                            onChange={(e) => setFormData({ ...formData, nextOfKin: e.target.value })}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Next of Kin Phone</label>
                          <input
                            type="text"
                            value={formData.nextOfKinPhone}
                            onChange={(e) => setFormData({ ...formData, nextOfKinPhone: e.target.value })}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          />
                        </div>
                      </div>
                    </div>

                    <h3 className="text-xl font-bold text-gray-900 pt-4 uppercase">Bank Details (For Returns)</h3>
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Bank Name</label>
                        <input
                          type="text"
                          value={formData.bankName}
                          onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Account Number</label>
                          <input
                            type="text"
                            value={formData.accountNumber}
                            onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Account Name</label>
                          <input
                            type="text"
                            value={formData.accountName}
                            onChange={(e) => setFormData({ ...formData, accountName: e.target.value })}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <h3 className="text-xl font-bold text-gray-900 uppercase">Investment Plan</h3>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Plan</label>
                      <select
                        value={plan}
                        onChange={(e) => setPlan(e.target.value)}
                        className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all"
                      >
                        <option>Standard Plan (12 Months)</option>
                        <option>Premium Plan (18 Months)</option>
                        <option>Elite Plan (24 Months)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Number of Slots</label>
                      <div className="flex items-center space-x-4">
                        <button
                          onClick={() => setSlots(Math.max(1, slots - 1))}
                          className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center font-bold text-xl hover:bg-gray-200 transition-colors"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          value={slots}
                          onChange={(e) => setSlots(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-20 text-center p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-xl"
                        />
                        <button
                          onClick={() => setSlots(slots + 1)}
                          className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center font-bold text-xl hover:bg-gray-200 transition-colors"
                        >
                          +
                        </button>
                      </div>
                      <p className="text-xs text-gray-500 mt-2">Each slot is NGN {SLOT_PRICE.toLocaleString()}</p>
                    </div>

                    <div className="bg-green-50 p-8 rounded-3xl border border-green-100">
                      <h3 className="text-lg font-bold text-green-900 mb-4 uppercase">Summary</h3>
                      <div className="space-y-3 text-sm">
                        <div className="flex justify-between text-green-800">
                          <span>Plan:</span>
                          <span className="font-bold">{plan}</span>
                        </div>
                        <div className="flex justify-between text-green-800">
                          <span>Slots:</span>
                          <span className="font-bold">{slots}</span>
                        </div>
                        <div className="flex justify-between text-green-800 border-t border-green-200 pt-3 mt-3">
                          <span className="font-bold">Total:</span>
                          <span className="text-2xl font-bold text-green-700">NGN {(slots * SLOT_PRICE).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>

                    <motion.button
                      onClick={handleInvest}
                      disabled={
                        processing ||
                        !formData.fullName ||
                        !formData.address ||
                        !formData.phone ||
                        !formData.nextOfKin ||
                        !formData.nextOfKinPhone ||
                        !formData.relationship ||
                        !formData.bankName ||
                        !formData.accountNumber ||
                        !formData.accountName
                      }
                      whileHover={{ 
                        borderTopLeftRadius: "2rem",
                        borderBottomRightRadius: "2rem",
                        scale: 1.02
                      }}
                      transition={{ type: "spring", stiffness: 400, damping: 10 }}
                      className="w-full bg-green-700 text-white py-4 rounded-xl font-bold text-lg hover:bg-green-800 transition-all shadow-lg hover:shadow-xl flex items-center justify-center space-x-2 disabled:opacity-50"
                    >
                      {processing ? 'Processing Payment...' : 'Confirm & Pay Now'}
                      {!processing && <DollarSign className="w-5 h-5" />}
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center space-y-8 py-8"
              >
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <CheckCircle className="w-12 h-12 text-green-600" />
                </div>
                <h2 className="text-3xl font-bold text-gray-900 tracking-tight uppercase">Investment Successful!</h2>
                <p className="text-gray-600 max-w-md mx-auto">
                  Your investment has been processed successfully. You can now download your investment document and track your progress in the dashboard.
                </p>
                <div className="flex flex-wrap justify-center gap-4 pt-4">
                  <button
                    onClick={() => navigate('/dashboard')}
                    className="bg-green-700 text-white px-8 py-3 rounded-xl font-bold hover:bg-green-800 transition-all shadow-md"
                  >
                    Go to Dashboard
                  </button>
                  <button
                    onClick={() => setStep(2)}
                    className="bg-gray-100 text-gray-700 px-8 py-3 rounded-xl font-bold hover:bg-gray-200 transition-all"
                  >
                    Invest More
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      </div>
    </>
  );
}
