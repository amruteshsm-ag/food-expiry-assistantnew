import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import AiAssistantPage from './pages/AiAssistantPage';
import DashboardPage from './pages/DashboardPage';
import ExpiryAlertsPage from './pages/ExpiryAlertsPage';
import InventoryPage from './pages/InventoryPage';
import LoginPage from './pages/LoginPage';
import ScanProductPage from './pages/ScanProductPage';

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
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/scanner" element={<ScanProductPage />} />
            <Route path="/alerts" element={<ExpiryAlertsPage />} />
            <Route path="/assistant" element={<AiAssistantPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
