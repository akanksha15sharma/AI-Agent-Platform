import { Menu, Plus } from 'lucide-react';
import Button from '../ui/Button';
import IconButton from '../ui/IconButton';
import ThemeToggle from '../ui/ThemeToggle';
import NotificationsMenu from './NotificationsMenu';
import SearchBar from './SearchBar';
import UserMenu from './UserMenu';

export default function Topbar({ onMenuClick, sidebarOpen }) {
  return <header className="sticky top-0 z-30 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur-xl md:flex md:h-20 md:gap-3 md:px-6 md:py-0 lg:px-8">
    <IconButton label="Open navigation" aria-haspopup="dialog" aria-expanded={sidebarOpen} aria-controls="mobile-navigation" onClick={onMenuClick} className="lg:hidden"><Menu className="h-5 w-5" aria-hidden="true" /></IconButton>
    <span className="truncate text-sm font-semibold md:hidden">Workspace</span>
    <SearchBar className="col-span-3 row-start-2 min-w-0 md:flex-1 md:max-w-lg" />
    <div className="col-start-3 row-start-1 ml-auto flex items-center gap-1 sm:gap-2"><ThemeToggle /><Button to="/agents/new" aria-label="Create agent" className="h-11 max-sm:w-11 max-sm:px-0"><Plus className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Create agent</span></Button><NotificationsMenu /><UserMenu /></div>
  </header>;
}
