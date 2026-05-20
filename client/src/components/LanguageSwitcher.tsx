import { useI18n, type Lang } from '../i18n';

export default function LanguageSwitcher() {
  const { lang, setLang } = useI18n();
  const opts: { code: Lang; label: string }[] = [
    { code: 'zh', label: '中' },
    { code: 'en', label: 'EN' },
  ];
  return (
    <div className="inline-flex rounded border border-slate-300 overflow-hidden text-xs">
      {opts.map((o) => (
        <button
          key={o.code}
          onClick={() => setLang(o.code)}
          className={`px-2 py-1 transition ${
            lang === o.code
              ? 'bg-brand-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
