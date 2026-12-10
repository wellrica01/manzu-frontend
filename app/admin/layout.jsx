'use client';
import { useState, useEffect } from 'react';
import SidebarNav from './components/SidebarNav';
import Topbar from './components/Topbar';
import { Loader2 } from 'lucide-react';
import {
  bootstrapAdminSession,
  ensureFreshToken,
  endAdminSession,
  isIdle,
  loginPath,
  touchAdminActivity,
} from './adminSession';

export default function AdminLayout({ children }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authState, setAuthState] = useState('checking'); // 'checking' | 'ok'

  // Admin session: nothing renders until there is a valid access token. A reload loses the
  // in-memory token, so it is re-issued from the HttpOnly refresh cookie; no cookie means sign in.
  useEffect(() => {
    let cancelled = false;
    bootstrapAdminSession().then((ok) => {
      if (cancelled) return;
      if (ok) setAuthState('ok');
      else window.location.replace(loginPath());
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Activity drives the 15-minute idle sign-out; visibility catches sleeping laptops and background tabs.
  useEffect(() => {
    if (authState !== 'ok') return undefined;
    const onActivity = () => touchAdminActivity();
    const events = ['click', 'keydown', 'pointerdown', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const onVisible = () => {
      if (document.visibilityState === 'visible') ensureFreshToken();
    };
    document.addEventListener('visibilitychange', onVisible);
    const idleCheck = setInterval(() => {
      if (isIdle()) endAdminSession('idle');
    }, 60 * 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(idleCheck);
    };
  }, [authState]);

  // Check for mobile view
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (mobile) {
        setSidebarCollapsed(false); // Don't collapse on mobile
      }
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Load collapsed state from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved && !isMobile) {
      setSidebarCollapsed(JSON.parse(saved));
    }
  }, [isMobile]);

  // Save collapsed state to localStorage
  useEffect(() => {
    if (!isMobile) {
      localStorage.setItem('sidebar-collapsed', JSON.stringify(sidebarCollapsed));
    }
  }, [sidebarCollapsed, isMobile]);

  const handleSidebarToggle = () => {
    if (isMobile) {
      setSidebarOpen(!sidebarOpen);
    } else {
      setSidebarCollapsed(!sidebarCollapsed);
    }
  };

  if (authState !== 'ok') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50" role="status" aria-label="Checking session">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-100">
      <SidebarNav
        isCollapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        isMobile={isMobile}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar 
          onSidebarToggle={handleSidebarToggle}
          isMobile={isMobile}
        />
        <main className={`flex-1 p-2 sm:p-6 lg:p-8 transition-all duration-300 ${
          !isMobile && sidebarCollapsed ? 'ml-0' : ''
        }`}>
          <div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}