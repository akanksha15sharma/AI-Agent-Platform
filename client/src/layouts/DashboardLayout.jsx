import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar';
import Topbar from '../components/layout/Topbar';

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigationType = useNavigationType();
  const mainRef = useRef(null), previousPath = useRef(location.pathname);
  useEffect(() => {
    const resize = () => { if (window.innerWidth >= 1024) setSidebarOpen(false); };
    window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname; setSidebarOpen(false);
    const frame = requestAnimationFrame(() => { mainRef.current?.focus({ preventScroll: true }); if (navigationType !== 'POP') window.scrollTo({ top: 0 }); });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname, navigationType]);
  return <div className="min-h-screen bg-canvas">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-xl focus:bg-surface focus:px-4 focus:py-3 focus:text-sm focus:shadow-xl">Skip to content</a>
    <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    <div className="min-w-0 lg:pl-64"><Topbar sidebarOpen={sidebarOpen} onMenuClick={() => setSidebarOpen(true)} /><main ref={mainRef} id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 outline-none sm:px-6 sm:py-8 lg:px-8"><Outlet /></main></div>
  </div>;
}
