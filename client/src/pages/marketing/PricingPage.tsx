import { Link } from 'react-router-dom';
import { Check, Plus } from '@phosphor-icons/react';
import MarketingNav from '../../components/marketing/MarketingNav';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import ContactCard from '../../components/marketing/ContactCard';
import Reveal from '../../components/marketing/Reveal';

interface Plan {
  name: string;
  price: string;
  priceNote: string;
  highlight?: boolean;
  cta: string;
  features: string[];
}

// 价格为占位，最终数字待定
const PLANS: Plan[] = [
  {
    name: '试用版',
    price: '免费',
    priceNote: '7 天',
    cta: '申请试用',
    features: ['关键词任务 5 个/天', '广告入库 1,000 条', 'AI 打标 100 条', '独立站监控 3 个', '1 个席位'],
  },
  {
    name: '专业版',
    price: '¥299',
    priceNote: '/月',
    highlight: true,
    cta: '联系开通',
    features: [
      '关键词任务 50 个/天',
      '广告入库 50,000 条',
      'AI 打标 10,000 条/月',
      '独立站监控 30 个',
      '销量快照每日更新',
      'CSV 导出',
      '1 个席位',
    ],
  },
  {
    name: '团队版',
    price: '¥899',
    priceNote: '/月',
    cta: '联系开通',
    features: [
      '关键词任务不限',
      '广告入库不限',
      'AI 打标不限',
      '独立站监控 100 个',
      '销量快照每日更新',
      'CSV 导出',
      '5 个席位',
    ],
  },
];

const PRICING_FAQS = [
  { q: '可以开发票吗？', a: '可以，联系我们开通时说明开票信息即可。' },
  {
    q: '数据源和 AI 的 API key 算谁的？',
    a: '使用你自己的 key（SearchApi / OpenAI 等），费用由对应平台直接收取，Lookads 只收工具使用费。这样数据用量完全透明。',
  },
  { q: '可以中途升级套餐吗？', a: '可以，按剩余天数折算差价，联系我们处理。' },
  { q: '团队版的席位可以换人吗？', a: '可以，管理员可在后台自助管理成员账号。' },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingNav />

      <section className="relative overflow-hidden border-b border-slate-100">
        <div className="marketing-aurora pointer-events-none absolute inset-0" />
        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-16 text-center">
          <Reveal>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">简单透明的定价</h1>
            <p className="mt-4 text-slate-500">先试用，合适再开通。所有套餐都包含全部核心功能。</p>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-start gap-6 px-5 py-16 md:grid-cols-3">
        {PLANS.map((p, i) => (
          <Reveal
            key={p.name}
            delay={i * 0.08}
            className={`relative rounded-2xl p-7 ${
              p.highlight
                ? 'border-2 border-brand-500 bg-white shadow-brand-glow md:-mt-3 md:pb-10'
                : 'border border-slate-200 bg-white'
            }`}
          >
            {p.highlight && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white">
                最受欢迎
              </div>
            )}
            <div className="text-sm font-semibold text-slate-500">{p.name}</div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-4xl font-extrabold tracking-tight">{p.price}</span>
              <span className="text-sm text-slate-400">{p.priceNote}</span>
            </div>
            <Link
              to="/signup"
              className={`mt-6 block rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition-all active:scale-[0.98] ${
                p.highlight
                  ? 'bg-brand-600 text-white hover:bg-brand-700'
                  : 'border border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {p.cta}
            </Link>
            <ul className="mt-6 space-y-3">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-slate-600">
                  <Check size={16} weight="bold" className="mt-0.5 flex-shrink-0 text-brand-600" />
                  {f}
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </section>

      <section className="border-y border-slate-100 bg-slate-50/60">
        <div className="mx-auto max-w-3xl px-5 py-16">
          <Reveal>
            <h2 className="text-center text-2xl font-bold tracking-tight">定价相关问题</h2>
          </Reveal>
          <div className="mt-8 space-y-3">
            {PRICING_FAQS.map((f, i) => (
              <Reveal key={f.q} delay={i * 0.05}>
                <details className="group rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-medium text-slate-900">
                    {f.q}
                    <Plus
                      size={18}
                      className="flex-shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-45"
                    />
                  </summary>
                  <p className="px-5 pb-4 text-sm leading-relaxed text-slate-500">{f.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-16">
        <Reveal>
          <h2 className="text-center text-2xl font-bold tracking-tight">直接联系我们开通</h2>
          <p className="mx-auto mt-2 max-w-md text-center text-sm text-slate-500">
            说明你的团队规模和用途，通常 1 个工作日内回复。
          </p>
        </Reveal>
        <div className="mt-8">
          <ContactCard />
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
