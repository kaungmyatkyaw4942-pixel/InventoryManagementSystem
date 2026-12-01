import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { AdminAccountsPage } from './pages/AdminAccountsPage';
import { AddProductPage } from './pages/AddProductPage';
import { SalePage } from './pages/SalePage';
import { UpdateInventoryPage } from './pages/UpdateInventoryPage';
import { SeeInventoryPage } from './pages/SeeInventoryPage';
import { CalculateProfitPage } from './pages/CalculateProfitPage';
import { MonthlyReportPage } from './pages/MonthlyReportPage';
import { YearlyReportPage } from './pages/YearlyReportPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-yellow-100 text-lg font-black text-red-700">
        Loading Inventory System...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'admin') {
    return <Navigate to="/inventory" replace />;
  }
  return <>{children}</>;
}

function PublicOnlyLogin() {
  const { user, loading } = useAuth();
  if (loading) {
    return null;
  }
  if (user) {
    return <Navigate to="/inventory" replace />;
  }
  return <LoginPage />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<PublicOnlyLogin />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/inventory" replace />} />
            <Route path="add-product" element={<AddProductPage />} />
            <Route path="sale" element={<SalePage />} />
            <Route path="update-inventory" element={<UpdateInventoryPage />} />
            <Route path="inventory" element={<SeeInventoryPage />} />
            <Route path="profit" element={<CalculateProfitPage />} />
            <Route path="monthly-report" element={<MonthlyReportPage />} />
            <Route path="yearly-report" element={<YearlyReportPage />} />
            <Route
              path="admin/accounts"
              element={
                <AdminRoute>
                  <AdminAccountsPage />
                </AdminRoute>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/inventory" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
