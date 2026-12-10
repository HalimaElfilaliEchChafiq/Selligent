'use client';

import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  FunnelChart,
  Funnel,
  LabelList,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

// ─── Shared theme ─────────────────────────────────────────────────────────────

const COLORS = {
  primary: '#6046d1',
  secondary: '#8b5cf6',
  emerald: '#10b981',
  blue: '#3b82f6',
  amber: '#f59e0b',
  rose: '#f43f5e',
  muted: 'var(--color-text-muted)',
  border: 'var(--color-border)',
  surface: 'var(--color-surface)',
};

const CHART_COLORS = [
  COLORS.primary,
  COLORS.emerald,
  COLORS.blue,
  COLORS.amber,
  COLORS.rose,
  COLORS.secondary,
];

// Custom tooltip style
const tooltipStyle = {
  backgroundColor: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: '12px',
  boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
  padding: '10px 14px',
  fontSize: '13px',
  color: 'var(--color-text)',
};

// ─── Chart wrapper ────────────────────────────────────────────────────────────

interface ChartCardProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  height?: number;
  action?: React.ReactNode;
}

export function ChartCard({ title, description, children, height = 260, action }: ChartCardProps) {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 className="font-semibold text-[var(--color-text)]">{title}</h3>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">{description}</p>
          )}
        </div>
        {action}
      </div>
      <div style={{ height }}>{children}</div>
    </div>
  );
}

// ─── Trend Line Chart ─────────────────────────────────────────────────────────

interface TrendDataPoint {
  date: string;
  [key: string]: string | number;
}

interface TrendLineChartProps {
  data: TrendDataPoint[];
  lines: Array<{ key: string; name: string; color?: string }>;
  title: string;
  description?: string;
  height?: number;
  showArea?: boolean;
}

