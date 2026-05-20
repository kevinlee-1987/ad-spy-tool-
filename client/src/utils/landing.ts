// 从落地页 URL 推断广告主类型:独立站 vs Amazon vs 其他 marketplace
// 给跨境电商竞品分析用 —— "独立站 (custom)" 通常意味着 DTC 品牌(Shopify/WooCommerce 等)

export type LandingType =
  | 'amazon'
  | 'ebay'
  | 'etsy'
  | 'aliexpress'
  | 'walmart'
  | 'target'
  | 'temu'
  | 'shein'
  | 'tiktokshop'
  | 'shopify_default'
  | 'facebook'
  | 'custom' // 独立站(自定义域名,大概率 Shopify/WooCommerce/自研)
  | 'unknown'; // 没 link_url

interface LandingMeta {
  id: LandingType;
  label: string;
  /** Tailwind 颜色:bg / text */
  bg: string;
  text: string;
  isIndependent: boolean;
}

export const LANDING_META: Record<LandingType, LandingMeta> = {
  custom: { id: 'custom', label: '独立站', bg: 'bg-emerald-100', text: 'text-emerald-700', isIndependent: true },
  shopify_default: {
    id: 'shopify_default',
    label: 'Shopify',
    bg: 'bg-sky-100',
    text: 'text-sky-700',
    isIndependent: true,
  },
  amazon: { id: 'amazon', label: 'Amazon', bg: 'bg-amber-100', text: 'text-amber-700', isIndependent: false },
  ebay: { id: 'ebay', label: 'eBay', bg: 'bg-slate-100', text: 'text-slate-600', isIndependent: false },
  etsy: { id: 'etsy', label: 'Etsy', bg: 'bg-orange-100', text: 'text-orange-700', isIndependent: false },
  aliexpress: {
    id: 'aliexpress',
    label: 'AliExpress',
    bg: 'bg-red-100',
    text: 'text-red-700',
    isIndependent: false,
  },
  walmart: { id: 'walmart', label: 'Walmart', bg: 'bg-blue-100', text: 'text-blue-700', isIndependent: false },
  target: { id: 'target', label: 'Target', bg: 'bg-red-100', text: 'text-red-700', isIndependent: false },
  temu: { id: 'temu', label: 'Temu', bg: 'bg-orange-100', text: 'text-orange-700', isIndependent: false },
  shein: { id: 'shein', label: 'SHEIN', bg: 'bg-slate-100', text: 'text-slate-600', isIndependent: false },
  tiktokshop: {
    id: 'tiktokshop',
    label: 'TikTok Shop',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    isIndependent: false,
  },
  facebook: { id: 'facebook', label: '站内', bg: 'bg-slate-100', text: 'text-slate-500', isIndependent: false },
  unknown: { id: 'unknown', label: '—', bg: 'bg-slate-100', text: 'text-slate-400', isIndependent: false },
};

const PATTERNS: { type: LandingType; re: RegExp }[] = [
  { type: 'amazon', re: /(^|\.)amazon\.[a-z.]+$|^amzn\.to$/i },
  { type: 'ebay', re: /(^|\.)ebay\.[a-z.]+$/i },
  { type: 'etsy', re: /(^|\.)etsy\.com$/i },
  { type: 'aliexpress', re: /(^|\.)aliexpress\.[a-z.]+$/i },
  { type: 'walmart', re: /(^|\.)walmart\.com$/i },
  { type: 'target', re: /(^|\.)target\.com$/i },
  { type: 'temu', re: /(^|\.)temu\.com$/i },
  { type: 'shein', re: /(^|\.)shein\.com$/i },
  { type: 'tiktokshop', re: /(^|\.)(tiktokshop|shop\.tiktok)\.com$/i },
  { type: 'shopify_default', re: /(^|\.)myshopify\.com$/i },
  { type: 'facebook', re: /(^|\.)(facebook|fb)\.(com|me)$/i },
];

export function classifyLanding(url?: string): LandingType {
  if (!url) return 'unknown';
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return 'unknown';
  }
  for (const { type, re } of PATTERNS) {
    if (re.test(host)) return type;
  }
  return 'custom';
}

export function isIndependent(type: LandingType): boolean {
  return LANDING_META[type].isIndependent;
}
