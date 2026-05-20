import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../i18n';
import type { AdStats } from '../utils/stats';

const PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export function PlatformPie({ stats }: { stats: AdStats }) {
  const { t } = useI18n();
  const data = stats.platforms
    .filter((p) => p.count > 0)
    .map((p) => ({
      name: t(`dashboard.platformLabel.${p.bucket}`),
      value: p.count,
    }));
  if (data.length === 0) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          outerRadius={80}
          label={({ name, value }) => `${name}: ${value}`}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
          ))}
        </Pie>
        <Tooltip />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function DurationBar({ stats }: { stats: AdStats }) {
  const { t } = useI18n();
  const data = stats.durations.map((d) => ({
    bucket: t(`dashboard.duration.${d.bucket}`),
    count: d.count,
  }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
        <Tooltip />
        <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TopAdvertisersBar({ stats }: { stats: AdStats }) {
  const data = stats.topAdvertisers.map((a) => ({
    name: a.page_name.length > 18 ? a.page_name.slice(0, 16) + '…' : a.page_name,
    fullName: a.page_name,
    count: a.count,
  }));
  if (data.length === 0) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(260, data.length * 32)}>
      <BarChart data={data} layout="vertical" margin={{ left: 24, right: 16 }}>
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
        <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
        <Tooltip formatter={(v, _n, item) => [v, (item.payload as { fullName: string }).fullName]} />
        <Bar dataKey="count" fill="#10b981" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Empty() {
  return (
    <div className="h-[260px] flex items-center justify-center text-sm text-slate-400">— no data —</div>
  );
}
