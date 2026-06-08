import { Link } from 'react-router-dom';
import {
  MagnifyingGlass,
  Gauge,
  Sparkle,
  Storefront,
  DownloadSimple,
  FunnelSimple,
  SealCheck,
  Megaphone,
  UsersThree,
  ArrowRight,
  Plus,
} from '@phosphor-icons/react';
import MarketingNav from '../../components/marketing/MarketingNav';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import HeatBoard from '../../components/marketing/HeatBoard';
import Reveal from '../../components/marketing/Reveal';

// 能力陈述：全部为真实/不可证伪，不编造收录量（避免穿帮）
const CAPABILITIES = [
  { value: 'Meta', label: '官方广告库数据源' },
  { value: '3', label: 'AI 打标引擎可选' },
  { value: '0-100', label: '爆款热度评分' },
  { value: '每日', label: '独立站销量快照' },
];

const PAIN_POINTS = [
  { t: '手动翻广告库，效率太低', d: '一个关键词几百条广告，肉眼逐条看，一天下来眼睛花了也记不住哪条值得跟。' },
  { t: '看不出哪个真在爆', d: '“在投”不等于“在赚钱”。没有量化指标，全凭感觉判断，错过的和踩坑的一样多。' },
  { t: '广告火 ≠ 卖得动', d: '素材跑得猛、店里却不出单太常见。缺少销量侧验证，选品就是赌博。' },
];

const FEATURES = [
  {
    key: 'heat',
    icon: Gauge,
    tag: '热度评分',
    title: '0-100 热度分，一眼分清爆款 / 常青 / 凉了',
    desc: '在投天数、素材数量、DPA 与 CTA 信号综合计算，内置爆款、常青、近 7 天在投筛选预设。',
    span: 'md:col-span-4',
    accent: true,
  },
  {
    key: 'tag',
    icon: Sparkle,
    tag: 'AI 打标',
    title: 'LLM 自动识别品类、卖点、受众',
    desc: 'OpenAI / Gemini / DeepSeek 任选，用自己的 key，入库即打标。',
    span: 'md:col-span-2',
    tint: true,
  },
  {
    key: 'monitor',
    icon: MagnifyingGlass,
    tag: '批量监控',
    title: '几十个关键词一次提交，自动抓全',
    desc: '对接 Meta 广告库自动分页，任务队列后台执行，实时进度推送，挂着就行。',
    span: 'md:col-span-3',
  },
  {
    key: 'sales',
    icon: Storefront,
    tag: '销量验证',
    title: '独立站销量快照，交叉验证真假爆款',
    desc: '识别落地页 Shopify 店铺抓商品上新，定时快照追踪趋势，过滤“假爆款”。',
    span: 'md:col-span-3',
  },
];

const STEPS = [
  { icon: MagnifyingGlass, t: '提交关键词', d: '按品类 / 竞品 / 卖点批量提交' },
  { icon: DownloadSimple, t: '抓取打标', d: '抓全在投广告，AI 自动分类' },
  { icon: FunnelSimple, t: '筛选爆款', d: '热度分 + 预设筛选直达候选' },
  { icon: SealCheck, t: '销量验证', d: '独立站快照确认真出单' },
];

const AUDIENCES = [
  { icon: Storefront, t: '跨境独立站卖家', d: '盯紧同行在投什么、什么在爆，上新跟品快人一步。' },
  { icon: Megaphone, t: '广告投手', d: '拆解高热素材的文案、形式、落地页套路，做出更能跑量的创意。' },
  { icon: UsersThree, t: '选品团队', d: '用热度分和销量快照建立选品流水线，告别拍脑袋开品。' },
];

