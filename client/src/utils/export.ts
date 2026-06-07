import type { Ad } from '../types/ad';

const HEADERS = [
  'id',
  'source',
  'page_name',
  'page_id',
  'platforms',
  'start_date',
  'stop_date',
  'days_running',
  'creative_title',
  'creative_body',
  'cta_text',
  'cta_type',
  'link_url',
  'image_url',
  'snapshot_url',
];

function daysRunning(start?: string, stop?: string, totalSeconds?: number): string {
  if (typeof totalSeconds === 'number' && totalSeconds > 0) {
    return String(Math.max(1, Math.floor(totalSeconds / 86400)));
  }
  if (!start) return '';
  const s = Date.parse(start);
  if (Number.isNaN(s)) return '';
  const e = stop ? Date.parse(stop) : Date.now();
  return String(Math.max(1, Math.floor((e - s) / 86400_000)));
}

function escapeCsv(v: unknown): string {
  if (v === undefined || v === null) return '';
  const s = String(v).replace(/\r?\n/g, ' ');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function rowFromAd(ad: Ad): string[] {
  return [
    ad.id,
    ad.source ?? '',
    ad.page_name ?? '',
    ad.page_id ?? '',
    (ad.publisher_platforms ?? []).join('|'),
    ad.ad_delivery_start_time ?? '',
    ad.ad_delivery_stop_time ?? '',
    daysRunning(ad.ad_delivery_start_time, ad.ad_delivery_stop_time, ad.total_active_seconds),
    ad.ad_creative_link_titles?.[0] ?? '',
    ad.ad_creative_bodies?.[0] ?? '',
    ad.cta_text ?? '',
    ad.cta_type ?? '',
    ad.link_url ?? '',
    ad.image_url ?? '',
    ad.ad_snapshot_url ?? '',
  ];
}

export function exportAdsToCsv(ads: Ad[], filename = 'ad-spy-export.csv') {
  const rows = [HEADERS, ...ads.map(rowFromAd)];
  const csv = rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n'); // Windows Excel 习惯 CRLF
  // UTF-8 BOM so Excel opens CJK characters correctly
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
