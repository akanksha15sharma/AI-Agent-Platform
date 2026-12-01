import { png as profileFixturePng } from '../../../../server/src/tests/profileFixtures.js';
import ForgotPasswordPage from '../../pages/ForgotPasswordPage';
import ResetPasswordPage from '../../pages/ResetPasswordPage';
// Browser-only regression fixture. No production code imports this file.
import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import '../../index.css';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { AuthProvider, useAuth } from '../../auth/AuthContext';
import ProtectedRoute from '../../auth/ProtectedRoute';
import DashboardLayout from '../../layouts/DashboardLayout';
import DashboardPage from '../../pages/DashboardPage';
import AgentsPage from '../../pages/AgentsPage';
import AgentDetailPage from '../../pages/AgentDetailPage';
import AgentEditorPage from '../../pages/AgentEditorPage';
import AuthPage from '../../pages/AuthPage';
import ChatHistoryPage from '../../pages/ChatHistoryPage';
import ConversationPage from '../../pages/ConversationPage';
import TemplateMarketplacePage from '../../pages/TemplateMarketplacePage';
import WorkflowsPage from '../../pages/WorkflowsPage';
import WorkflowEditorPage from '../../pages/WorkflowEditorPage';
import SettingsPage from '../../pages/SettingsPage';
import NotFoundPage from '../../pages/NotFoundPage';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormField from '../../components/ui/FormField';
import { showToast } from '../../components/feedback/toastLogic';

