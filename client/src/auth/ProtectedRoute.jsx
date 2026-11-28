import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Button from '../components/ui/Button';

export default function ProtectedRoute() {
  const { user, loading, error, restore } = useAuth();
  const location = useLocation();
  if (loading) return <p role="status" className="p-8 text-slate-500">Checking your session…</p>;
  if (error) return <div role="alert" className="p-8"><p className="mb-4 text-red-700">{error}</p><Button onClick={restore}>Try again</Button></div>;
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location.pathname }} replace />;
}
