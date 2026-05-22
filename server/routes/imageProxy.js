import { Router } from 'express';

const router = Router();

// 白名单:允许主流电商/社交 CDN,防 SSRF。Meta 广告的图来源很杂,几乎所有大牌 CDN 都可能出现。
const ALLOWED_PATTERNS = [
  // Meta / Instagram
  /\.fbcdn\.net$/,
  /\.cdninstagram\.com$/,
  // Amazon
  /(^|\.)media-amazon\.com$/,
  /(^|\.)ssl-images-amazon\.com$/,
  /(^|\.)images-amazon\.com$/,
  /(^|\.)amazonaws\.com$/,
  /(^|\.)cloudfront\.net$/,
  // Shopify
  /(^|\.)shopify\.com$/,
  /\.shopifycdn\.com$/,
  // Alibaba/AliExpress
  /(^|\.)alicdn\.com$/,
  // eBay
  /(^|\.)ebayimg\.com$/,
  // Google
  /(^|\.)googleusercontent\.com$/,
  /(^|\.)ggpht\.com$/,
  // TikTok / Pinterest / Twitter / Imgur
  /\.tiktokcdn\.com$/,
  /(^|\.)pinimg\.com$/,
  /(^|\.)twimg\.com$/,
  /(^|\.)imgur\.com$/,
  // Akamai / Fastly / 通用 CDN
  /(^|\.)akamaihd\.net$/,
  /(^|\.)akamaized\.net$/,
  /(^|\.)fastly\.net$/,
  // Wix / Squarespace / Webflow(独立站)
  /(^|\.)wixstatic\.com$/,
  /(^|\.)squarespace-cdn\.com$/,
  /(^|\.)website-files\.com$/,
];

function isAllowed(hostname) {
  // 显式拒绝内网/loopback,防 SSRF(白名单已限定公网 CDN,这里是双保险)
  if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|0\.|169\.254\.|::1$|localhost$)/i.test(hostname)) {
    return false;
  }
  return ALLOWED_PATTERNS.some((re) => re.test(hostname));
}

router.get('/', async (req, res, next) => {
  try {
    const url = req.query.url;
    if (!url || typeof url !== 'string') {
      return res.status(400).send('missing url');
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return res.status(400).send('invalid url');
    }
    if (parsed.protocol !== 'https:') {
      return res.status(400).send('only https allowed');
    }
    if (!isAllowed(parsed.hostname)) {
      return res.status(403).send('hostname not allowed');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    let upstream;
    try {
      upstream = await fetch(url, {
        headers: {
          // 关键:伪装来自 facebook.com,绕过 Meta CDN 的 referer 防盗链
          Referer: 'https://www.facebook.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
        // 防 SSRF:不跟随 3xx,避免恶意 CDN 重定向到内网
        redirect: 'manual',
      });
    } finally {
      clearTimeout(timeout);
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      return res.status(502).send('upstream returned redirect (blocked for security)');
    }

    if (!upstream.ok) {
      return res.status(upstream.status).send(`upstream ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await upstream.arrayBuffer());

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch (err) {
    if (err.name === 'AbortError') {
      return res.status(504).send('upstream timeout');
    }
    next(err);
  }
});

export default router;
