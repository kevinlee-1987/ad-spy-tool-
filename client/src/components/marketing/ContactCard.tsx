import { CONTACT } from './contact';

// 微信 / Telegram / 邮箱联系卡片,signup 引导和定价页共用
export default function ContactCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'sm:grid-cols-3'}`}>
      <div className="border border-slate-200 rounded-lg p-4 bg-white">
        <div className="text-xs font-medium text-slate-500 mb-1">微信</div>
        {CONTACT.wechatQrUrl ? (
          <img src={CONTACT.wechatQrUrl} alt="微信二维码" className="w-28 h-28 rounded" />
        ) : (
          <div className="text-sm font-mono text-slate-900 select-all">{CONTACT.wechat}</div>
        )}
      </div>
      <div className="border border-slate-200 rounded-lg p-4 bg-white">
        <div className="text-xs font-medium text-slate-500 mb-1">Telegram</div>
        <a
          href={CONTACT.telegram}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-brand-600 hover:underline break-all"
        >
          {CONTACT.telegram.replace('https://', '')}
        </a>
      </div>
      <div className="border border-slate-200 rounded-lg p-4 bg-white">
        <div className="text-xs font-medium text-slate-500 mb-1">邮箱</div>
        <a href={`mailto:${CONTACT.email}`} className="text-sm text-brand-600 hover:underline break-all">
          {CONTACT.email}
        </a>
      </div>
    </div>
  );
}