const params = new URLSearchParams(location.search);
const page = params.get('page') || '/';
const theme = params.get('theme') || 'light';
localStorage.setItem('ai-agent-platform-theme', theme);
document.documentElement.dataset.theme = theme;
const aId = '507f1f77bcf86cd799439011', cId = '507f1f77bcf86cd799439012', wId = '507f1f77bcf86cd799439013';
const agents = [
  { id: aId, name: 'Writing Assistant', description: 'Turn ideas into clear, concise writing for your audience.', instructions: 'Write clear and useful content. Ask for context when needed.', category: 'marketing', status: 'active' },
  { id: '507f1f77bcf86cd799439014', name: 'Research Partner', description: 'Synthesize evidence and separate facts from assumptions.', instructions: 'Summarize supplied sources.', category: 'research', status: 'active' },
  { id: '507f1f77bcf86cd799439015', name: 'Planning Coach', description: 'Break a goal into milestones and useful next steps.', instructions: 'Plan concrete steps.', category: 'productivity', status: 'draft' },
];
const conversation = { id: cId, agent: aId, agentName: agents[0].name, title: 'Launch notes', revision: 1, updatedAt: '2026-11-28T10:00:00Z', messages: [{ role: 'user', content: 'Help me plan a product launch.', requestId: 'r' }, { role: 'assistant', content: 'Start with the audience, a clear value proposition, and a measurable launch goal.', requestId: 'r' }] };
const workflow = { id: wId, name: 'Research and write', description: 'A connected chain of private agents.', revision: 0, steps: [{ id: 'a', agentId: agents[1].id }, { id: 'b', agentId: aId }], connections: [{ from: 'a', to: 'b' }] };
let notifications = [{ id: 'n1', type: 'agent_created', title: 'Agent created', message: 'Your writing assistant is ready.', readAt: null, href: `/agents/${aId}`, createdAt: '2026-11-28T10:00:00Z' }];
let user = { id: 'u1', name: 'Demo User', email: 'demo@example.test', avatarVersion: null };
const json = (value, status = 200) => Promise.resolve(new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } }));
window.fetch = async (url, options = {}) => {
  const path = new URL(String(url), 'http://localhost:5001').pathname.replace(/^\/api/, '');
  const body = options.body ? JSON.parse(options.body) : {};
  if (path === '/auth/me') return json(['/login', '/register'].includes(page) ? { message: 'Sign in' } : { user }, ['/login', '/register'].includes(page) ? 401 : 200);
  if (path === '/auth/account' && options.method === 'DELETE') {
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (body.currentPassword !== 'synthetic-current-password') return json({ message: 'Current password is incorrect.' }, 400);
    if (body.expectedUserId !== user?.id) return json({ message: 'Your signed-in account changed.' }, 409);
    if (body.confirmation !== 'DELETE MY ACCOUNT' || body.acknowledged !== true) return json({ message: 'Confirm permanent deletion.' }, 400);
    user = null; return new Response(null, { status: 204 });
  }
  if (path === '/auth/profile') {
    await new Promise((resolve) => setTimeout(resolve, 120));
    user = { ...user, name: body.name, avatarVersion: Object.hasOwn(body, 'avatar') ? (body.avatar === null ? null : crypto.randomUUID()) : user.avatarVersion };
    return json({ user });
  }
  if (path === '/auth/change-password') {
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (body.currentPassword !== 'synthetic-current-password') return json({ message: 'Current password is incorrect.' }, 400);
    return json({ message: 'Password updated. Sign in with your new password.' });
  }
  if (path === '/auth/forgot-password') return json({ message: 'If an account exists for that email, password recovery instructions will be sent. Check your inbox and spam folder.' });
  if (path === '/auth/reset-password') return json({ message: 'Password updated. Sign in with your new password.' });
  if (path === '/health') return json({ database: 'connected', status: 'ok' });
  if (params.get('state') === 'error' && !path.startsWith('/notifications')) return json({ message: 'The server is temporarily unavailable.' }, 503);
  if (params.get('state') === 'loading' && !path.startsWith('/notifications')) return new Promise(() => {});
  if (path === '/agents') return json(params.get('state') === 'empty' ? [] : options.method === 'POST' ? { ...body, id: aId } : agents, options.method === 'POST' ? 201 : 200);
  if (path.startsWith('/agents/')) return json(agents.find((agent) => path.endsWith(agent.id)) || agents[0]);
  if (path === '/conversations') return json({ items: params.get('state') === 'empty' ? [] : [conversation], page: 1, hasMore: false });
  if (path.startsWith('/conversations/')) return json({ conversation, agent: agents[0] });
  if (path === '/workflows') return json(params.get('state') === 'empty' ? [] : [workflow]);
  if (path.startsWith('/workflows/')) return json(workflow);
  if (path === '/notifications/unread-count') return json({ unreadCount: notifications.filter((note) => !note.readAt).length });
  if (path === '/notifications') return json({ items: notifications, unreadCount: notifications.filter((note) => !note.readAt).length, page: 1, hasMore: false });
  if (path.startsWith('/notifications/')) { notifications = notifications.map((note) => ({ ...note, readAt: '2026-11-28T10:01:00Z' })); return json({ unreadCount: 0, notification: notifications[0] }); }
  if (path === '/search') return json({ groups: { agents: [{ id: aId, title: agents[0].name, subtitle: agents[0].description, href: `/agents/${aId}` }], conversations: [], workflows: [] }, hasMore: {} });
  if (path === '/dashboard') return json({ generatedAt: '2026-11-28T10:00:00Z', stats: { totalAgents: 3, activeAgents: 2, totalConversations: 1, totalMessages: 2, userMessages: 1, assistantMessages: 1 }, recentAgents: agents, recentActivity: [{ id: 'e1', type: 'reply', agent: agents[0].name, subject: 'Launch notes', message: 'saved an AI reply', occurredAt: '2026-11-28T10:00:00Z', href: `/conversations/${cId}` }], usage: Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(i + 15).padStart(2, '0')}`, userMessages: i % 3, assistantMessages: i % 3, totalMessages: (i % 3) * 2, conversations: i % 5 === 0 ? 1 : 0 })) });
  return json({ message: 'Unknown test request' }, 404);
};
function ProfileProbe() { const { user } = useAuth(); return <span hidden data-profile-name={user?.name || ''} data-avatar-version={user?.avatarVersion || ''} />; }
function LocationProbe() { const location = useLocation(); return <span hidden data-current-path={location.pathname} data-current-hash={location.hash} />; }
function Controls() {
  const [open, setOpen] = useState(false);
  return <div className="space-y-5"><h1>Component checks</h1><Button to="/agents" disabled data-testid="disabled-link">Disabled navigation</Button><Button onClick={() => setOpen(true)}>Open confirmation</Button><Button onClick={() => showToast('Preferences saved')}>Show toast</Button><FormField label="Test field" error="Explain the error"><input /></FormField><ConfirmDialog open={open} title="Test confirmation" description="No data is changed." onClose={() => setOpen(false)} onConfirm={() => setOpen(false)} /></div>;
}
createRoot(document.getElementById('root')).render(<StrictMode><ThemeProvider><ToastProvider><AuthProvider><ProfileProbe /><MemoryRouter initialEntries={[page]}><LocationProbe /><Routes><Route path="/forgot-password" element={<ForgotPasswordPage />} /><Route path="/reset-password" element={<ResetPasswordPage />} /><Route path="/login" element={<AuthPage />} /><Route path="/register" element={<AuthPage register />} /><Route element={<ProtectedRoute />}><Route element={<DashboardLayout />}><Route index element={<DashboardPage />} /><Route path="agents" element={<AgentsPage />} /><Route path="agents/new" element={<AgentEditorPage />} /><Route path="agents/:agentId" element={<AgentDetailPage />} /><Route path="agents/:agentId/edit" element={<AgentEditorPage />} /><Route path="explore" element={<TemplateMarketplacePage />} /><Route path="chat-history" element={<ChatHistoryPage />} /><Route path="conversations/:conversationId" element={<ConversationPage />} /><Route path="workflows" element={<WorkflowsPage />} /><Route path="workflows/new" element={<WorkflowEditorPage />} /><Route path="workflows/:workflowId" element={<WorkflowEditorPage />} /><Route path="settings" element={<SettingsPage />} /><Route path="ui-components" element={<Controls />} /><Route path="*" element={<NotFoundPage />} /></Route></Route></Routes></MemoryRouter></AuthProvider></ToastProvider></ThemeProvider></StrictMode>);

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const checks = [];
const check = (name, passed) => checks.push({ name, passed: Boolean(passed) });
const visible = (element) => element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0;
async function verify() {
  await wait(250);
  function fill(input, value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (page === '/forgot-password') {
    fill(document.querySelector('input[type="email"]'), 'synthetic@example.test'); await wait();
    document.querySelector('form').requestSubmit(); await wait();
    check('recovery displays generic confirmation', document.querySelector('[role="status"]')?.textContent.includes('If an account exists'));
  }
  if (page.startsWith('/reset-password#token=')) {
    check('token scrubbed from router history', document.querySelector('[data-current-hash]')?.getAttribute('data-current-hash') === '');
    fill(document.querySelector('input[name="password"]'), 'a-new-valid-password');
    fill(document.querySelector('input[name="confirmPassword"]'), 'a-new-valid-password'); await wait();
    document.querySelector('form').requestSubmit(); await wait();
    check('reset success offers manual sign-in and clears password form', document.querySelector('[role="status"]')?.textContent.includes('Password updated') && !document.querySelector('input[name="password"]'));
  }
  if (['/login', '/register'].includes(page)) {
    const input = document.querySelector('input[name="password"]');
    const show = document.querySelector('button[aria-label="Show password"]');
    check('password initially masked', input?.type === 'password');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'synthetic-toggle-check'); input.dispatchEvent(new Event('input', { bubbles: true })); await wait();
    let submits = 0;
    input.form.addEventListener('submit', (event) => { event.preventDefault(); submits++; });
    show.click(); await wait();
    check('show password reveals value without submitting', input.type === 'text' && input.value === 'synthetic-toggle-check' && submits === 0);
    const hide = document.querySelector('button[aria-label="Hide password"]');
    check('visibility button targets labelled input', hide?.getAttribute('aria-controls') === input.id && input.labels.length === 1);
    hide.click(); await wait();
    check('hide password masks unchanged value', input.type === 'password' && input.value === 'synthetic-toggle-check' && submits === 0);
    check('password autocomplete preserved', input.autocomplete === (page === '/register' ? 'new-password' : 'current-password'));
  }
  check('theme applied', document.documentElement.dataset.theme === theme);
  check('page rendered', Boolean(document.querySelector('main h1')) || params.get('state') === 'loading' || params.get('state') === 'error' || page.includes('/agents/507'));
  check('no horizontal overflow', document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('form controls labelled', [...document.querySelectorAll('input, textarea, select')].filter(visible).every((element) => element.labels?.length || element.getAttribute('aria-label') || element.getAttribute('aria-labelledby')));
  check('buttons named', [...document.querySelectorAll('button')].filter(visible).every((element) => element.textContent.trim() || element.getAttribute('aria-label')));
  const menu = document.querySelector('button[aria-label="Open navigation"]');
  if (menu && visible(menu) && page !== '/login') {
    menu.focus(); menu.click(); await wait();
    const dialog = document.querySelector('dialog[open]');
    check('mobile navigation modal', Boolean(dialog));
    check('focus inside navigation', dialog?.contains(document.activeElement));
    dialog?.dispatchEvent(new Event('cancel', { cancelable: true })); await wait();
    check('drawer closes on cancel', !document.querySelector('dialog[open]'));
    check('navigation focus restored', document.activeElement === menu);
  }
  if (page === '/explore') {
    const preview = document.querySelector('button[aria-label="Preview Support Triage"]');
    preview?.focus(); preview?.click(); await wait();
    check('template dialog opens', Boolean(document.querySelector('dialog[open]')));
    document.querySelector('button[aria-label="Close Support Triage"]')?.click(); await wait();
    check('template dialog closes', !document.querySelector('dialog[open]'));
    check('template focus restored', document.activeElement === preview);
  }
  if (page === '/ui-components') {
    document.querySelector('[data-testid="disabled-link"]')?.click(); await wait();
    check('disabled link does not navigate', document.querySelector('main h1')?.textContent === 'Component checks');
    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Open confirmation')?.click(); await wait();
    check('confirmation focuses cancel', document.activeElement?.textContent === 'Cancel');
    document.activeElement?.click(); await wait();
    check('confirmation cancelled', !document.querySelector('dialog[open]'));
    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Show toast')?.click(); await wait();
    check('toast announced', [...document.querySelectorAll('[role="status"]')].some((element) => element.textContent.includes('Preferences saved')));
    document.querySelector('button[aria-label="Dismiss message"]')?.click(); await wait();
    check('toast dismisses', !document.querySelector('button[aria-label="Dismiss message"]'));
    const invalid = document.querySelector('[aria-invalid="true"]');
    check('field error connected', invalid && document.getElementById(invalid.getAttribute('aria-describedby'))?.textContent === 'Explain the error');
  }
  if (page === '/settings' && params.get('scenario') !== 'delete-account') {
    let profileForm = document.querySelector('input[name="name"]').form;
    fill(profileForm.querySelector('input[name="name"]'), 'Updated Profile'); await wait();
    const raw = Uint8Array.from(atob(profileFixturePng.split(',')[1]), (character) => character.charCodeAt(0));
    const transfer = new DataTransfer(); transfer.items.add(new File([raw], 'profile.png', { type: 'image/png' }));
    const fileInput = profileForm.querySelector('input[type="file"]'); fileInput.files = transfer.files;
    fileInput.dispatchEvent(new Event('change', { bubbles: true })); await wait(180);
    check('profile upload shows normalized preview', profileForm.querySelector('img')?.src.startsWith('data:image/png;base64,'));
    profileForm.requestSubmit(); await wait(20);
    check('profile save disables controls while pending', profileForm.getAttribute('aria-busy') === 'true' && profileForm.querySelector('button[type="submit"]').disabled);
    await wait(180);
    check('profile save updates shared name and picture version', document.querySelector('[data-profile-name]').getAttribute('data-profile-name') === 'Updated Profile' && Boolean(document.querySelector('[data-avatar-version]').getAttribute('data-avatar-version')));
    check('navbar and sidebar reflect saved name', [...document.querySelectorAll('span')].filter((element) => element.textContent === 'Updated Profile').length >= 2);
    document.querySelector('nav a[href="/"]').click(); await wait(180);
    check('dashboard greeting uses edited profile', document.querySelector('h1')?.textContent.includes('Welcome back, Updated'));
    document.querySelector('nav a[href="/settings"]').click(); await wait(180);
    profileForm = document.querySelector('input[name="name"]').form;
    [...profileForm.querySelectorAll('button')].find((button) => button.textContent === 'Remove picture').click(); await wait();
    profileForm.requestSubmit(); await wait(180);
    check('picture removal updates shared user and initials fallback', document.querySelector('[data-avatar-version]').getAttribute('data-avatar-version') === '' && !profileForm.querySelector('img'));

    for (const label of ['current password', 'new password', 'confirm password']) {
      const show = document.querySelector(`button[aria-label="Show ${label}"]`);
      const input = document.getElementById(show.getAttribute('aria-controls'));
      show.click(); await wait();
      check(`${label} can be revealed`, input.type === 'text');
      document.querySelector(`button[aria-label="Hide ${label}"]`).click(); await wait();
      check(`${label} can be masked`, input.type === 'password');
    }
    fill(document.querySelector('input[name="currentPassword"]'), 'incorrect-current-password');
    fill(document.querySelector('input[name="newPassword"]'), 'synthetic-new-password');
    fill(document.querySelector('input[name="confirmPassword"]'), 'synthetic-new-password'); await wait();
    const form = document.querySelector('input[name="currentPassword"]').form;
    form.requestSubmit(); await wait(20);
    check('password change has busy and disabled state', form.getAttribute('aria-busy') === 'true' && form.querySelector('button[type="submit"]').disabled);
    await wait(180);
    check('incorrect current password shows error and preserves settings', document.querySelector('[role="alert"]')?.textContent.includes('Current password is incorrect') && document.querySelector('[data-current-path]').getAttribute('data-current-path') === '/settings');
    fill(document.querySelector('input[name="currentPassword"]'), 'synthetic-current-password'); await wait();
    form.requestSubmit(); await wait(180);
    check('successful password change returns to sign-in with confirmation', document.querySelector('[data-current-path]').getAttribute('data-current-path') === '/login' && document.querySelector('[role="status"]')?.textContent.includes('Password updated'));
    check('sign-in password is cleared after changing credentials', document.querySelector('input[name="password"]')?.value === '');
  }
  if (page === '/settings' && params.get('scenario') === 'delete-account') {
    const trigger = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Delete account');
    trigger.focus(); trigger.click(); await wait();
    let dialog = document.querySelector('dialog[open]');
    check('deletion starts with cancellation focused and destructive action disabled', dialog?.contains(document.activeElement) && document.activeElement.textContent === 'Cancel' && dialog.querySelector('button[type="submit"]').disabled);
    fill(dialog.querySelector('input[name="currentPassword"]'), 'incorrect-password');
    fill(dialog.querySelector('input[name="confirmation"]'), 'DELETE MY ACCOUNT');
    dialog.querySelector('input[name="acknowledged"]').click(); await wait();
    dialog.querySelector('form').requestSubmit(); await wait(20);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true })); await wait(20);
    check('deletion stays open and busy while request is pending', Boolean(document.querySelector('dialog[open]')) && dialog.querySelector('form').getAttribute('aria-busy') === 'true');
    await wait(180);
    check('wrong password keeps account and shows an inline error', dialog.querySelector('[role="alert"]')?.textContent.includes('Current password is incorrect') && document.querySelector('[data-profile-name]').getAttribute('data-profile-name') === 'Demo User');
    [...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Cancel').click(); await wait();
    check('cancel closes deletion dialog', !document.querySelector('dialog[open]'));
    trigger.click(); await wait(); dialog = document.querySelector('dialog[open]');
    check('reopening deletion clears password and confirmation', dialog.querySelector('input[name="currentPassword"]').value === '' && dialog.querySelector('input[name="confirmation"]').value === '' && !dialog.querySelector('input[name="acknowledged"]').checked);
    fill(dialog.querySelector('input[name="currentPassword"]'), 'synthetic-current-password');
    fill(dialog.querySelector('input[name="confirmation"]'), 'DELETE MY ACCOUNT');
    dialog.querySelector('input[name="acknowledged"]').click(); await wait();
    dialog.querySelector('form').requestSubmit(); await wait(180);
    check('deletion clears identity and redirects to registration with success message', document.querySelector('[data-current-path]').getAttribute('data-current-path') === '/register' && document.querySelector('[data-profile-name]').getAttribute('data-profile-name') === '' && document.querySelector('[role="status"]')?.textContent.includes('associated data have been deleted'));
  }
  const output = document.createElement('pre'); output.id = 'ui-test-results'; output.hidden = true; output.textContent = JSON.stringify(checks); document.body.append(output);
}
verify().catch((error) => { const output = document.createElement('pre'); output.id = 'ui-test-results'; output.textContent = JSON.stringify([{ name: error.message, passed: false }]); document.body.append(output); });
