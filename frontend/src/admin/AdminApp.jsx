import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminAuthProvider, RequireAdmin } from './AdminAuth';
import { ToastProvider } from './ui';
import AdminLayout from './AdminLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Members from './pages/Members';
import MemberDetail from './pages/MemberDetail';
import Pets from './pages/Pets';
import Memberships from './pages/Memberships';
import Payments from './pages/Payments';
import Discounts from './pages/Discounts';
import Settings from './pages/Settings';
import Requests from './pages/Requests';
import RequestDetail from './pages/RequestDetail';
import QrCode from './pages/QrCode';
import AuditLog from './pages/AuditLog';

export default function AdminApp() {
  useEffect(() => {
    // Keep the private area out of search engines.
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow';
    document.head.appendChild(m);
    const prev = document.title; document.title = 'Saint Pets Admin';
    return () => { m.remove(); document.title = prev; };
  }, []);
  return (
    <AdminAuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/admin/login" element={<Login />} />
          <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
            <Route index element={<Dashboard />} />
            <Route path="members" element={<Members />} />
            <Route path="members/:id" element={<MemberDetail />} />
            <Route path="pets" element={<Pets />} />
            <Route path="memberships" element={<Memberships />} />
            <Route path="requests" element={<Requests />} />
            <Route path="requests/:id" element={<RequestDetail />} />
            <Route path="payments" element={<Payments />} />
            <Route path="discounts" element={<Discounts />} />
            <Route path="settings" element={<Settings />} />
            <Route path="qr" element={<QrCode />} />
            <Route path="audit" element={<AuditLog />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </ToastProvider>
    </AdminAuthProvider>
  );
}
