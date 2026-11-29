import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
export default function NotFoundPage() { return <Card><EmptyState title="Page not found" description="This page may have moved, or the address may be incorrect."><Button to="/">Back to dashboard</Button></EmptyState></Card>; }
