import React from 'react';
import { AuthProvider } from './pages/auth/context/AuthContext';
import ProtectedRoute from './pages/auth/components/ProtectedRoute';
import HospitalDashboard from './pages/dashboard/components/HospitalDashboard';
import Login from './pages/auth/components/Login';

const AppContent: React.FC = () => {
  return (
    <ProtectedRoute>
      <HospitalDashboard />
    </ProtectedRoute>
  );
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
};

export default App;
