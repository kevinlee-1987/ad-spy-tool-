import { WechatLogo, TelegramLogo, EnvelopeSimple } from '@phosphor-icons/react';
import { CONTACT } from './contact';

// 微信 / Telegram / 邮箱联系卡片，signup 引导和定价页共用
export default function ContactCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'sm:grid-cols-3'}`}>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <WechatLogo size={15} weight="fill" className="text-emerald-500" />
          微信
        </div>
        {CONTACT.wechatQrUrl ? (
          <img src={CONTACT.wechatQrUrl} alt="微信二维码" className="h-28 w-28 rounded-lg" />
        ) : (
          <div className="select-all font-mono text-sm text-slate-900">{CONTACT.wechat}</div>
        )}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <TelegramLogo size={15} weight="fill" className="text-sky-500" />
          Telegram
        </div>
        <a
          href={CONTACT.telegram}
          target="_blank"
          rel="noreferrer"
          className="break-all text-sm text-brand-600 hover:underline"
        >
          {CONTACT.telegram.replace('https://', '')}
        </a>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <EnvelopeSimple size={15} weight="fill" className="text-brand-500" />
          邮箱
        </div>
        <a href={`mailto:${CONTACT.email}`} className="break-all text-sm text-brand-600 hover:underline">
          {CONTACT.email}
        </a>
      </div>
    </div>
  );
}
