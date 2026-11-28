import { createBrowserRouter } from 'react-router-dom';
import { Compass, Settings, Workflow } from 'lucide-react';
import ProtectedRoute from '../auth/ProtectedRoute';
import AuthPage from '../pages/AuthPage';
import DashboardLayout from '../layouts/DashboardLayout';
import ChatHistoryPage from '../pages/ChatHistoryPage';
import ConversationPage from '../pages/ConversationPage';
import AgentsPage from '../pages/AgentsPage';
import AgentEditorPage from '../pages/AgentEditorPage';
import AgentDetailPage from '../pages/AgentDetailPage';
import DashboardPage from '../pages/DashboardPage';
import NotFoundPage from '../pages/NotFoundPage';
import PlaceholderPage from '../pages/PlaceholderPage';

const planned = (title, icon, description) => (
  <PlaceholderPage title={title} icon={icon} description={description} />
);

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
      { path: 'explore', element: planned('Explore Agents', Compass, 'Discovering shared agents is planned for an upcoming step.') },
      { path: 'workflows', element: planned('Workflows', Workflow, 'Workflows are planned for an upcoming step.') },
      { path: 'chat-history', element: <ChatHistoryPage /> },
      { path: 'conversations/:conversationId', element: <ConversationPage /> },
      { path: 'settings', element: planned('Settings', Settings, 'Account and workspace settings are planned for an upcoming step.') },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  ] },
]);
