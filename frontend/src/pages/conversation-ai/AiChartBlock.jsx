import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, TrendingUp, PieChart as PieIcon, Activity } from 'lucide-react';

const PALETTE = [
  '#06b6d4', // cyan-500
  '#3b82f6', // blue-500
  '#6366f1', // indigo-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ec4899', // pink-500
  '#8b5cf6', // violet-500
  '#f97316', // orange-500
];

export function tryParseChartSpec(codeStr, language) {
  const trimmed = (codeStr || '').trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  if (language !== 'chart' && language !== 'json' && language !== 'recharts') return null;

  try {
    const parsed = JSON.parse(trimmed);
    // Format 1: { type, title, data: [...], xKey, yKeys }
    if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.data) && parsed.data.length > 0) {
      return {
        type: (parsed.type || 'bar').toLowerCase(),
        title: parsed.title || '',
        data: parsed.data,
        xKey: parsed.xKey || parsed.labelKey || parsed.nameKey || null,
        yKeys: Array.isArray(parsed.yKeys)
          ? parsed.yKeys
          : parsed.yKey
            ? [parsed.yKey]
            : parsed.valueKey
              ? [parsed.valueKey]
              : null,
      };
    }
    // Format 2: Only if explicitly ```chart with array of objects
    if (language === 'chart' && Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
      return {
        type: 'bar',
        title: '',
        data: parsed,
        xKey: null,
        yKeys: null,
      };
    }
  } catch {
    return null;
  }
  return null;
}

const formatAxisNum = (val) => {
  if (typeof val !== 'number') return val;
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString('en-US');
};

export default function AiChartBlock({ spec, isDark }) {
  const [chartType, setChartType] = useState(
    ['bar', 'line', 'area', 'pie'].includes(spec?.type) ? spec.type : 'bar'
  );

  const { xKey, yKeys, normalizedData } = useMemo(() => {
    const rows = Array.isArray(spec?.data) ? spec.data : [];
    if (rows.length === 0) return { xKey: 'name', yKeys: [], normalizedData: [] };

    const sample = rows[0] || {};
    const keys = Object.keys(sample);

    const detectedX =
      spec.xKey ||
      keys.find((k) => ['name', 'label', 'month', 'date', 'category', 'customer', 'vendor', 'product', 'x'].includes(k.toLowerCase())) ||
      keys.find((k) => typeof sample[k] === 'string') ||
      keys[0];

    const detectedY =
      spec.yKeys && spec.yKeys.length > 0
        ? spec.yKeys
        : keys.filter((k) => k !== detectedX && typeof sample[k] === 'number');

    const norm = rows.map((r) => {
      const copy = { ...r };
      detectedY.forEach((yk) => {
        if (typeof copy[yk] === 'string') {
          const n = Number(copy[yk].replace(/,/g, ''));
          if (!Number.isNaN(n)) copy[yk] = n;
        }
      });
      return copy;
    });

    return { xKey: detectedX, yKeys: detectedY, normalizedData: norm };
  }, [spec]);

  if (!normalizedData.length || !yKeys.length) return null;

  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#e2e8f0',
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2)',
  };

  return (
    <div
      className={`my-3 rounded-2xl border overflow-hidden shadow-sm ${
        isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-white border-slate-200'
      }`}
    >
      {/* Chart Header */}
      <div
        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
          isDark ? 'border-slate-800 bg-slate-900/70' : 'border-slate-100 bg-slate-50/80'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-cyan-500 shrink-0" />
          <span className={`text-xs font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
            {spec.title || 'Data Visualization'}
          </span>
        </div>

        <div className={`inline-flex items-center rounded-lg p-0.5 border text-[10px] font-mono ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'}`}>
          {[
            { id: 'bar', label: 'Bar', Icon: BarChart3 },
            { id: 'line', label: 'Line', Icon: TrendingUp },
            { id: 'area', label: 'Area', Icon: Activity },
            { id: 'pie', label: 'Pie', Icon: PieIcon },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setChartType(id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                chartType === id
                  ? 'bg-cyan-500 text-white'
                  : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="p-4 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'bar' ? (
            <BarChart data={normalizedData} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey={xKey} tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridColor }} tickLine={false} />
              <YAxis tickFormatter={formatAxisNum} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => Number(v).toLocaleString('en-US')} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {yKeys.map((yk, i) => (
                <Bar key={yk} dataKey={yk} fill={PALETTE[i % PALETTE.length]} radius={[6, 6, 0, 0]} maxBarSize={44} />
              ))}
            </BarChart>
          ) : chartType === 'line' ? (
            <LineChart data={normalizedData} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey={xKey} tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridColor }} tickLine={false} />
              <YAxis tickFormatter={formatAxisNum} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => Number(v).toLocaleString('en-US')} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {yKeys.map((yk, i) => (
                <Line
                  key={yk}
                  type="monotone"
                  dataKey={yk}
                  stroke={PALETTE[i % PALETTE.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  activeDot={{ r: 5.5 }}
                />
              ))}
            </LineChart>
          ) : chartType === 'area' ? (
            <AreaChart data={normalizedData} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey={xKey} tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridColor }} tickLine={false} />
              <YAxis tickFormatter={formatAxisNum} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => Number(v).toLocaleString('en-US')} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {yKeys.map((yk, i) => (
                <Area
                  key={yk}
                  type="monotone"
                  dataKey={yk}
                  stroke={PALETTE[i % PALETTE.length]}
                  fill={PALETTE[i % PALETTE.length]}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          ) : (
            <PieChart>
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => Number(v).toLocaleString('en-US')} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Pie
                data={normalizedData}
                dataKey={yKeys[0]}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                outerRadius={88}
                innerRadius={44}
                paddingAngle={2}
              >
                {normalizedData.map((_, idx) => (
                  <Cell key={`cell-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                ))}
              </Pie>
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
