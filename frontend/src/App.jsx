import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuthStore } from './hooks/useAuth';
import Dashboard from './pages/Dashboard';
import NewAudit from './pages/NewAudit';
import Billing from './pages/Billing';

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });

function ProtectedLayout() {
  const { user, logout } = useAuthStore();
  const nav = useNavigate();

  const navItem = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${isActive ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Sidebar */}
      <div className="fixed left-0 top-0 h-full w-56 bg-slate-900 border-r border-slate-800 flex flex-col z-40">
        <div className="px-4 py-5 border-b border-slate-800">
          <div className="text-sm font-bold text-white">QA MAESTRO</div>
          <div className="text-xs text-slate-500">{user?.tenant_slug}</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          <NavLink to="/"        className={navItem} end>📊 Dashboard</NavLink>
          <NavLink to="/audits/new" className={navItem}>⚡ Nueva Auditoría</NavLink>
          <NavLink to="/audits"  className={navItem}>📋 Historial</NavLink>
          <NavLink to="/agents"  className={navItem}>👥 Agentes</NavLink>
          <NavLink to="/forms"   className={navItem}>📝 Formularios</NavLink>
          {user?.role === 'admin' && (
            <NavLink to="/billing" className={navItem}>💳 Billing</NavLink>
          )}
        </nav>
        <div className="p-3 border-t border-slate-800">
          <div className="text-xs text-slate-500 mb-1">{user?.full_name}</div>
          <div className="text-xs text-slate-600 mb-3">{user?.email}</div>
          <button onClick={logout} className="w-full text-left text-xs text-slate-500 hover:text-red-400 transition-colors">Cerrar sesión</button>
        </div>
      </div>
      {/* Main content */}
      <div className="ml-56">
        <Routes>
          <Route path="/"            element={<Dashboard />} />
          <Route path="/audits/new"  element={<NewAudit />} />
          <Route path="/billing"     element={<Billing />} />
          <Route path="*"            element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { init, user, loading } = useAuthStore();
  useEffect(() => { init(); }, []);
  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-500 text-sm">Cargando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <ProtectedLayout />;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Routes>
          <Route path="/login"  element={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">Login page (implementar)</div>} />
          <Route path="/*"      element={<AppRoutes />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
