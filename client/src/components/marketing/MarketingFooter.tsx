import { Link } from 'react-router-dom';
import { CONTACT } from './contact';

export default function MarketingFooter() {
  return (
    <footer className="bg-slate-900 text-slate-400">
      <div className="max-w-6xl mx-auto px-5 py-12 grid gap-8 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-7 h-7 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold">
              L
            </span>
            <span className="text-base font-bold text-white">Lookads</span>
          </div>
          <p className="text-xs leading-relaxed">
            Meta 广告情报与选品验证工具
            <br />
            找爆款，从凭感觉到看数据
          </p>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500 mb-3">产品</div>
          <div className="space-y-2 text-sm">
            <a href="/#features" className="block hover:text-white">功能</a>
            <Link to="/pricing" className="block hover:text-white">定价</Link>
            <Link to="/signup" className="block hover:text-white">申请试用</Link>
            <Link to="/login" className="block hover:text-white">登录</Link>
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500 mb-3">联系我们</div>
          <div className="space-y-2 text-sm">
            <div>微信：<span className="font-mono">{CONTACT.wechat}</span></div>
            <a href={CONTACT.telegram} target="_blank" rel="noreferrer" className="block hover:text-white">
              Telegram
            </a>
            <a href={`mailto:${CONTACT.email}`} className="block hover:text-white">{CONTACT.email}</a>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-800">
        <div className="max-w-6xl mx-auto px-5 py-4 text-xs text-slate-500">
          © {new Date().getFullYear()} Lookads. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
