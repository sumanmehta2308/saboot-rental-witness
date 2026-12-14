import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/common/Navbar';
import DashboardShell from './components/common/DashboardShell';
import { PageSkeleton } from './components/common/SkeletonLoader';

// Eager load public/entry pages for zero-lag first paint
import LandingPage from './pages/public/LandingPage';
import LoginRegisterPage from './pages/public/LoginRegisterPage';
import PublicVerifyPage from './pages/public/PublicVerifyPage';

const OwnerPortfolioDashboard = lazy(() => import('./pages/owner/OwnerPortfolioDashboard'));
const BuildingSetupPage = lazy(() => import('./pages/owner/BuildingSetupPage'));
const OwnerKycUploadPage = lazy(() => import('./pages/owner/OwnerKycUploadPage'));
const TenantDashboard = lazy(() => import('./pages/tenant/TenantDashboard'));
const JoinUnitPage = lazy(() => import('./pages/tenant/JoinUnitPage'));
const MoveInOutInspectionPage = lazy(() => import('./pages/tenant/MoveInOutInspectionPage'));
const TenancyWorkspacePage = lazy(() => import('./pages/shared/TenancyWorkspacePage'));
const DisputeMediationPage = lazy(() => import('./pages/shared/DisputeMediationPage'));
const ProfilePage = lazy(() => import('./pages/shared/ProfilePage'));
const AdminOwnerVerifyPage = lazy(() => import('./pages/admin/AdminOwnerVerifyPage'));
const MediatorDeskPage = lazy(() => import('./pages/admin/MediatorDeskPage'));

function PublicLayout({ children }) {
  return (
    <div className="min-h-screen bg-[#F4F5F7]">
      <Navbar />
      {children}
    </div>
  );
}

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F5F7]">
        <PageSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.systemRole)) {
    return <Navigate to="/" replace />;
  }
  return <DashboardShell>{children}</DashboardShell>;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="sb-card p-8 space-y-4">
          <p className="font-display text-4xl font-extrabold text-[#111827]">404</p>
          <h1 className="text-xl font-bold text-gray-900">Page Not Found</h1>
          <p className="text-sm text-gray-600">
            The page you are looking for does not exist or may have been moved.
          </p>
          <Link to="/" className="sb-btn-primary">
            Back to Home
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <Suspense fallback={<PageSkeleton />}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <PublicLayout>
                      <LandingPage />
                    </PublicLayout>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <PublicLayout>
                      <LoginRegisterPage />
                    </PublicLayout>
                  }
                />
                <Route
                  path="/verify"
                  element={
                    <PublicLayout>
                      <PublicVerifyPage />
                    </PublicLayout>
                  }
                />
                <Route
                  path="/verify/:sealHash"
                  element={
                    <PublicLayout>
                      <PublicVerifyPage />
                    </PublicLayout>
                  }
                />

                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/owner/portfolio"
                  element={
                    <ProtectedRoute>
                      <OwnerPortfolioDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/owner/buildings/setup"
                  element={
                    <ProtectedRoute>
                      <BuildingSetupPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/owner/kyc"
                  element={
                    <ProtectedRoute>
                      <OwnerKycUploadPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/tenant/dashboard"
                  element={
                    <ProtectedRoute>
                      <TenantDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tenant/join"
                  element={
                    <ProtectedRoute>
                      <JoinUnitPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/inspections/:id"
                  element={
                    <ProtectedRoute>
                      <MoveInOutInspectionPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/tenancies/:id"
                  element={
                    <ProtectedRoute>
                      <TenancyWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tenancies/:id/disputes"
                  element={
                    <ProtectedRoute>
                      <DisputeMediationPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin/verifications"
                  element={
                    <ProtectedRoute roles={['ADMIN']}>
                      <AdminOwnerVerifyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/mediator/desk"
                  element={
                    <ProtectedRoute roles={['MEDIATOR', 'ADMIN']}>
                      <MediatorDeskPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
