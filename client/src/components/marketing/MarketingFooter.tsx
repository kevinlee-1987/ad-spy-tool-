import { Link } from 'react-router-dom';
import { CONTACT } from './contact';

export default function MarketingFooter() {
  return (
    <footer className="bg-slate-950 text-slate-400">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-3">
        <div>
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 font-bold text-white">
              L
            </span>
            <span className="text-base font-bold text-white">Lookads</span>
          </div>
          <p className="text-sm leading-relaxed text-slate-500">
            Meta 广告情报与选品验证工具
            <br />
            找爆款，从凭感觉到看数据
          </p>
        </div>
        <div>
          <div className="mb-4 text-sm font-semibold text-slate-300">产品</div>
          <div className="space-y-2.5 text-sm">
            <a href="/#features" className="block transition-colors hover:text-white">功能</a>
            <Link to="/pricing" className="block transition-colors hover:text-white">定价</Link>
            <Link to="/signup" className="block transition-colors hover:text-white">申请试用</Link>
            <Link to="/login" className="block transition-colors hover:text-white">登录</Link>
          </div>
        </div>
        <div>
          <div className="mb-4 text-sm font-semibold text-slate-300">联系我们</div>
          <div className="space-y-2.5 text-sm">
            <div>微信：<span className="font-mono text-slate-300">{CONTACT.wechat}</span></div>
            <a href={CONTACT.telegram} target="_blank" rel="noreferrer" className="block transition-colors hover:text-white">
              Telegram
            </a>
            <a href={`mailto:${CONTACT.email}`} className="block transition-colors hover:text-white">
              {CONTACT.email}
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-800/80">
        <div className="mx-auto max-w-6xl px-5 py-5 text-xs text-slate-500">
          © {new Date().getFullYear()} Lookads. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
