import { ArrowRight, Download, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { DashboardSummary } from '../../types/beam.ts';
import { NavSection, formatBeamType, formatSupport } from '../../utils/defaults.ts';
import { BeamTypeDistributionChart } from '../EngineeringCharts.tsx';
import { StatusText } from '../StatusText.tsx';

interface DashboardViewProps {
  dashboard: DashboardSummary | null;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onLoadDesign: (id: number) => void;
  onDeleteDesign: (id: number) => void;
  onDownloadPdf: (id: number, beamId: string) => void;
  onStartPreset: (type: 'rectangular' | 't_beam' | 'l_beam' | 'cantilever' | 'fixed_ended' | 'continuous') => void;
}

export function DashboardView({
  dashboard,
  loading,
  onNavigate,
  onLoadDesign,
  onDeleteDesign,
  onDownloadPdf,
  onStartPreset,
}: DashboardViewProps) {
  const kpis = [
    { label: 'Total Beam Designs', value: dashboard?.total_designs ?? 0, sub: 'Saved in SQLite database' },
    { label: 'Safe Designs', value: dashboard?.completed_designs ?? 0, sub: 'Passed all IS 456 checks' },
    { label: 'Requires Revision', value: dashboard?.revision_designs ?? 0, sub: 'Check spacing, deflection, or Ld' },
    { label: 'Unsafe Designs', value: dashboard?.unsafe_designs ?? 0, sub: 'Capacity exceeded' },
    { label: 'Saved Projects', value: dashboard?.saved_projects ?? 0, sub: 'Unique project groups' },
  ];

  const recent = dashboard?.recent_designs ?? [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Engineering Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time overview of saved RCC beam designs and IS 456:2000 verification status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('compare')}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            Compare Beams
          </button>
          <button
            onClick={() => onNavigate('new_design')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Beam Design
          </button>
        </div>
      </div>

      {/* 5-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-medium">{kpi.label}</div>
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-2">
              {loading ? '—' : kpi.value}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts + Quick Start Templates */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Beam Type Distribution</h2>
              <p className="text-xs text-slate-500 mt-0.5">Count of saved analyses by cross-section and structural system</p>
            </div>
          </div>
          <div className="flex-1">
            <BeamTypeDistributionChart data={dashboard?.beam_type_distribution ?? []} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Quick Start Module</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">Launch the design workbench for any supported RCC beam type.</p>
            <div className="divide-y divide-slate-100">
              {([
                { type: 'rectangular', label: 'Rectangular Beam', meta: 'Singly / Doubly · SS' },
                { type: 't_beam', label: 'T-Beam (Flanged)', meta: 'IS 456 Cl. 23.1.2' },
                { type: 'l_beam', label: 'L-Beam (Edge Flanged)', meta: 'One-sided flange' },
                { type: 'cantilever', label: 'Cantilever Beam', meta: 'Fixed-free anchorage' },
                { type: 'fixed_ended', label: 'Fixed-Ended Beam', meta: 'FEM exact analysis' },
                { type: 'continuous', label: 'Continuous Beam', meta: 'Multi-span · 3-Moment' },
              ] as const).map((item) => (
                <button
                  key={item.type}
                  onClick={() => onStartPreset(item.type)}
                  className="w-full py-2.5 flex items-center justify-between text-left group hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div>
                    <div className="text-[13px] font-medium text-slate-900 group-hover:text-[#2563EB] transition-colors">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{item.meta}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Design Status Summary & Recent Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Beam Designs</h2>
            <p className="text-xs text-slate-500 mt-0.5">Actual records stored in the SQLite database</p>
          </div>
          {recent.length > 0 && (
            <button
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              View All History
            </button>
          )}
        </div>

        {recent.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">No saved beam designs in database yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Create your first RCC beam analysis to calculate reactions, SFD, BMD, deflection, reinforcement detailing, and development length.
            </p>
            <button
              onClick={() => onNavigate('new_design')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1528] hover:bg-[#162744] text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Beam Design
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Beam / Project</th>
                  <th className="py-2.5 px-4 font-semibold">Type & Support</th>
                  <th className="py-2.5 px-4 font-semibold">Section</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Span (m)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Max M (kNm)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Ast Prov (mm²)</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.beam_id}</div>
                      <div className="text-[11px] text-slate-500">{row.project_name} · {row.design_date}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <div>{formatBeamType(row.beam_type)}</div>
                      <div className="text-[11px] text-slate-500">{formatSupport(row.support_condition)}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {row.width_mm}×{row.overall_depth_mm} · {row.concrete_grade}/{row.steel_grade}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.effective_span_m.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.max_moment_knm.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.ast_provided_mm2.toFixed(0)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={row.overall_status} compact />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onLoadDesign(row.id)}
                          title="Open design"
                          className="p-1.5 rounded-md text-slate-600 hover:text-[#2563EB] hover:bg-blue-50 transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDownloadPdf(row.id, row.beam_id)}
                          title="Download PDF"
                          className="p-1.5 rounded-md text-slate-600 hover:text-[#0891B2] hover:bg-cyan-50 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteDesign(row.id)}
                          title="Delete"
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