export function TrendLineChart({
  data,
  lines,
  title,
  description,
  height = 260,
  showArea = true,
}: TrendLineChartProps) {
  const ChartComponent = showArea ? AreaChart : LineChart;

  return (
    <ChartCard title={title} description={description} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <ChartComponent data={data} margin={{ top: 4, right: 8, bottom: 0, left: -10 }}>
          <defs>
            {lines.map((line, i) => (
              <linearGradient
                key={line.key}
                id={`gradient-${line.key}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="5%" stopColor={line.color ?? CHART_COLORS[i]} stopOpacity={0.3} />
                <stop offset="95%" stopColor={line.color ?? CHART_COLORS[i]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: 'var(--color-border)' }} />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          {lines.map((line, i) =>
            showArea ? (
              <Area
                key={line.key}
                type="monotone"
                dataKey={line.key}
                name={line.name}
                stroke={line.color ?? CHART_COLORS[i]}
                strokeWidth={2}
                fill={`url(#gradient-${line.key})`}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            ) : (
              <Line
                key={line.key}
                type="monotone"
                dataKey={line.key}
                name={line.name}
                stroke={line.color ?? CHART_COLORS[i]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            ),
          )}
        </ChartComponent>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// ─── Bar Chart ────────────────────────────────────────────────────────────────

interface BarDataPoint {
  name: string;
  [key: string]: string | number;
}

interface MetricBarChartProps {
  data: BarDataPoint[];
  bars: Array<{ key: string; name: string; color?: string }>;
  title: string;
  description?: string;
  height?: number;
  layout?: 'horizontal' | 'vertical';
}

export function MetricBarChart({
  data,
  bars,
  title,
  description,
  height = 260,
  layout = 'horizontal',
}: MetricBarChartProps) {
  return (
    <ChartCard title={title} description={description} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout={layout}
          margin={{ top: 4, right: 8, bottom: 0, left: layout === 'vertical' ? 80 : -10 }}
          barCategoryGap="35%"
          barGap={4}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--color-border)"
            vertical={layout === 'horizontal' ? false : true}
            horizontal={layout === 'horizontal'}
          />
          {layout === 'horizontal' ? (
            <>
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
            </>
          ) : (
            <>
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
                width={80}
              />
            </>
          )}
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(96,70,209,0.05)' }} />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          {bars.map((bar, i) => (
            <Bar
              key={bar.key}
              dataKey={bar.key}
              name={bar.name}
              fill={bar.color ?? CHART_COLORS[i]}
              radius={[6, 6, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// ─── Donut / Pie Chart ────────────────────────────────────────────────────────

interface DonutSegment {
  name: string;
  value: number;
  color?: string;
}

interface DonutChartProps {
  data: DonutSegment[];
  title: string;
  description?: string;
  height?: number;
  innerLabel?: string;
  innerValue?: string | number;
}

export function DonutChart({
  data,
  title,
  description,
  height = 260,
  innerLabel,
  innerValue,
}: DonutChartProps) {
  return (
    <ChartCard title={title} description={description} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={68}
            outerRadius={100}
            paddingAngle={3}
            dataKey="value"
            strokeWidth={0}
          >
            {data.map((entry, i) => (
              <Cell key={`cell-${i}`} fill={entry.color ?? CHART_COLORS[i]} />
            ))}
            {innerValue !== undefined && (
              <LabelList
                dataKey="value"
                position="center"
                content={() => (
                  <text textAnchor="middle" dominantBaseline="central">
                    <tspan x="50%" y="47%" fontSize="22" fontWeight="700" fill="var(--color-text)">
                      {innerValue}
                    </tspan>
                    {innerLabel && (
                      <tspan x="50%" y="58%" fontSize="11" fill="var(--color-text-muted)">
                        {innerLabel}
                      </tspan>
                    )}
                  </text>
                )}
              />
            )}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// ─── Pipeline Funnel Chart ────────────────────────────────────────────────────

interface FunnelDataPoint {
  name: string;
  value: number;
  fill?: string;
}

interface PipelineFunnelChartProps {
  data: FunnelDataPoint[];
  title: string;
  description?: string;
  height?: number;
}

export function PipelineFunnelChart({
  data,
  title,
  description,
  height = 280,
}: PipelineFunnelChartProps) {
  // Recharts Funnel needs explicit fill colors
  const enriched = data.map((d, i) => ({ ...d, fill: d.fill ?? CHART_COLORS[i] }));

  return (
    <ChartCard title={title} description={description} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <FunnelChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <Tooltip contentStyle={tooltipStyle} />
          <Funnel dataKey="value" data={enriched} isAnimationActive>
            <LabelList
              position="center"
              content={(props) => {
                const {
                  x,
                  y,
                  width,
                  height: h,
                  value,
                  name,
                } = props as {
                  x?: string | number;
                  y?: string | number;
                  width?: string | number;
                  height?: string | number;
                  value?: unknown;
                  name?: string;
                };
                const nx = Number(x);
                const ny = Number(y);
                const nw = Number(width);
                const nh = Number(h);
                if (!nw || !nh) return null;
                return (
                  <g>
                    <text
                      x={nx + nw / 2}
                      y={ny + nh / 2 - 6}
                      textAnchor="middle"
                      fill="#fff"
                      fontSize={12}
                      fontWeight={600}
                    >
                      {name}
                    </text>
                    <text
                      x={nx + nw / 2}
                      y={ny + nh / 2 + 10}
                      textAnchor="middle"
                      fill="rgba(255,255,255,0.8)"
                      fontSize={11}
                    >
                      {typeof value === 'number' ? value.toLocaleString() : String(value ?? '')}
                    </text>
                  </g>
                );
              }}
            />
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// ─── AI Performance Gauge ─────────────────────────────────────────────────────

interface AiMetricBarProps {
  label: string;
  value: number; // 0-100
  color?: string;
  format?: 'percent' | 'ms';
}

function AiMetricBar({
  label,
  value,
  color = COLORS.primary,
  format = 'percent',
}: AiMetricBarProps) {
  const display =
    format === 'ms'
      ? value < 1000
        ? `${Math.round(value)}ms`
        : `${(value / 1000).toFixed(1)}s`
      : `${value.toFixed(1)}%`;
  // Response-time bar: full at 30 s (LLM replies, not API latency).
  const pct = format === 'ms' ? Math.min(100, (value / 30000) * 100) : value;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="text-[var(--color-text-muted)]">{label}</span>
        <span className="font-semibold text-[var(--color-text)]">{display}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${Math.min(100, pct)}%`, background: color }}
        />
      </div>
    </div>
  );
}

interface AiPerformanceCardProps {
  responseTime: number;
  satisfactionRate: number;
  resolutionRate: number;
  isLoading?: boolean;
}

export function AiPerformanceCard({
  responseTime,
  satisfactionRate,
  resolutionRate,
  isLoading,
}: AiPerformanceCardProps) {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[rgba(96,70,209,0.12)] text-lg">
          🤖
        </div>
        <div>
          <h3 className="font-semibold text-[var(--color-text)]">AI Agent Performance</h3>
          <p className="text-xs text-[var(--color-text-muted)]">Last 30 days</p>
        </div>
      </div>
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-32 rounded bg-[var(--color-border)] animate-pulse" />
              <div className="h-2 w-full rounded-full bg-[var(--color-border)] animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          <AiMetricBar
            label="Avg Response Time"
            value={responseTime}
            color={COLORS.primary}
            format="ms"
          />
          <AiMetricBar
            label="Satisfaction Rate"
            value={satisfactionRate * 100}
            color={COLORS.emerald}
          />
          <AiMetricBar label="Resolution Rate" value={resolutionRate * 100} color={COLORS.blue} />
        </div>
      )}
    </div>
  );
}
