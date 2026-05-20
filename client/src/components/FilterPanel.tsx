import { useI18n } from '../i18n';
import { COUNTRIES } from '../utils/countries';
import type { AdSearchParams } from '../types/ad';

export type LandingFilter = 'all' | 'independent' | 'amazon' | 'marketplace';

interface Props {
  countries: string[];
  status: NonNullable<AdSearchParams['ad_active_status']>;
  platforms: string[];
  mediaType: NonNullable<AdSearchParams['media_type']>;
  landingFilter?: LandingFilter;
  onChange: (next: Partial<{
    countries: string[];
    status: AdSearchParams['ad_active_status'];
    platforms: string[];
    mediaType: AdSearchParams['media_type'];
    landingFilter: LandingFilter;
  }>) => void;
}

const PLATFORMS = [
  { code: 'facebook', label: 'Facebook' },
  { code: 'instagram', label: 'Instagram' },
];

export default function FilterPanel({
  countries,
  status,
  platforms,
  mediaType,
  landingFilter = 'all',
  onChange,
}: Props) {
  const { t, lang } = useI18n();

  function toggleCountry(code: string) {
    onChange({
      countries: countries.includes(code) ? countries.filter((c) => c !== code) : [...countries, code],
    });
  }

  function togglePlatform(code: string) {
    onChange({
      platforms: platforms.includes(code) ? platforms.filter((p) => p !== code) : [...platforms, code],
    });
  }

  return (
    <aside className="bg-white rounded-md border border-slate-200 w-60 flex-shrink-0 overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          {t('filter.panelTitle')}
        </div>
      </div>
      <div className="p-4 space-y-5">
      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
          {t('filter.adStatus')}
        </label>
        <select
          value={status}
          onChange={(e) => onChange({ status: e.target.value as AdSearchParams['ad_active_status'] })}
          className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
        >
          <option value="ACTIVE">{t('filter.statusActive')}</option>
          <option value="ALL">{t('filter.statusAll')}</option>
          <option value="INACTIVE">{t('filter.statusInactive')}</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
          {t('filter.mediaType')}
        </label>
        <select
          value={mediaType}
          onChange={(e) =>
            onChange({ mediaType: e.target.value as AdSearchParams['media_type'] })
          }
          className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
        >
          <option value="ALL">{t('filter.mediaTypeAll')}</option>
          <option value="IMAGE">{t('filter.mediaTypeImage')}</option>
          <option value="VIDEO">{t('filter.mediaTypeVideo')}</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
          {t('filter.country')}{' '}
          <span className="text-slate-400 font-normal normal-case">{t('filter.countryMulti')}</span>
        </label>
        <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
          {COUNTRIES.map((c) => (
            <label
              key={c.code}
              className="flex items-center gap-2 text-sm cursor-pointer hover:bg-slate-50 rounded px-1 py-0.5"
            >
              <input
                type="checkbox"
                checked={countries.includes(c.code)}
                onChange={() => toggleCountry(c.code)}
                className="accent-brand-600"
              />
              <span className="text-slate-700">
                {lang === 'zh' ? c.cn : c.name}{' '}
                <span className="text-slate-400">({c.code})</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
          {t('filter.platform')}
        </label>
        <div className="space-y-1">
          {PLATFORMS.map((p) => (
            <label key={p.code} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={platforms.includes(p.code)}
                onChange={() => togglePlatform(p.code)}
                className="accent-brand-600"
              />
              <span className="text-slate-700">{p.label}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-1">{t('filter.platformHint')}</p>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
          {t('filter.landingType')}{' '}
          <span className="text-slate-400 font-normal normal-case">{t('filter.localFilter')}</span>
        </label>
        <select
          value={landingFilter}
          onChange={(e) => onChange({ landingFilter: e.target.value as LandingFilter })}
          className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
        >
          <option value="all">{t('filter.landingAll')}</option>
          <option value="independent">🟢 {t('filter.landingIndependent')}</option>
          <option value="amazon">🟠 {t('filter.landingAmazon')}</option>
          <option value="marketplace">{t('filter.landingMarketplace')}</option>
        </select>
      </div>
      </div>
    </aside>
  );
}
