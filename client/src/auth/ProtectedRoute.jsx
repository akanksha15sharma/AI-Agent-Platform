import LoadingState from '../components/ui/LoadingState';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Button from '../components/ui/Button';

export default function ProtectedRoute() {
  const { user, loading, error, restore } = useAuth();
  const location = useLocation();
  if (loading) return <div className="mx-auto max-w-xl p-6"><LoadingState label="Checking your session" count={1} /></div>;
  if (error) return <div role="alert" className="p-8"><p className="mb-4 text-danger">{error}</p><Button onClick={restore}>Try again</Button></div>;
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location.pathname }} replace />;
}
