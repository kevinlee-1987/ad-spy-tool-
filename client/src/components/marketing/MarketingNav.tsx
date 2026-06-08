import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export default function MarketingNav() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-base font-bold text-white shadow-sm">
            L
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">Lookads</span>
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          <a
            href="/#features"
            className="hidden rounded-lg px-3 py-2 text-slate-600 transition-colors hover:text-slate-900 sm:block"
          >
            功能
          </a>
          <Link
            to="/pricing"
            className="rounded-lg px-3 py-2 text-slate-600 transition-colors hover:text-slate-900"
          >
            定价
          </Link>
          {user ? (
            <Link
              to="/library"
              className="ml-2 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white transition-all hover:bg-brand-700 active:scale-[0.98]"
            >
              进入控制台
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3 py-2 text-slate-600 transition-colors hover:text-slate-900"
              >
                登录
              </Link>
              <Link
                to="/signup"
                className="ml-2 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white shadow-sm transition-all hover:bg-brand-700 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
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
