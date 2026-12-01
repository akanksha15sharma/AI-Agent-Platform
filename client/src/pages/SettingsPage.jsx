import DeleteAccountSection from '../features/settings/DeleteAccountSection';
import ProfileForm from '../features/settings/ProfileForm';
import ChangePasswordForm from '../features/settings/ChangePasswordForm';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../theme/ThemeProvider';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';

export default function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { preference, setTheme } = useTheme();
  return <div className="space-y-6"><PageHeader title="Settings" description="Make the workspace feel right for you." />
    <Card className="max-w-3xl space-y-4 p-5 sm:p-6"><h2 className="text-lg font-semibold">Appearance</h2><p className="text-sm text-muted">Your preference is saved in this browser. System follows your device setting.</p><div role="group" aria-label="Color theme" className="grid gap-3 sm:grid-cols-3">{[['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]].map(([value, label, Icon]) => <button type="button" key={value} aria-pressed={preference === value} onClick={() => setTheme(value)} className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border p-4 text-sm font-semibold ${preference === value ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:bg-surface-muted'}`}><Icon className="h-5 w-5" aria-hidden="true" />{label}</button>)}</div></Card>
    <ProfileForm key={user.id} user={user} onSave={updateProfile} />
    <ChangePasswordForm />
    <DeleteAccountSection userId={user.id} />
  </div>;
}
