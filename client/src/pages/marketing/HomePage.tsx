import { Link } from 'react-router-dom';
import MarketingNav from '../../components/marketing/MarketingNav';
import MarketingFooter from '../../components/marketing/MarketingFooter';

// 能力亮点 —— 全部为真实/不可证伪的能力陈述,不编造收录量(避免穿帮)
const STATS = [
  { value: 'Meta', label: '官方广告库数据源' },
  { value: '3', label: 'AI 打标引擎' },
  { value: '0–100', label: '爆款热度评分' },
  { value: '每日', label: '独立站销量快照' },
];

const PAIN_POINTS = [
  {
    title: '手动翻广告库，效率太低',
    desc: '一个关键词几百条广告，逐条肉眼看，一天下来眼睛花了也记不住哪条值得跟',
  },
  {
    title: '看不出哪个真在爆',
    desc: '"在投"不等于"在赚钱"。没有量化指标，全凭感觉判断，错过的和踩坑的一样多',
  },
  {
    title: '广告火 ≠ 卖得动',
    desc: '素材跑得猛，店里却不出单的情况太常见。缺少销量侧验证，选品就是赌博',
  },
];

const FEATURES = [
  {
    tag: '批量监控',
    title: '一次提交几十个关键词，自动抓全',
    points: [
      '对接 Meta Ad Library，自动分页抓取全部在投广告',
      '任务队列后台执行，实时进度推送，挂着就行',
      '支持多数据源切换，关键词建议帮你扩词',
    ],
  },
  {
    tag: '热度评分',
    title: '0-100 热度分，一眼分辨爆款 / 常青 / 凉了',
    points: [
      '在投天数、素材数量、DPA / CTA 信号综合计算',
      '内置筛选预设：🔥 热度≥60 爆款、常青 90 天+、近 7 天仍在投',
      '同主页广告聚合分析，看广告主的整体投放强度',
    ],
  },
  {
    tag: 'AI 打标',
    title: 'LLM 自动识别品类、卖点、受众',
    points: [
      '支持 OpenAI / Gemini / DeepSeek，用你自己的 key',
      '广告入库即自动打标，素材库按标签秒筛',
      '深度分析模式：单条广告拆解投放策略与文案套路',
    ],
  },
  {
    tag: '销量验证',
    title: '独立站销量快照，火不火 × 卖不卖交叉验证',
    points: [
      '自动识别落地页的 Shopify 店铺，抓取商品与上新',
      '定时快照追踪销量变化趋势，曲线说话',
      '广告热度 + 店铺动销双指标，过滤"假爆款"',
    ],
  },
];

const STEPS = [
  { n: '01', title: '提交关键词', desc: '按品类 / 竞品 / 卖点批量提交' },
  { n: '02', title: '自动抓取打标', desc: '抓全广告，AI 自动分类' },
  { n: '03', title: '筛选爆款', desc: '热度分 + 预设筛选直达候选' },
  { n: '04', title: '销量验证', desc: '独立站快照确认真出单' },
];

const AUDIENCES = [
  {
    title: '跨境独立站卖家',
    desc: '盯紧同行在投什么、什么在爆，上新跟品快人一步',
  },
  {
    title: '广告投手',
    desc: '拆解高热度素材的文案、形式、落地页套路，做出更能跑量的创意',
  },
  {
    title: '选品团队',
    desc: '用热度分和销量快照建立选品流水线，告别拍脑袋开品',
  },
];

const FAQS = [
  {
    q: '数据从哪里来？',
    a: '广告数据来自 Meta Ad Library（Facebook 官方公开广告库），销量数据来自独立站公开接口，全部合规公开渠道。',
  },
  {
    q: '需要自己的 API key 吗？',
    a: '需要。广告抓取和 AI 打标使用你自己的数据源 / LLM key，在设置页一次配置即可，key 加密存储在服务端。',
  },
  {
    q: '支持哪些国家 / 地区的广告？',
    a: '支持 Meta Ad Library 覆盖的全部地区，可按国家筛选，欧美市场数据最全。',
  },
  {
    q: '数据多久更新？',
    a: '任务提交即抓取最新数据；独立站销量快照默认每天自动更新一次。',
  },
  {
    q: '怎么开通账号？',
    a: '目前采用邀请制。点击"申请试用"留下联系方式，或直接通过微信 / Telegram 联系我们，通常 1 个工作日内开通。',
  },
];

