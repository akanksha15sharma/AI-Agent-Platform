import { Link, NavLink } from 'react-router-dom';
import { Bot } from 'lucide-react';
import { navItems } from '../../config/navigation';
import { useAuth } from '../../auth/AuthContext';
import Avatar from '../ui/Avatar';
import Dialog from '../ui/Dialog';
import { cn } from '../../utils/cn';

function SidebarContent({ onClose, mobile = false }) {
  const { user } = useAuth();
  return <>
    {!mobile && <Link to="/" className="flex h-20 shrink-0 items-center gap-3 border-b border-line px-5"><span className="rounded-xl bg-accent p-2 text-on-accent"><Bot className="h-5 w-5" aria-hidden="true" /></span><span className="text-sm font-bold tracking-tight">AI Agent Platform<span className="mt-0.5 block text-xs font-normal tracking-normal text-muted">Your AI workspace</span></span></Link>}
    <nav aria-label={mobile ? 'Mobile navigation' : 'Primary navigation'} className="min-h-0 flex-1 overflow-y-auto px-3 py-5"><p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-widest text-subtle">Workspace</p><ul className="space-y-1.5">{navItems.map(({ label, to, icon: Icon, end }) => <li key={to}><NavLink to={to} end={end} onClick={onClose} className={({ isActive }) => cn('flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-muted hover:text-ink')}><Icon className="h-5 w-5 shrink-0" aria-hidden="true" />{label}</NavLink></li>)}</ul></nav>
    <div className="shrink-0 border-t border-line p-3"><Link to="/settings" onClick={onClose} className="flex items-center gap-3 rounded-xl p-3 hover:bg-surface-muted"><Avatar name={user.name} avatarVersion={user.avatarVersion} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{user.name}</span><span className="block truncate text-xs text-muted">{user.email}</span></span></Link></div>
  </>;
}
export default function Sidebar({ open, onClose }) {
  return <>
    <aside aria-label="Workspace sidebar" className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface lg:flex"><SidebarContent /></aside>
    <Dialog id="mobile-navigation" open={open} onClose={onClose} title="Navigation" drawer><SidebarContent mobile onClose={onClose} /></Dialog>
  </>;
}
