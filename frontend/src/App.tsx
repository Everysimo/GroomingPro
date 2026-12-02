import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import DataDeletionInstructions from './pages/DataDeletionInstructions';
import DashboardLayout from './layouts/DashboardLayout';
import Dashboard from './pages/Dashboard';
import Appointments from './pages/Appointments';
import Clients from './pages/Clients';
import Sizes from './pages/Sizes';
import FurTypes from './pages/FurTypes';
import Animals from './pages/Animals';
import TimeMatrixPage from './pages/TimeMatrix';
import Availability from './pages/Availability';
import ManualBooking from './pages/ManualBooking';
import Services from './pages/Services';
import Settings from './pages/Settings';
import NotificationPage from './pages/NotificationPage';
import SystemGroomers from './pages/SystemGroomers';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const IndexRoute = () => {
  const user = useAuthStore((state) => state.user);
  if (user?.role === 'system_admin') {
    return <Navigate to="/system/groomers" replace />;
  }
  return <Navigate to="/dashboard" replace />;
};

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-of-service" element={<TermsOfService />} />
        <Route path="/privacy/data-deletion" element={<DataDeletionInstructions />} />
        
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<IndexRoute />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="appointments" element={<Appointments />} />
          {/* Add other routes here */}
          <Route path="customers" element={<Clients />} />
          <Route path="animals" element={<Animals />} />
          <Route path="sizes" element={<Sizes />} />
          <Route path="fur-types" element={<FurTypes />} />
          <Route path="service-matrix" element={<TimeMatrixPage />} />
          <Route path="availability" element={<Availability />} />
          <Route path="booking/new" element={<ManualBooking />} />
          <Route path="services" element={<Services />} />
          <Route path="settings" element={<Settings />} />
          <Route path="notifications" element={<NotificationPage />} />
          <Route path="system/groomers" element={<SystemGroomers />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
