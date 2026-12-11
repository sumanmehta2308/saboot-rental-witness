import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/common/Navbar';
import { PageSkeleton } from './components/common/SkeletonLoader';

const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const LoginRegisterPage = lazy(() => import('./pages/public/LoginRegisterPage'));
const PublicVerifyPage = lazy(() => import('./pages/public/PublicVerifyPage'));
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

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.systemRole)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm space-y-4">
        <p className="text-4xl font-extrabold text-[#0F172A]">404</p>
        <h1 className="text-lg font-bold text-slate-900">Page Not Found</h1>
        <p className="text-xs text-slate-600">
          The page you are looking for does not exist or may have been moved.
        </p>
        <Link
          to="/"
          className="inline-block rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <div className="min-h-screen bg-[#F8FAFC]">
              <Navbar />
              <Suspense fallback={<PageSkeleton />}>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginRegisterPage />} />
                  <Route path="/verify" element={<PublicVerifyPage />} />
                  <Route path="/verify/:sealHash" element={<PublicVerifyPage />} />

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
            </div>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
