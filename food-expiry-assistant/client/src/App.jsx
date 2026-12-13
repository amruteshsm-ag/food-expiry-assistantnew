import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import AddProductPage from './pages/AddProductPage';
import AiAssistantPage from './pages/AiAssistantPage';
import BatchManagementPage from './pages/BatchManagementPage';
import ExpiryAlertsPage from './pages/ExpiryAlertsPage';
import InventoryManagementPage from './pages/InventoryManagementPage';
import LoginPage from './pages/LoginPage';
import ModulePlaceholderPage from './pages/ModulePlaceholderPage';
import OcrScannerPage from './pages/OcrScannerPage';
import ProfilePage from './pages/ProfilePage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import StoreManagementPage from './pages/StoreManagementPage';
import SystemOverviewPage from './pages/SystemOverviewPage';
import UserManagementPage from './pages/UserManagementPage';
import { ROLES } from './utils/constants';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<SystemOverviewPage />} />
            <Route path="/inventory" element={<InventoryManagementPage />} />
            <Route path="/products/new" element={<AddProductPage />} />
            <Route path="/batches" element={<BatchManagementPage />} />
            <Route path="/scanner" element={<OcrScannerPage />} />
            <Route path="/alerts" element={<ExpiryAlertsPage />} />
            <Route path="/assistant" element={<AiAssistantPage />} />
            <Route
              path="/reports"
              element={
                <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER]}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/users"
              element={
                <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER]}>
                  <UserManagementPage />
                </ProtectedRoute>
              }
            />
            <Route path="/stores" element={<StoreManagementPage />} />
            <Route
              path="/settings"
              element={
                <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.STORE_MANAGER]}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
