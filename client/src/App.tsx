import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import SearchPage from './pages/SearchPage';
import TasksPage from './pages/TasksPage';
import LibraryPage from './pages/LibraryPage';
import KeywordsPage from './pages/KeywordsPage';
import AdvertiserPage from './pages/AdvertiserPage';
import DashboardPage from './pages/DashboardPage';
import FavoritesPage from './pages/FavoritesPage';
import SettingsPage from './pages/SettingsPage';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import HomePage from './pages/marketing/HomePage';
import PricingPage from './pages/marketing/PricingPage';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { SettingsProvider } from './hooks/useSettings';

// 路由切换后滚回页顶(React Router 默认保留滚动位置,会导致换页停在半截)
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// `/` 按登录态分流:已登录直接进应用,未登录看营销首页
function HomeGate() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/library" replace />;
  return <HomePage />;
}

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        加载中...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/search-quick" element={<SearchPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/keywords" element={<KeywordsPage />} />
        <Route path="/advertiser" element={<AdvertiserPage />} />
        <Route path="/advertiser/:pageId" element={<AdvertiserPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/favorites" element={<FavoritesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={user.role === 'admin' ? <AdminPage /> : <Navigate to="/library" replace />} />
        <Route path="*" element={<Navigate to="/library" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<HomeGate />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/login" element={<LoginPage mode="login" />} />
          <Route path="/signup" element={<LoginPage mode="signup" />} />
          <Route path="/*" element={<ProtectedRoutes />} />
        </Routes>
      </SettingsProvider>
    </AuthProvider>
  );
}
