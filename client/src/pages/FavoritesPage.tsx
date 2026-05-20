import AdCard from '../components/AdCard';
import PageHeader from '../components/PageHeader';
import { useFavorites } from '../hooks/useFavorites';
import { useI18n } from '../i18n';
import { exportAdsToCsv } from '../utils/export';

export default function FavoritesPage() {
  const { t } = useI18n();
  const { favorites, clearAll } = useFavorites();

  function handleClear() {
    if (confirm(t('favorites.removeAllConfirm'))) clearAll();
  }

  return (
    <div>
      <PageHeader
        title={t('favorites.title')}
        subtitle={t('favorites.subtitle')}
        metric={favorites.length > 0 ? { label: t('favorites.totalFavorites'), value: favorites.length } : null}
        actions={
          favorites.length > 0 ? (
            <>
              <button
                onClick={() => exportAdsToCsv(favorites, 'favorites.csv')}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('common.export')}
              </button>
              <button
                onClick={handleClear}
                className="px-3 py-1.5 bg-white border border-red-300 text-red-600 rounded text-sm font-medium hover:bg-red-50"
              >
                {t('favorites.removeAll')}
              </button>
            </>
          ) : null
        }
      />

      {favorites.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-500">
          {t('favorites.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {favorites.map((ad) => (
            <AdCard key={ad.id} ad={ad} />
          ))}
        </div>
      )}
    </div>
  );
}