// 爆款热度榜单 —— 仪表盘风格 mock,纯 CSS 无图片依赖
const HEAT_RANK = [
  { tag: '美妆个护', heat: 87, active: true },
  { tag: '宠物用品', heat: 76, active: true },
  { tag: '家居灯饰', heat: 64, active: true },
  { tag: '户外运动', heat: 58, active: true },
  { tag: '配饰', heat: 52, active: false },
  { tag: '母婴玩具', heat: 43, active: true },
  { tag: '3C 数码', heat: 31, active: false },
];

function heatBar(h: number) {
  if (h >= 70) return 'bg-gradient-to-r from-rose-500 to-orange-400';
  if (h >= 50) return 'bg-gradient-to-r from-amber-500 to-amber-400';
  return 'bg-slate-300';
}

function HeroMock() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-300/50 overflow-hidden text-left">
      <div className="flex items-center gap-2 px-6 py-3.5 border-b border-slate-100 bg-slate-50">
        <span className="w-3 h-3 rounded-full bg-rose-400" />
        <span className="w-3 h-3 rounded-full bg-amber-400" />
        <span className="w-3 h-3 rounded-full bg-emerald-400" />
        <span className="ml-3 text-sm text-slate-400 font-mono">lookads — 爆款热度榜</span>
      </div>

      {/* 指标行 */}
      <div className="flex gap-12 px-8 py-6 border-b border-slate-100">
        <div>
          <div className="text-3xl font-bold tabular-nums text-slate-900">12,840</div>
          <div className="text-xs text-slate-400 mt-1">在投广告</div>
        </div>
        <div>
          <div className="text-3xl font-bold tabular-nums text-brand-600">+18%</div>
          <div className="text-xs text-slate-400 mt-1">本周热度</div>
        </div>
        <div>
          <div className="text-3xl font-bold tabular-nums text-slate-900">2,156</div>
          <div className="text-xs text-slate-400 mt-1">监控独立站</div>
        </div>
      </div>

      {/* 榜单 */}
      <div className="px-4 py-3">
        {HEAT_RANK.map((r, i) => (
          <div key={r.tag} className="flex items-center gap-4 px-4 py-3.5">
            <span
              className={`w-6 h-6 flex items-center justify-center rounded-md text-xs font-bold tabular-nums flex-shrink-0 ${
                i < 3 ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {i + 1}
            </span>
            <span className="w-24 text-base font-medium text-slate-700 flex-shrink-0">{r.tag}</span>
            <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${heatBar(r.heat)}`} style={{ width: `${r.heat}%` }} />
            </div>
            <span className="w-8 text-base font-bold tabular-nums text-slate-800 text-right flex-shrink-0">
              {r.heat}
            </span>
            <span
              className={`w-10 text-center text-xs px-2 py-0.5 rounded flex-shrink-0 ${
                r.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {r.active ? '在投' : '已停'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingNav />

      {/* 1. Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-brand-50 via-white to-white pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-5 pt-16 pb-20 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-100 text-brand-700 text-xs font-medium rounded-full mb-5">
            Meta 广告情报 · AI 打标 · 销量验证
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight mb-5">
            3 分钟找到
            <br />
            正在爆量的 <span className="text-brand-600">Meta 广告</span>
          </h1>
          <p className="text-lg text-slate-600 leading-relaxed mb-8">
            批量抓取 Facebook 广告库 → AI 自动打标分类 → 独立站销量验证。
            <br />
            跨境选品，从凭感觉到看数据。
          </p>
          <div className="flex flex-wrap gap-3 justify-center mb-14">
            <Link
              to="/signup"
              className="px-6 py-3 bg-brand-600 text-white font-semibold rounded-lg hover:bg-brand-700 shadow-lg shadow-brand-200"
            >
              申请试用
            </Link>
            <Link
              to="/pricing"
              className="px-6 py-3 border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50"
            >
              查看定价
            </Link>
          </div>
          <HeroMock />
        </div>
      </section>

      {/* 2. 痛点 */}
      <section className="max-w-6xl mx-auto px-5 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold text-center mb-3">手动盯广告库的时代该结束了</h2>
        <p className="text-slate-500 text-center mb-10">每个做跨境的人都踩过这三个坑</p>
        <div className="grid sm:grid-cols-3 gap-6">
          {PAIN_POINTS.map((p) => (
            <div key={p.title} className="border border-slate-200 rounded-xl p-6 bg-slate-50/50">
              <div className="text-base font-semibold mb-2">{p.title}</div>
              <p className="text-sm text-slate-600 leading-relaxed">{p.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. 核心功能 */}
      <section id="features" className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-6xl mx-auto px-5 py-16 space-y-14">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">从抓取到验证，一条流水线</h2>
            <p className="text-slate-500">四个核心能力，覆盖选品调研全流程</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {FEATURES.map((f) => (
              <div key={f.tag} className="bg-white border border-slate-200 rounded-xl p-7">
                <div className="inline-block px-2.5 py-1 bg-brand-50 text-brand-700 text-xs font-semibold rounded mb-4">
                  {f.tag}
                </div>
                <h3 className="text-lg font-bold mb-4">{f.title}</h3>
                <ul className="space-y-2.5">
                  {f.points.map((pt) => (
                    <li key={pt} className="flex gap-2.5 text-sm text-slate-600 leading-relaxed">
                      <span className="text-brand-500 mt-0.5 flex-shrink-0">✓</span>
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. 工作流程 */}
      <section className="max-w-6xl mx-auto px-5 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold text-center mb-12">四步出结果</h2>
        <div className="grid sm:grid-cols-4 gap-6">
          {STEPS.map((s, i) => (
            <div key={s.n} className="relative">
              <div className="text-3xl font-bold text-brand-200 font-mono mb-2">{s.n}</div>
              <div className="font-semibold mb-1">{s.title}</div>
              <p className="text-sm text-slate-500">{s.desc}</p>
              {i < STEPS.length - 1 && (
                <div className="hidden sm:block absolute top-4 -right-3 text-slate-300 text-xl">→</div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 5. 数据亮点 */}
      <section className="bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto px-5 py-14 grid grid-cols-2 sm:grid-cols-4 gap-8 text-center">
          {STATS.map((s) => (
            <div key={s.label}>
              <div className="text-3xl font-bold text-brand-400 font-mono mb-1">{s.value}</div>
              <div className="text-sm text-slate-400">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. 适合谁 */}
      <section className="max-w-6xl mx-auto px-5 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold text-center mb-12">谁在用 Lookads</h2>
        <div className="grid sm:grid-cols-3 gap-6">
          {AUDIENCES.map((a) => (
            <div key={a.title} className="border border-slate-200 rounded-xl p-6 text-center hover:border-brand-300 hover:shadow-md transition">
              <div className="font-semibold mb-2">{a.title}</div>
              <p className="text-sm text-slate-600 leading-relaxed">{a.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. FAQ */}
      <section className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-3xl mx-auto px-5 py-16">
          <h2 className="text-2xl sm:text-3xl font-bold text-center mb-10">常见问题</h2>
          <div className="space-y-3">
            {FAQS.map((f) => (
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

      {/* 8. 底部 CTA */}
      <section className="max-w-6xl mx-auto px-5 py-20 text-center">
        <h2 className="text-2xl sm:text-3xl font-bold mb-4">下一个爆款，别再靠运气</h2>
        <p className="text-slate-500 mb-8">申请试用，今天就开始用数据选品</p>
        <Link
          to="/signup"
          className="inline-block px-8 py-3.5 bg-brand-600 text-white font-semibold rounded-lg hover:bg-brand-700 shadow-lg shadow-brand-200"
        >
          申请试用
        </Link>
      </section>

      {/* 9. Footer */}
      <MarketingFooter />
    </div>
  );
}
