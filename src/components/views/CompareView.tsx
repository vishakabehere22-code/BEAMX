import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import {
  BeamDesignResult,
  BeamInput,
  SavedDesignRecord,
  SupportCondition,
} from '../../types/beam.ts';
import { analyzeBeamApi, getDesignApi } from '../../utils/api.ts';
import { formatBeamType, formatSupport } from '../../utils/defaults.ts';
import { StatusText } from '../StatusText.tsx';

interface CompareItem {
  key: string;
  label: string;
  source: 'active' | 'saved' | 'scenario';
  result: BeamDesignResult;
}

interface CompareViewProps {
  currentInput: BeamInput;
  currentResult: BeamDesignResult | null;
  savedDesigns: Array<Omit<SavedDesignRecord, 'input' | 'result'>>;
}

export function CompareView({ currentInput, currentResult, savedDesigns }: CompareViewProps) {
  const [includeActive, setIncludeActive] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loadedSaved, setLoadedSaved] = useState<Record<number, BeamDesignResult>>({});
  const [scenarios, setScenarios] = useState<CompareItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSavedDesign = async (id: number) => {
    setError(null);
    if (selectedIds.includes(id)) {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (!loadedSaved[id]) {
      setBusy(true);
      try {
        const rec = await getDesignApi(id);
        setLoadedSaved((prev) => ({ ...prev, [id]: rec.result }));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load saved design');
        setBusy(false);
        return;
      } finally {
        setBusy(false);
      }
    }
    setSelectedIds((prev) => [...prev, id]);
  };

  const addSupportScenario = async (targetSupport: SupportCondition) => {
    if (!currentResult?.valid) return;
    setError(null);
    setBusy(true);
    try {
      const cloned: BeamInput = structuredClone(currentInput);
      cloned.support_condition = targetSupport;
      if (targetSupport === 'continuous') {
        cloned.beam_type = 'continuous';
        const half = Number(Math.max(1.5, currentInput.clear_span_m / 2).toFixed(2));
        cloned.continuous_spans =
          cloned.continuous_spans && cloned.continuous_spans.length >= 2
            ? cloned.continuous_spans
            : [
                { id: 'cmp-sp1', clear_span_m: half, right_support_width_mm: Math.max(300, currentInput.right_support_width_mm) },
                { id: 'cmp-sp2', clear_span_m: half, right_support_width_mm: Math.max(300, currentInput.right_support_width_mm) },
              ];
        cloned.clear_span_m = Number(cloned.continuous_spans.reduce((s, sp) => s + sp.clear_span_m, 0).toFixed(2));
      } else {
        if (cloned.beam_type === 'continuous' || cloned.beam_type === 'cantilever' || cloned.beam_type === 'fixed_ended') {
          cloned.beam_type = targetSupport === 'fixed_ended' ? 'fixed_ended' : targetSupport === 'cantilever' ? 'cantilever' : 'rectangular';
        }
        cloned.right_support_width_mm = targetSupport === 'cantilever' ? 0 : Math.max(300, currentInput.right_support_width_mm);
        if (currentInput.support_condition === 'continuous' && currentInput.continuous_spans?.length) {
          cloned.clear_span_m = currentInput.continuous_spans[0].clear_span_m;
        }
      }
      // Trim point loads / UVL if switching to shorter span
      cloned.point_loads = (cloned.point_loads || []).filter((p) => p.position_m <= cloned.clear_span_m);
      cloned.applied_moments = (cloned.applied_moments || []).filter((m) => m.position_m <= cloned.clear_span_m);
      cloned.uvl_loads = (cloned.uvl_loads || []).filter((u) => u.end_m <= cloned.clear_span_m && u.start_m < u.end_m);

      const res = await analyzeBeamApi(cloned);
      if (!res.valid) {
        setError(res.validation_issues[0]?.message || 'Could not compute comparison scenario.');
        return;
      }
      const key = `sc-${targetSupport}-${Date.now()}`;
      setScenarios((prev) => [
        ...prev.filter((s) => !s.key.startsWith(`sc-${targetSupport}-`)),
        {
          key,
          label: `${currentInput.beam_id} (${formatSupport(targetSupport)})`,
          source: 'scenario',
          result: res,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison calculation failed');
    } finally {
      setBusy(false);
    }
  };

  const items: CompareItem[] = useMemo(() => {
    const list: CompareItem[] = [];
    if (includeActive && currentResult?.valid) {
      list.push({
        key: 'active',
        label: `${currentInput.beam_id} (Active)`,
        source: 'active',
        result: currentResult,
      });
    }
    for (const id of selectedIds) {
      const recMeta = savedDesigns.find((d) => d.id === id);
      const res = loadedSaved[id];
      if (recMeta && res?.valid) {
        list.push({
          key: `saved-${id}`,
          label: `${recMeta.beam_id} (#${id})`,
          source: 'saved',
          result: res,
        });
      }
    }
    list.push(...scenarios);
    return list;
  }, [includeActive, currentResult, currentInput.beam_id, selectedIds, savedDesigns, loadedSaved, scenarios]);

  const forceMomentData = items.map((it) => ({
    name: it.label,
    'Max Mu (kNm)': Number((it.result.analysis?.max_abs_moment_knm ?? 0).toFixed(1)),
    'Max Vu (kN)': Number((it.result.analysis?.max_abs_shear_kn ?? 0).toFixed(1)),
  }));

  const steelData = items.map((it) => ({
    name: it.label,
    'Bottom Ast (mm²)': Number((it.result.reinforcement?.bottom_bars.area_provided_mm2 ?? 0).toFixed(0)),
    'Top Ast (mm²)': Number((it.result.reinforcement?.top_bars.area_provided_mm2 ?? 0).toFixed(0)),
  }));

  const serviceData = items.map((it) => ({
    name: it.label,
    'Long-Term Defl. (mm)': Number((it.result.deflection?.long_term_total_mm ?? 0).toFixed(2)),
    'Permissible (mm)': Number((it.result.deflection?.permissible_total_mm ?? 0).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Compare Beam Results</h1>
          <p className="text-sm text-slate-500 mt-1">
            Compare bending moments, shear forces, reinforcement steel, deflection, and anchorage across saved beams or alternate support systems.
          </p>
        </div>
        {scenarios.length > 0 && (
          <button
            onClick={() => setScenarios([])}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Scenarios
          </button>
        )}
      </div>

      {/* Selector & Quick Compare Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="text-sm font-semibold text-slate-900">Compare Active Beam With Alternate Supports</div>
          <p className="text-xs text-slate-500">
            Re-runs the live IS 456:2000 engine using your current cross-section and loads under another support condition.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 mr-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeActive}
                onChange={(e) => setIncludeActive(e.target.checked)}
                className="rounded border-slate-300 text-[#2563EB]"
              />
              Include active beam ({currentInput.beam_id})
            </label>
            {(['simply_supported', 'fixed_ended', 'continuous'] as SupportCondition[]).map((sup) => (
              <button
                key={sup}
                disabled={busy || !currentResult?.valid || currentInput.support_condition === sup}
                onClick={() => addSupportScenario(sup)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] text-xs font-medium text-slate-700 disabled:opacity-45 transition-colors"
              >
                <Plus className="w-3 h-3" />
                {formatSupport(sup)}
              </button>
            ))}
          </div>
          {error && <div className="text-xs text-red-700 pt-1">{error}</div>}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-900">Saved Beams From Database</div>
            <span className="text-xs font-mono text-slate-500">{selectedIds.length} selected</span>
          </div>
          {savedDesigns.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No saved beam designs in SQLite yet. Save designs from New Beam Design to compare them here, or use the alternate support buttons on the left.
            </p>
          ) : (
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {savedDesigns.map((d) => {
                const checked = selectedIds.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className={`flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 ${
                      checked ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy}
                        onChange={() => toggleSavedDesign(d.id)}
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                      <span className="font-semibold text-slate-900 truncate">{d.beam_id}</span>
                      <span className="text-slate-500 truncate">
                        {formatBeamType(d.beam_type)} · {d.width_mm}×{d.overall_depth_mm}
                      </span>
                    </span>
                    <StatusText status={d.overall_status} compact />
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Comparison Charts */}
      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Select at least one beam or click an alternate support button above to compare results.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Peak Moment (kNm) & Shear (kN)</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={forceMomentData} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#CBD5E1' }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Max Mu (kNm)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Max Vu (kN)" fill="#0891B2" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Provided Steel Area (mm²)</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={steelData} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#CBD5E1' }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Bottom Ast (mm²)" fill="#0B1528" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Top Ast (mm²)" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Long-Term Deflection vs Limit (mm)</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={serviceData} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#CBD5E1' }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Long-Term Defl. (mm)" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Permissible (mm)" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Side-by-Side Comparison Matrix */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Side-by-Side Structural Comparison Matrix</h2>
              <span className="text-xs text-slate-500">{items.length} beam configuration{items.length === 1 ? '' : 's'}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4 font-semibold min-w-[180px]">Parameter</th>
                    {items.map((it) => (
                      <th key={it.key} className="py-2.5 px-4 font-semibold text-right min-w-[150px]">
                        <div className="text-slate-900">{it.label}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {formatSupport(it.result.input.support_condition)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {[
                    {
                      label: 'Beam Type',
                      render: (r: BeamDesignResult) => <span className="font-sans">{formatBeamType(r.input.beam_type)}</span>,
                    },
                    {
                      label: 'Effective Span (m)',
                      render: (r: BeamDesignResult) => r.section?.effective_span_m.toFixed(3) ?? '—',
                    },
                    {
                      label: 'Section (bw × D, mm)',
                      render: (r: BeamDesignResult) =>
                        r.section ? `${r.section.web_width_mm} × ${r.section.overall_depth_mm}` : '—',
                    },
                    {
                      label: 'Grades (Concrete / Steel)',
                      render: (r: BeamDesignResult) => `${r.input.concrete_grade} / ${r.input.steel_grade}`,
                    },
                    {
                      label: 'Max Sagging +Mu (kNm)',
                      render: (r: BeamDesignResult) => r.analysis?.max_positive_moment_knm.toFixed(2) ?? '—',
                    },
                    {
                      label: 'Max Hogging -Mu (kNm)',
                      render: (r: BeamDesignResult) => r.analysis?.max_negative_moment_knm.toFixed(2) ?? '—',
                    },
                    {
                      label: 'Max Shear Vu (kN)',
                      render: (r: BeamDesignResult) => r.analysis?.max_abs_shear_kn.toFixed(2) ?? '—',
                    },
                    {
                      label: 'Bottom Bars Provided',
                      render: (r: BeamDesignResult) =>
                        r.reinforcement
                          ? `${r.reinforcement.bottom_bars.label} (${r.reinforcement.bottom_bars.area_provided_mm2.toFixed(0)} mm²)`
                          : '—',
                    },
                    {
                      label: 'Top Bars Provided',
                      render: (r: BeamDesignResult) =>
                        r.reinforcement
                          ? `${r.reinforcement.top_bars.label} (${r.reinforcement.top_bars.area_provided_mm2.toFixed(0)} mm²)`
                          : '—',
                    },
                    {
                      label: 'Shear Stirrups (Support)',
                      render: (r: BeamDesignResult) =>
                        r.reinforcement
                          ? `${r.reinforcement.stirrup_legs}L-φ${r.reinforcement.stirrup_dia_mm} @ ${r.reinforcement.stirrup_spacing_support_mm}`
                          : '—',
                    },
                    {
                      label: 'Long-Term Deflection (mm)',
                      render: (r: BeamDesignResult) =>
                        r.deflection
                          ? `${r.deflection.long_term_total_mm} / ${r.deflection.permissible_total_mm}`
                          : '—',
                    },
                    {
                      label: 'Max Ld Required (mm)',
                      render: (r: BeamDesignResult) => r.development_length?.max_ld_required_mm ?? '—',
                    },
                    {
                      label: 'Overall Design Status',
                      render: (r: BeamDesignResult) => <StatusText status={r.overall_status} compact />,
                    },
                  ].map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-sans font-medium text-slate-700">{row.label}</td>
                      {items.map((it) => (
                        <td key={`${row.label}-${it.key}`} className="py-2.5 px-4 text-right text-slate-900">
                          {row.render(it.result)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
