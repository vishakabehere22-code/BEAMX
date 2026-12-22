import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BeamDesignResult } from '../types/beam.ts';
import { formatBeamType } from '../utils/defaults.ts';

interface DiagramChartProps {
  result: BeamDesignResult;
  height?: number;
  mode?: 'factored' | 'service';
  invertMoment?: boolean;
}

export function SfdChart({ result, height = 290, mode = 'factored' }: DiagramChartProps) {
  const points = result.analysis?.points || [];
  const dataKey = mode === 'factored' ? 'shear_factored_kn' : 'shear_service_kn';
  const maxPos = result.analysis?.max_positive_shear_kn ?? 0;
  const maxNeg = result.analysis?.max_negative_shear_kn ?? 0;

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 14, right: 20, left: 6, bottom: 10 }}>
          <defs>
            <linearGradient id="sfdGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0891B2" stopOpacity={0.28} />
              <stop offset="50%" stopColor="#0891B2" stopOpacity={0.05} />
              <stop offset="100%" stopColor="#0891B2" stopOpacity={0.22} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, result.section?.effective_span_m || 'dataMax']}
            tickFormatter={(v) => `${Number(v).toFixed(1)}`}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
            label={{ value: 'Distance x (m)', position: 'insideBottom', offset: -6, fontSize: 11, fill: '#475569' }}
          />
          <YAxis
            tickFormatter={(v) => `${Number(v).toFixed(0)}`}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
            label={{ value: 'Shear V (kN)', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: '#475569' }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload;
              return (
                <div className="bg-[#0B1528] text-white px-3 py-2 rounded-lg text-xs shadow-lg border border-[#1E3357] font-mono tabular-nums space-y-0.5">
                  <div className="text-slate-300">x = {Number(p.x).toFixed(3)} m</div>
                  <div className="text-[#38BDF8] font-semibold">V({mode}) = {Number(p[dataKey]).toFixed(2)} kN</div>
                  <div className="text-slate-300">M = {Number(mode === 'factored' ? p.moment_factored_knm : p.moment_service_knm).toFixed(2)} kNm</div>
                </div>
              );
            }}
          />
          <ReferenceLine y={0} stroke="#0F172A" strokeWidth={1.2} />
          {maxPos > 0 && <ReferenceLine y={maxPos} stroke="#0891B2" strokeDasharray="4 4" strokeOpacity={0.5} />}
          {maxNeg < 0 && <ReferenceLine y={maxNeg} stroke="#0891B2" strokeDasharray="4 4" strokeOpacity={0.5} />}
          <Area
            type="linear"
            dataKey={dataKey}
            stroke="#0891B2"
            strokeWidth={2.2}
            fill="url(#sfdGrad)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BmdChart({ result, height = 290, mode = 'factored', invertMoment = true }: DiagramChartProps) {
  const points = result.analysis?.points || [];
  const dataKey = mode === 'factored' ? 'moment_factored_knm' : 'moment_service_knm';

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 14, right: 20, left: 6, bottom: 10 }}>
          <defs>
            <linearGradient id="bmdGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#2563EB" stopOpacity={0.08} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, result.section?.effective_span_m || 'dataMax']}
            tickFormatter={(v) => `${Number(v).toFixed(1)}`}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
            label={{ value: 'Distance x (m)', position: 'insideBottom', offset: -6, fontSize: 11, fill: '#475569' }}
          />
          <YAxis
            reversed={invertMoment}
            tickFormatter={(v) => `${Number(v).toFixed(0)}`}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
            label={{ value: 'Moment M (kNm)', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: '#475569' }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload;
              const m = Number(p[dataKey]);
              return (
                <div className="bg-[#0B1528] text-white px-3 py-2 rounded-lg text-xs shadow-lg border border-[#1E3357] font-mono tabular-nums space-y-0.5">
                  <div className="text-slate-300">x = {Number(p.x).toFixed(3)} m</div>
                  <div className="text-[#60A5FA] font-semibold">
                    M({mode}) = {m.toFixed(2)} kNm {m >= 0 ? '(Sag)' : '(Hog)'}
                  </div>
                  <div className="text-slate-300">V = {Number(mode === 'factored' ? p.shear_factored_kn : p.shear_service_kn).toFixed(2)} kN</div>
                </div>
              );
            }}
          />
          <ReferenceLine y={0} stroke="#0F172A" strokeWidth={1.2} />
          <Area
            type="linear"
            dataKey={dataKey}
            stroke="#2563EB"
            strokeWidth={2.2}
            fill="url(#bmdGrad)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DeflectionChart({ result, height = 290 }: { result: BeamDesignResult; height?: number }) {
  const points = result.analysis?.points || [];
  const perm = result.deflection?.permissible_total_mm ?? 0;

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 14, right: 20, left: 6, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, result.section?.effective_span_m || 'dataMax']}
            tickFormatter={(v) => `${Number(v).toFixed(1)}`}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
            label={{ value: 'Distance x (m)', position: 'insideBottom', offset: -6, fontSize: 11, fill: '#475569' }}
          />
          <YAxis
            reversed
            domain={[0, (dataMax: number) => Math.max(dataMax * 1.15, perm * 1.1, 2)]}
            tickFormatter={(v) => `${Number(v).toFixed(1)}`}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
            label={{ value: 'Deflection δ (mm ↓)', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: '#475569' }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload;
              return (
                <div className="bg-[#0B1528] text-white px-3 py-2 rounded-lg text-xs shadow-lg border border-[#1E3357] font-mono tabular-nums space-y-0.5">
                  <div className="text-slate-300">x = {Number(p.x).toFixed(3)} m</div>
                  <div className="text-[#A5B4FC] font-semibold">Long-Term: {Number(p.deflection_long_term_mm).toFixed(2)} mm</div>
                  <div className="text-[#38BDF8]">Immediate: {Number(p.deflection_immediate_mm).toFixed(2)} mm</div>
                  <div className="text-amber-300">Permissible L/250: {perm.toFixed(2)} mm</div>
                </div>
              );
            }}
          />
          <ReferenceLine y={0} stroke="#0F172A" strokeWidth={1.1} />
          {perm > 0 && (
            <ReferenceLine
              y={perm}
              stroke="#DC2626"
              strokeDasharray="5 4"
              label={{ value: `L/250 = ${perm.toFixed(1)} mm`, position: 'insideTopRight', fill: '#B91C1C', fontSize: 10 }}
            />
          )}
          <Line
            type="monotone"
            dataKey="deflection_immediate_mm"
            name="Immediate"
            stroke="#0891B2"
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="deflection_long_term_mm"
            name="Long-Term"
            stroke="#4F46E5"
            strokeWidth={2.4}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BeamTypeDistributionChart({
  data,
}: {
  data: Array<{ type: string; count: number }>;
}) {
  const formatted = data.map((d) => ({
    label: formatBeamType(d.type),
    count: d.count,
  }));

  if (formatted.length === 0) {
    return (
      <div className="h-[220px] flex items-center justify-center text-xs text-slate-500">
        No saved beam designs yet. Distribution appears once designs are saved.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={formatted} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#475569' }}
            interval={0}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
          />
          <Tooltip
            cursor={{ fill: '#F1F5F9' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload;
              return (
                <div className="bg-[#0B1528] text-white px-3 py-1.5 rounded-lg text-xs font-mono">
                  {d.label}: <span className="font-semibold text-[#38BDF8]">{d.count}</span>
                </div>
              );
            }}
          />
          <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={52} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
