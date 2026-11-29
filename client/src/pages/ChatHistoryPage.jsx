import ConversationList from '../features/conversations/ConversationList';
import PageHeader from '../components/ui/PageHeader';
export default function ChatHistoryPage() {
  return <div className="space-y-6"><PageHeader title="Chat History" description="Pick up where you left off, or start a new conversation." /><ConversationList /></div>;
}
