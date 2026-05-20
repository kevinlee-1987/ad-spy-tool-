import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';

interface Props {
  onSearch: (keyword: string) => void;
  loading?: boolean;
  defaultValue?: string;
}

export default function SearchBar({ onSearch, loading, defaultValue = '' }: Props) {
  const { t } = useI18n();
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    onSearch(v);
  }

  return (
    <form
      onSubmit={submit}
      className="flex gap-2 items-stretch bg-white border border-slate-300 shadow-md rounded-xl p-2 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200 transition"
    >
      <div className="pl-3 pr-1 flex items-center text-slate-400 text-xl">🔍</div>
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t('search.placeholder')}
        className="flex-1 px-2 py-2 text-base bg-transparent focus:outline-none placeholder:text-slate-400"
      />
      <button
        type="submit"
        disabled={loading || !value.trim()}
        className="px-7 py-2.5 bg-brand-600 text-white rounded-lg font-semibold hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition shadow-sm"
      >
        {loading ? t('common.loading') : t('search.button')}
      </button>
    </form>
  );
}
