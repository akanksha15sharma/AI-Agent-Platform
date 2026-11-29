import { createBrowserRouter } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import ProtectedRoute from '../auth/ProtectedRoute';
import DashboardLayout from '../layouts/DashboardLayout';
import LoadingState from '../components/ui/LoadingState';

// Literal import paths let Vite create independent, cached route chunks.
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const AuthPage = lazy(() => import('../pages/AuthPage'));
const ChatHistoryPage = lazy(() => import('../pages/ChatHistoryPage'));
const ConversationPage = lazy(() => import('../pages/ConversationPage'));
const WorkflowsPage = lazy(() => import('../pages/WorkflowsPage'));
const WorkflowEditorPage = lazy(() => import('../pages/WorkflowEditorPage'));
const TemplateMarketplacePage = lazy(() => import('../pages/TemplateMarketplacePage'));
const AgentsPage = lazy(() => import('../pages/AgentsPage'));
const AgentEditorPage = lazy(() => import('../pages/AgentEditorPage'));
const AgentDetailPage = lazy(() => import('../pages/AgentDetailPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));
const page = (element) => <Suspense fallback={<LoadingState label="Loading page" />}>{element}</Suspense>;

export const router = createBrowserRouter([
  { path: '/forgot-password', element: page(<ForgotPasswordPage />) },
  { path: '/reset-password', element: page(<ResetPasswordPage />) },
  { path: '/login', element: page(<AuthPage key="login" />) },
  { path: '/register', element: page(<AuthPage key="register" register />) },
  { element: <ProtectedRoute />, children: [
  {
    path: '/',
    element: <DashboardLayout />,
    children: [
      { index: true, element: page(<DashboardPage />) },
      { path: 'agents', element: page(<AgentsPage />) },
      { path: 'agents/new', element: page(<AgentEditorPage />) },
      { path: 'agents/:agentId', element: page(<AgentDetailPage />) },
      { path: 'agents/:agentId/edit', element: page(<AgentEditorPage />) },
      { path: 'explore', element: page(<TemplateMarketplacePage />) },
      { path: 'workflows', element: page(<WorkflowsPage />) },
      { path: 'workflows/new', element: page(<WorkflowEditorPage />) },
      { path: 'workflows/:workflowId', element: page(<WorkflowEditorPage />) },
      { path: 'chat-history', element: page(<ChatHistoryPage />) },
      { path: 'conversations/:conversationId', element: page(<ConversationPage />) },
      { path: 'settings', element: page(<SettingsPage />) },
      { path: '*', element: page(<NotFoundPage />) },
    ],
  },
  ] },
]);
