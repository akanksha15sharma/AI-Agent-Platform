import { createBrowserRouter } from 'react-router-dom';
import SettingsPage from '../pages/SettingsPage';
import ProtectedRoute from '../auth/ProtectedRoute';
import AuthPage from '../pages/AuthPage';
import DashboardLayout from '../layouts/DashboardLayout';
import ChatHistoryPage from '../pages/ChatHistoryPage';
import ConversationPage from '../pages/ConversationPage';
import WorkflowsPage from '../pages/WorkflowsPage';
import WorkflowEditorPage from '../pages/WorkflowEditorPage';
import TemplateMarketplacePage from '../pages/TemplateMarketplacePage';
import AgentsPage from '../pages/AgentsPage';
import AgentEditorPage from '../pages/AgentEditorPage';
import AgentDetailPage from '../pages/AgentDetailPage';
import DashboardPage from '../pages/DashboardPage';
import NotFoundPage from '../pages/NotFoundPage';

export const router = createBrowserRouter([
  { path: '/login', element: <AuthPage key="login" /> },
  { path: '/register', element: <AuthPage key="register" register /> },
  { element: <ProtectedRoute />, children: [
  {
    path: '/',
    element: <DashboardLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'agents', element: <AgentsPage /> },
      { path: 'agents/new', element: <AgentEditorPage /> },
      { path: 'agents/:agentId', element: <AgentDetailPage /> },
      { path: 'agents/:agentId/edit', element: <AgentEditorPage /> },
      { path: 'explore', element: <TemplateMarketplacePage /> },
      { path: 'workflows', element: <WorkflowsPage /> },
      { path: 'workflows/new', element: <WorkflowEditorPage /> },
      { path: 'workflows/:workflowId', element: <WorkflowEditorPage /> },
      { path: 'chat-history', element: <ChatHistoryPage /> },
      { path: 'conversations/:conversationId', element: <ConversationPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  ] },
]);
