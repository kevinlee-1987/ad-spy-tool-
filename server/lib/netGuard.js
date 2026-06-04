// SSRF 防护:落地页抓取的 domain 是用户可控的(任意独立站),不能像 imageProxy 那样用 CDN 白名单,
// 只能反向拒绝内网/loopback/link-local/IP 字面量,只放行带 TLD 的公网域名。

export function isPublicHostname(hostname) {
  if (!hostname) return false;
  const h = hostname.toLowerCase().replace(/\.$/, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return false;
  // IPv6 字面量(含 ::1 / fc00:: / fe80::)一律拒绝——正经独立站不会是裸 IPv6
  if (h.includes(':')) return false;
  // IPv4 字面量一律拒绝:私有段是 SSRF 目标,公网裸 IP 也几乎只用于探测,独立站都是域名
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return false;
  // 必须是带 TLD 的多段域名
  if (!h.includes('.')) return false;
  return true;
}

// 从一个完整 URL 取 hostname 判断是否公网。用于 fetch 前的 chokepoint 校验。
export function isPublicUrl(url) {
  try {
    return isPublicHostname(new URL(url).hostname);
  } catch {
    return false;
  }
}
