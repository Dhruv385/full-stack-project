import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) return <main className="loading-screen">Checking administrator session…</main>;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}
