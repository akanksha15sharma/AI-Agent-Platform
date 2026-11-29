import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import IconButton from './IconButton';
export default function ThemeToggle() {
  const { resolved, setTheme } = useTheme();
  const Icon = resolved === 'dark' ? Sun : Moon;
  return <IconButton label={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`} onClick={() => setTheme(resolved === 'dark' ? 'light' : 'dark')}><Icon className="h-5 w-5" aria-hidden="true" /></IconButton>;
}
