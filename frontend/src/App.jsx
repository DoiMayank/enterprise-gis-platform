import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, AuthContext } from './context/AuthContext';
import { useContext } from 'react';
import Login from './pages/Login';
import Register from './pages/Register';
import AssetManagement from './pages/AssetManagement';
import CommandCenter from './pages/CommandCenter';
import MapDashboard from './pages/MapDashboard';
import Analytics from './pages/Analytics';
import DashboardShell from './components/layout/DashboardShell';
import { Toaster } from 'react-hot-toast';

const PrivateRoute = ({ children }) => {
    const { user, loading } = useContext(AuthContext);
    
    if (loading) return <div>Loading...</div>;
    return user ? children : <Navigate to="/login" />;
};

function App() {
    return (
        <AuthProvider>
            <Router>
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    
                    {/* SaaS Dashboard Shell Wrapping all Protected Routes */}
                    <Route path="/" element={<PrivateRoute><DashboardShell /></PrivateRoute>}>
                        {/* Default redirect inside shell */}
                        <Route index element={<Navigate to="/map" replace />} />
                        
                        {/* Nested Routes */}
                        <Route path="map" element={<MapDashboard />} />
                        <Route path="command-center" element={<CommandCenter />} />
                        <Route path="asset-management" element={<AssetManagement />} />
                        
                        {/* Live Recharts Analytics */}
                        <Route path="analytics" element={<Analytics />} />
                    </Route>

                    {/* Default fallback route */}
                    <Route path="*" element={<Navigate to="/login" />} />
                </Routes>
                <Toaster position="top-right" toastOptions={{
                    style: { background: '#1e293b', color: '#fff' }
                }} />
            </Router>
        </AuthProvider>
    );
}

export default App;