const FAQS = [
  { q: '数据从哪里来？', a: '广告数据来自 Meta Ad Library（Facebook 官方公开广告库），销量数据来自独立站公开接口，全部合规公开渠道。' },
  { q: '需要自己的 API key 吗？', a: '需要。广告抓取和 AI 打标使用你自己的数据源 / LLM key，在设置页一次配置即可，key 加密存储在服务端。' },
  { q: '支持哪些国家 / 地区的广告？', a: '支持 Meta Ad Library 覆盖的全部地区，可按国家筛选，欧美市场数据最全。' },
  { q: '数据多久更新？', a: '任务提交即抓取最新数据；独立站销量快照默认每天自动更新一次。' },
  { q: '怎么开通账号？', a: '目前采用邀请制。点击“申请试用”留下联系方式，或直接通过微信 / Telegram 联系我们，通常 1 个工作日内开通。' },
];

const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-brand-glow transition-all duration-200 hover:bg-brand-700 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]';
const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-all duration-200 hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98]';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingNav />

      {/* 1. Hero — 非对称分栏：左文案 / 右真实热度看板 */}
      <section className="relative overflow-hidden border-b border-slate-100">
        <div className="marketing-aurora pointer-events-none absolute inset-0" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 md:grid-cols-2 md:gap-10 md:pb-24 md:pt-20">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3.5 py-1.5 text-xs font-medium text-brand-700">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                Meta 广告情报 · AI 打标 · 销量验证
              </span>
            </Reveal>
            <Reveal delay={0.06}>
              <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
                3 分钟锁定正在
                <br />
                爆量的 <span className="text-brand-600">Meta 广告</span>
              </h1>
            </Reveal>
            <Reveal delay={0.12}>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-slate-600">
                批量抓取广告库，AI 自动打标，独立站销量交叉验证。跨境选品，从凭感觉到看数据。
              </p>
            </Reveal>
            <Reveal delay={0.18}>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/signup" className={btnPrimary}>
                  申请试用
                  <ArrowRight size={16} weight="bold" />
                </Link>
                <Link to="/pricing" className={btnGhost}>
                  查看定价
                </Link>
              </div>
            </Reveal>
          </div>

          <Reveal delay={0.1} y={28}>
            <HeatBoard />
          </Reveal>
        </div>
      </section>

      {/* 2. 能力条 — 紧贴 hero 下方，细线分隔而非卡片 */}
      <section className="border-b border-slate-100 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-y divide-slate-100 px-5 md:grid-cols-4 md:divide-y-0">
          {CAPABILITIES.map((c) => (
            <div key={c.label} className="px-2 py-7 text-center md:px-6">
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900">{c.value}</div>
              <div className="mt-1 text-xs text-slate-500">{c.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. 痛点 — 编辑式 2 栏：左标题 / 右问题清单（非三等卡） */}
      <section className="mx-auto max-w-6xl px-5 py-20 md:py-24">
        <div className="grid gap-12 md:grid-cols-12 md:gap-16">
          <Reveal className="md:col-span-5">
            <h2 className="text-3xl font-bold tracking-tight">手动盯广告库的时代，该结束了</h2>
            <p className="mt-4 max-w-sm leading-relaxed text-slate-500">
              每个做跨境的人都在这三件事上反复消耗时间和判断力。
            </p>
          </Reveal>
          <div className="md:col-span-7">
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {PAIN_POINTS.map((p, i) => (
                <Reveal key={p.t} delay={i * 0.08}>
                  <div className="flex gap-5 py-6">
                    <span className="mt-0.5 font-mono text-sm font-semibold text-slate-300 tabular-nums">
                      0{i + 1}
                    </span>
                    <div>
                      <div className="text-base font-semibold text-slate-900">{p.t}</div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{p.d}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. 核心功能 — bento，错落尺寸 + 局部视觉变化 */}
      <section id="features" className="border-y border-slate-100 bg-slate-50/60">
        <div className="mx-auto max-w-6xl px-5 py-20 md:py-24">
          <Reveal>
            <h2 className="max-w-2xl text-3xl font-bold tracking-tight">
              从抓取到验证，串成一条选品流水线
            </h2>
            <p className="mt-4 max-w-md leading-relaxed text-slate-500">
              四个核心能力，覆盖调研全流程，每一步的输出都是下一步的输入。
            </p>
          </Reveal>

          <div className="mt-12 grid gap-4 md:grid-cols-6">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <Reveal
                  key={f.key}
                  delay={i * 0.07}
                  className={`${f.span} group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-7 transition-shadow hover:shadow-card-soft`}
                >
                  {f.tint && <div className="absolute inset-0 -z-0 bg-gradient-to-br from-brand-50 to-transparent" />}
                  <div className="relative">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
                        <Icon size={20} weight="bold" />
                      </span>
                      <span className="text-xs font-semibold text-brand-600">{f.tag}</span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold leading-snug text-slate-900">{f.title}</h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-500">{f.desc}</p>

                    {f.accent && (
                      <div className="mt-6 space-y-2">
                        {[88, 64, 41].map((w, k) => (
                          <div key={k} className="flex items-center gap-3">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-amber-300"
                                style={{ width: `${w}%` }}
                              />
                            </div>
                            <span className="w-6 text-right font-mono text-xs font-semibold tabular-nums text-slate-400">
                              {w}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. 流水线 — 横向连接步骤，钴蓝浅底，区别于卡片家族 */}
      <section className="mx-auto max-w-6xl px-5 py-20 md:py-24">
        <Reveal>
          <h2 className="text-center text-3xl font-bold tracking-tight">四步，从关键词到可下手的候选</h2>
        </Reveal>
        <div className="relative mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {/* 桌面端连接线 */}
          <div className="pointer-events-none absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-transparent via-brand-200 to-transparent lg:block" />
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal key={s.t} delay={i * 0.1} className="relative text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-brand-100 bg-white text-brand-600 shadow-sm">
                  <Icon size={24} weight="bold" />
                </div>
                <div className="mt-4 font-semibold text-slate-900">{s.t}</div>
                <p className="mt-1 text-sm text-slate-500">{s.d}</p>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 6. 谁在用 — 无边框图标三列，divide 区分，区别于 bento 卡片 */}
      <section className="border-y border-slate-100 bg-slate-50/60">
        <div className="mx-auto max-w-6xl px-5 py-20 md:py-24">
          <Reveal>
            <h2 className="text-center text-3xl font-bold tracking-tight">谁在用 Lookads</h2>
          </Reveal>
          <div className="mt-12 grid gap-10 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-slate-200">
            {AUDIENCES.map((a, i) => {
              const Icon = a.icon;
              return (
                <Reveal key={a.t} delay={i * 0.08} className="sm:px-8">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-600/10 text-brand-600">
                    <Icon size={24} weight="bold" />
                  </span>
                  <div className="mt-5 text-lg font-bold text-slate-900">{a.t}</div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-500">{a.d}</p>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. FAQ */}
      <section className="mx-auto max-w-3xl px-5 py-20 md:py-24">
        <Reveal>
          <h2 className="text-center text-3xl font-bold tracking-tight">常见问题</h2>
        </Reveal>
        <div className="mt-10 space-y-3">
          {FAQS.map((f, i) => (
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
      </section>

      {/* 8. 收尾 CTA — 全页唯一暗色时刻，向下汇入暗色页脚 */}
      <section className="relative overflow-hidden bg-slate-950">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_50%_0%,rgba(13,87,224,0.35),transparent_60%)]" />
        <div className="relative mx-auto max-w-3xl px-5 py-24 text-center">
          <Reveal>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              下一个爆款，别再靠运气
            </h2>
            <p className="mx-auto mt-4 max-w-md leading-relaxed text-slate-400">
              申请试用，今天就开始用数据选品。邀请制开通，通常 1 个工作日内回复。
            </p>
            <Link
              to="/signup"
              className="mt-9 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-semibold text-slate-900 shadow-brand-glow transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
            >
              申请试用
              <ArrowRight size={16} weight="bold" />
            </Link>
          </Reveal>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
