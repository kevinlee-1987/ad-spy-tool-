import { Link } from 'react-router-dom';
import MarketingNav from '../../components/marketing/MarketingNav';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import ContactCard from '../../components/marketing/ContactCard';

interface Plan {
  name: string;
  price: string;
  priceNote: string;
  highlight?: boolean;
  cta: string;
  features: string[];
}

// 价格为占位,最终数字待定
const PLANS: Plan[] = [
  {
    name: '试用版',
    price: '免费',
    priceNote: '7 天',
    cta: '申请试用',
    features: [
      '关键词任务 5 个/天',
      '广告入库 1,000 条',
      'AI 打标 100 条',
      '独立站监控 3 个',
      '1 个席位',
    ],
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
  {
    q: '可以开发票吗？',
    a: '可以，联系我们开通时说明开票信息即可。',
  },
  {
    q: '数据源和 AI 的 API key 算谁的？',
    a: '使用你自己的 key（SearchApi / OpenAI 等），费用由对应平台直接收取，Lookads 只收工具使用费。这样数据用量完全透明。',
  },
  {
    q: '可以中途升级套餐吗？',
    a: '可以，按剩余天数折算差价，联系我们处理。',
  },
  {
    q: '团队版的席位可以换人吗？',
    a: '可以，管理员可在后台自助管理成员账号。',
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingNav />

      <section className="max-w-6xl mx-auto px-5 pt-16 pb-12 text-center">
        <h1 className="text-3xl sm:text-4xl font-bold mb-4">简单透明的定价</h1>
        <p className="text-slate-500">先试用，合适再开通。所有套餐都包含全部核心功能</p>
      </section>

      <section className="max-w-6xl mx-auto px-5 pb-16 grid md:grid-cols-3 gap-6 items-start">
        {PLANS.map((p) => (
          <div
            key={p.name}
            className={`rounded-2xl border p-7 relative ${
              p.highlight
                ? 'border-brand-500 shadow-xl shadow-brand-100 md:-mt-3 md:pb-10'
                : 'border-slate-200'
            }`}
          >
            {p.highlight && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-brand-600 text-white text-xs font-semibold rounded-full">
                最受欢迎
              </div>
            )}
            <div className="text-sm font-semibold text-slate-500 mb-2">{p.name}</div>
            <div className="flex items-baseline gap-1 mb-6">
              <span className="text-4xl font-bold">{p.price}</span>
              <span className="text-slate-400 text-sm">{p.priceNote}</span>
            </div>
            <Link
              to="/signup"
              className={`block text-center px-4 py-2.5 rounded-lg font-semibold text-sm mb-6 ${
                p.highlight
                  ? 'bg-brand-600 text-white hover:bg-brand-700'
                  : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {p.cta}
            </Link>
            <ul className="space-y-2.5">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm text-slate-600">
                  <span className="text-brand-500 flex-shrink-0">✓</span>
                  {f}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-3xl mx-auto px-5 py-14">
          <h2 className="text-xl font-bold text-center mb-8">定价相关问题</h2>
          <div className="space-y-3">
            {PRICING_FAQS.map((f) => (
              <details key={f.q} className="group bg-white border border-slate-200 rounded-lg">
                <summary className="px-5 py-4 cursor-pointer font-medium text-sm flex items-center justify-between list-none">
                  {f.q}
                  <span className="text-slate-400 group-open:rotate-45 transition-transform text-lg">+</span>
                </summary>
                <p className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-5 py-14">
        <h2 className="text-xl font-bold text-center mb-2">直接联系我们开通</h2>
        <p className="text-sm text-slate-500 text-center mb-8">说明你的团队规模和用途，通常 1 个工作日内回复</p>
        <ContactCard />
      </section>

      <MarketingFooter />
    </div>
  );
}
