import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { currentSource } from '../api/sources';
import { useI18n } from '../i18n';
import LanguageSwitcher from './LanguageSwitcher';
import { useAuth } from '../hooks/useAuth';

export default function Layout() {
  const { t } = useI18n();
  const source = currentSource();
  const hasToken = source.hasToken();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2 rounded-md text-sm transition ${
      isActive
        ? 'bg-slate-800 text-white font-medium'
        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
    }`;

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="w-60 bg-slate-900 text-slate-300 flex flex-col flex-shrink-0">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="text-white font-semibold text-base tracking-tight">{t('app.title')}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 uppercase tracking-wider">
            {t('app.subtitle')}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 px-3 mb-2 mt-1">
            {t('nav.section')}
          </div>
          <NavLink to="/" end className={linkClass}>
            <Icon kind="library" />
            素材库
          </NavLink>
          <NavLink to="/tasks" className={linkClass}>
            <Icon kind="tasks" />
            {t('nav.tasks')}
          </NavLink>
          <NavLink to="/keywords" className={linkClass}>
            <Icon kind="keywords" />
            关键词分析
          </NavLink>
          <NavLink to="/search-quick" className={linkClass} title="不入库的即时预览,用来试关键词">
            <Icon kind="search" />
            快速试搜
          </NavLink>
          <NavLink to="/advertiser" className={linkClass}>
            <Icon kind="user" />
            {t('nav.advertiser')}
          </NavLink>
          <NavLink to="/dashboard" className={linkClass}>
            <Icon kind="chart" />
            {t('nav.dashboard')}
          </NavLink>
          <NavLink to="/favorites" className={linkClass}>
            <Icon kind="star" />
            {t('nav.favorites')}
          </NavLink>
        </nav>

        <div className="px-3 py-3 border-t border-slate-800 space-y-3">
          <div className="px-3 text-[10px] uppercase tracking-wider text-slate-500">
            {t('nav.dataSource')}
          </div>
          <div className="px-3 flex items-center justify-between">
            <span className="text-xs text-slate-300 truncate">{source.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                hasToken ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
              }`}
            >
              {hasToken ? 'OK' : 'NO KEY'}
            </span>
          </div>
          <div className="px-3 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              {t('nav.lang')}
            </span>
            <LanguageSwitcher />
          </div>
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={linkClass}>
              <Icon kind="user" />
              账号管理
            </NavLink>
          )}
          <NavLink to="/settings" className={linkClass}>
            <Icon kind="settings" />
            {t('nav.settings')}
          </NavLink>
          {user && (
            <div className="px-3 pt-2 mt-2 border-t border-slate-800">
              <div className="text-[10px] text-slate-500 truncate" title={user.email}>
                {user.name || user.email}
                {user.role === 'admin' && <span className="ml-1 text-amber-400">admin</span>}
              </div>
              <button
                onClick={async () => { await logout(); navigate('/login'); }}
                className="mt-1 text-[11px] text-slate-400 hover:text-white"
              >
                退出登录
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Icon({ kind }: { kind: 'search' | 'user' | 'chart' | 'star' | 'settings' | 'tasks' | 'library' | 'keywords' }) {
  const common = 'w-4 h-4 flex-shrink-0';
  switch (kind) {
    case 'tasks':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="4" rx="1" />
          <rect x="3" y="10" width="18" height="4" rx="1" />
          <rect x="3" y="16" width="18" height="4" rx="1" />
        </svg>
      );
    case 'library':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case 'keywords':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 6h16M4 12h10M4 18h7" strokeLinecap="round" />
        </svg>
      );
    case 'search':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
      );
    case 'user':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 4-7 8-7s8 3 8 7" strokeLinecap="round" />
        </svg>
      );
    case 'chart':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 3v18h18" strokeLinecap="round" />
          <path d="M7 14l4-4 4 4 5-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'star':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6L12 17l-5.4 2.7 1-6L3.2 9.4l6.1-.9L12 3z"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'settings':
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
