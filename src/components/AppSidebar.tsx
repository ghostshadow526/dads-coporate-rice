import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  CreditCard,
  User,
  TrendingUp,
  ShoppingBag,
  GraduationCap,
  FileCheck,
  CheckCircle,
  LogOut,
  Home,
  Wallet,
  Award,
  Lock,
} from 'lucide-react';
import { auth } from '../firebase';
import { toast } from 'sonner';
import type { OnboardingStatus } from '../hooks/useOnboardingStatus';

interface AppSidebarProps {
  onboardingStatus?: OnboardingStatus;
}

export default function AppSidebar({ onboardingStatus }: AppSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await auth.signOut();
      toast.success('Logged out successfully');
      navigate('/');
    } catch (error) {
      toast.error('Failed to log out');
    }
  };

  const menuItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, path: '/dashboard' },
    { id: 'invest', label: 'Invest', icon: TrendingUp, path: '/invest' },
    { id: 'cooperative', label: 'Cooperative', icon: CheckCircle, path: '/cooperative' },
    { id: 'buy-rice', label: 'Buy Rice', icon: ShoppingBag, path: '/buy-rice' },
    { id: 'training', label: 'Training', icon: GraduationCap, path: '/training' },
  ];

  const hasPaidFee = Boolean(onboardingStatus?.hasPaidAccessFee);
  const hasContract = Boolean(onboardingStatus?.hasContract);
  const hasKyc = Boolean(onboardingStatus?.hasKyc);
  const hasAgreement = Boolean(onboardingStatus?.hasAgreement);
  const hasCertificate = Boolean(onboardingStatus?.hasCertificate);

  const documentItems = [
    {
      id: 'contract',
      label: '1. Contract Form',
      icon: FileText,
      path: '/contract?onboarding=true',
      matchPath: '/contract',
      unlocked: hasPaidFee,
      done: hasContract,
      lockReason: 'Pay the ₦5,000 Investment Access Fee first',
    },
    {
      id: 'kyc',
      label: '2. KYC Document',
      icon: FileCheck,
      path: '/kyc?onboarding=true',
      matchPath: '/kyc',
      unlocked: hasPaidFee && hasContract,
      done: hasKyc,
      lockReason: !hasPaidFee ? 'Pay the ₦5,000 Investment Access Fee first' : 'Complete Step 1 (Contract Form) first',
    },
    {
      id: 'agreement',
      label: '3. JV Agreement',
      icon: FileText,
      path: '/agreement',
      matchPath: '/agreement',
      unlocked: hasPaidFee && hasContract && hasKyc,
      done: hasAgreement,
      lockReason: !hasPaidFee ? 'Pay the ₦5,000 Investment Access Fee first' : 'Complete Step 2 (KYC Form) first',
    },
    {
      id: 'certificate',
      label: '4. Certificate',
      icon: Award,
      path: '/certificate',
      matchPath: '/certificate',
      unlocked: hasPaidFee && hasContract && hasKyc && hasAgreement,
      done: hasCertificate,
      lockReason: !hasPaidFee ? 'Pay the ₦5,000 Investment Access Fee first' : 'Complete Step 3 (JV Agreement) first',
    },
  ];

  const secondaryItems = [
    { id: 'profile', label: 'Profile', icon: User, path: '/dashboard?tab=profile' },
    { id: 'wallet', label: 'Wallet', icon: Wallet, path: '/dashboard?tab=wallet' },
    { id: 'documents', label: 'Documents', icon: FileText, path: '/dashboard?tab=documents' },
    { id: 'payments', label: 'Payments', icon: CreditCard, path: '/dashboard?tab=payments' },
    { id: 'home', label: 'Back to Home', icon: Home, path: '/' },
  ];

  return (
    <aside className="w-56 bg-black border-r border-white/10 hidden lg:flex flex-col fixed h-full z-20 overflow-y-auto">
      <div className="p-6">
        <Link to="/" className="flex items-center space-x-2 mb-8 group">
          <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center group-hover:scale-105 transition-transform overflow-hidden shadow-sm">
            <img
              src="https://raw.githubusercontent.com/ghostshadow526/jtech/main/IMG-20260116-WA0004.jpg-removebg-preview.png"
              alt="Salvage Biz-Hub Ltd Logo"
              className="w-full h-full object-contain p-1"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sm tracking-tight text-white leading-tight">Salvage Biz-Hub</span>
            <span className="text-[10px] text-gray-400 font-medium">Limited</span>
          </div>
        </Link>

        <nav className="space-y-1">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 px-4">Main Menu</p>
          {menuItems.map((item) => (
            <Link
              key={item.id}
              to={item.path}
              className={`flex items-center space-x-3 px-4 py-2 rounded-xl transition-all text-sm ${
                location.pathname === item.path
                  ? 'bg-green-900/30 text-green-400 font-bold'
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <nav className="mt-7 space-y-1">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 px-4">Onboarding Sequence</p>
          {documentItems.map((item) => {
            const isActive = location.pathname === item.matchPath;
            if (!item.unlocked) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    toast.info(item.lockReason);
                    navigate(onboardingStatus?.nextUnlockedPath || '/invest');
                  }}
                  title={item.lockReason}
                  className="w-full flex items-center justify-between px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-white/5 transition-all cursor-not-allowed"
                >
                  <span className="flex items-center space-x-3 truncate">
                    <item.icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <Lock className="w-3.5 h-3.5 shrink-0 text-gray-600" />
                </button>
              );
            }

            return (
              <Link
                key={item.id}
                to={item.path}
                className={`flex items-center justify-between px-4 py-2 rounded-xl transition-all text-sm ${
                  isActive
                    ? 'bg-green-900/30 text-green-400 font-bold'
                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center space-x-3 truncate">
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.done && <CheckCircle className="w-3.5 h-3.5 shrink-0 text-emerald-400" />}
              </Link>
            );
          })}
        </nav>

        <nav className="mt-7 space-y-1">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 px-4">Account</p>
          {secondaryItems.map((item) => (
            <Link
              key={item.id}
              to={item.path}
              className={`flex items-center space-x-3 px-4 py-2 rounded-xl transition-all text-sm ${
                location.pathname + location.search === item.path
                  ? 'bg-green-900/30 text-green-400 font-bold'
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-auto p-6">
        <button
          onClick={handleLogout}
          className="w-full flex items-center space-x-3 px-4 py-2 text-gray-400 hover:bg-white/5 hover:text-white rounded-xl transition-all text-sm"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
