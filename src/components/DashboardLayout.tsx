import React, { useState } from 'react';
import AppSidebar from './AppSidebar';
import { motion } from 'motion/react';
import { Menu } from 'lucide-react';
import MobileSidebar from './MobileSidebar';
import { FirebaseUser } from '../firebase';
import { UserProfile } from '../types';
import { useOnboardingStatus } from '../hooks/useOnboardingStatus';

interface DashboardLayoutProps {
  children: React.ReactNode;
  user?: FirebaseUser | null;
  profile?: UserProfile | null;
}

export default function DashboardLayout({ children, user = null, profile = null }: DashboardLayoutProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const onboardingStatus = useOnboardingStatus(user, profile);

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      <AppSidebar onboardingStatus={onboardingStatus} />
      <MobileSidebar
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        onboardingStatus={onboardingStatus}
      />

      <main className="flex-1 lg:ml-56 p-4 md:p-6 pt-20 lg:pt-6">
        <div className="lg:hidden fixed top-0 left-0 right-0 bg-[#F8F9FA]/80 backdrop-blur-sm z-10 flex items-center justify-between p-4 border-b border-gray-200">
          <a href="/" className="font-bold text-lg">Salvage Biz-Hub</a>
          <button onClick={() => setIsMobileMenuOpen(true)} className="p-2">
            <Menu className="w-6 h-6" />
          </button>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}
