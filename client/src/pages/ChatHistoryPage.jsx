import ConversationList from '../features/conversations/ConversationList';
export default function ChatHistoryPage() {
  return <div className="space-y-6"><div><h1 className="text-3xl font-semibold">Chat History</h1><p className="mt-2 text-slate-600">Create, resume, and manage your saved agent conversations.</p></div><ConversationList /></div>;
}
