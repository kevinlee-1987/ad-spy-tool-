import { useEffect, useState } from 'react';
import { getToken, setToken } from '../api/adLibrary';
import { getSearchApiKey, setSearchApiKey } from '../api/searchapi';
import { getSource, setSource, SOURCES, type SourceId } from '../api/sources';
import { useI18n } from '../i18n';
import LanguageSwitcher from '../components/LanguageSwitcher';
import PageHeader from '../components/PageHeader';

export default function SettingsPage() {
  const { t } = useI18n();
  const [source, setSourceState] = useState<SourceId>(getSource());
  const [metaToken, setMetaToken] = useState('');
  const [searchApiKey, setSearchApiKeyState] = useState('');
  const [savedFlag, setSavedFlag] = useState<string | null>(null);

  useEffect(() => {
    setMetaToken(getToken());
    setSearchApiKeyState(getSearchApiKey());
  }, []);

  function flash(label: string) {
    setSavedFlag(label);
    setTimeout(() => setSavedFlag(null), 1800);
  }

  function handleSaveSource(s: SourceId) {
    setSourceState(s);
    setSource(s);
    flash('source');
  }

  function handleSaveMetaToken() {
    setToken(metaToken.trim());
    flash('meta');
  }

  function handleSaveSearchApiKey() {
    setSearchApiKey(searchApiKey.trim());
    flash('searchapi');
  }

  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <div className="max-w-2xl space-y-6">

      <Card>
        <Label>{t('settings.language')}</Label>
        <LanguageSwitcher />
      </Card>

      <Card>
        <Label>
          {t('settings.dataSource')}
          {savedFlag === 'source' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <div className="space-y-2 mt-1">
          {(Object.values(SOURCES) as (typeof SOURCES)[SourceId][]).map((s) => (
            <label
              key={s.id}
              className={`flex gap-3 cursor-pointer p-3 border rounded transition ${
                source === s.id
                  ? 'border-brand-600 bg-brand-50'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <input
                type="radio"
                name="source"
                checked={source === s.id}
                onChange={() => handleSaveSource(s.id)}
                className="accent-brand-600 mt-0.5"
              />
              <div className="flex-1">
                <div className="font-medium text-slate-800 text-sm flex items-center gap-2">
                  {s.label}
                  {s.hasToken() ? (
                    <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded">
                      ✓ {t('settings.sourceTokenOk')}
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">
                      {t('settings.sourceTokenMissing')}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {s.id === 'searchapi' ? t('settings.sourceSearchApiDesc') : t('settings.sourceMetaDesc')}
                </div>
              </div>
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <Label>
          🔑 SearchApi.io API Key
          {savedFlag === 'searchapi' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <textarea
          value={searchApiKey}
          onChange={(e) => setSearchApiKeyState(e.target.value)}
          placeholder={t('settings.searchApiKeyPlaceholder')}
          rows={2}
          className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <div className="flex gap-2 mt-2">
          <button
            onClick={handleSaveSearchApiKey}
            disabled={!searchApiKey.trim()}
            className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 text-sm"
          >
            {t('common.save')}
          </button>
          <button
            onClick={() => {
              setSearchApiKey('');
              setSearchApiKeyState('');
            }}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50"
          >
            {t('common.clear')}
          </button>
          <a
            href="https://www.searchapi.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-600 hover:underline text-sm self-center ml-auto"
          >
            {t('settings.searchApiGetKey')} →
          </a>
        </div>
      </Card>

      <Card>
        <Label>
          🔑 {t('settings.tokenLabel')}
          {savedFlag === 'meta' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <p className="text-xs text-slate-500 -mt-1 mb-2">{t('settings.metaTokenHint')}</p>
        <textarea
          value={metaToken}
          onChange={(e) => setMetaToken(e.target.value)}
          placeholder={t('settings.tokenPlaceholder')}
          rows={2}
          className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <div className="flex gap-2 mt-2">
          <button
            onClick={handleSaveMetaToken}
            disabled={!metaToken.trim()}
            className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 text-sm"
          >
            {t('common.save')}
          </button>
          <button
            onClick={() => {
              setToken('');
              setMetaToken('');
            }}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50"
          >
            {t('common.clear')}
          </button>
        </div>
      </Card>

      <div className="bg-slate-100 border border-slate-200 rounded-lg p-5 text-sm text-slate-600 space-y-2">
        <div className="font-semibold text-slate-700">{t('settings.howToTitle')}</div>
        <ol className="list-decimal list-inside space-y-1 ml-1">
          <li>
            {t('settings.howTo1Pre')}
            <a
              href="https://developers.facebook.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 hover:underline"
            >
              {t('settings.howTo1Link')}
            </a>
          </li>
          <li>{t('settings.howTo2')}</li>
          <li>
            {t('settings.howTo3Pre')}
            <a
              href="https://developers.facebook.com/tools/explorer/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 hover:underline"
            >
              {t('settings.howTo3Link')}
            </a>
            {t('settings.howTo3Post')}
          </li>
          <li>{t('settings.howTo4')}</li>
        </ol>
      </div>
      </div>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-lg p-5 space-y-3">
      {children}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-slate-700 flex items-center justify-between">
      {children}
    </label>
  );
}

function Saved({ children }: { children: React.ReactNode }) {
  return <span className="text-emerald-600 text-xs font-normal">{children}</span>;
}
