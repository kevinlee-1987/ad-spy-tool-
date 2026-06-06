import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export default function MarketingNav() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-lg">
            L
          </span>
          <span className="text-lg font-bold text-slate-900 tracking-tight">Lookads</span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2 text-sm">
          <a
            href="/#features"
            className="hidden sm:block px-3 py-2 text-slate-600 hover:text-slate-900 rounded-md"
          >
            功能
          </a>
          <Link to="/pricing" className="px-3 py-2 text-slate-600 hover:text-slate-900 rounded-md">
            定价
          </Link>
          {user ? (
            <Link
              to="/library"
              className="ml-2 px-4 py-2 bg-brand-600 text-white font-medium rounded-lg hover:bg-brand-700"
            >
              进入控制台
            </Link>
          ) : (
            <>
              <Link to="/login" className="px-3 py-2 text-slate-600 hover:text-slate-900 rounded-md">
                登录
              </Link>
              <Link
                to="/signup"
                className="ml-2 px-4 py-2 bg-brand-600 text-white font-medium rounded-lg hover:bg-brand-700"
              >
                申请试用
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
