import { BeamDesignResult, BeamInput } from '../../types/beam.ts';
import { CalculationTable } from '../CalculationTable.tsx';
import { CrossSectionSVG } from '../ReinforcementDrawings.tsx';
import { formatBeamType, formatSupport } from '../../utils/defaults.ts';

interface GeometryViewProps {
  input: BeamInput;
  result: BeamDesignResult | null;
  onChange: (next: BeamInput) => void;
}

export function GeometryView({ input, result, onChange }: GeometryViewProps) {
  const sec = result?.section;
  const isFlanged = input.beam_type === 't_beam' || input.beam_type === 'l_beam';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Beam Geometry & Section Properties</h1>
        <p className="text-sm text-slate-500 mt-1">
          Effective span, flange width per IS 456 Cl. 23.1.2, gross moment of inertia, and live dimensional cross-section.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Quick Geometry Controls</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Clear Span (m)</label>
              <input type="number" step="0.1" value={input.clear_span_m} onChange={(e) => onChange({ ...input, clear_span_m: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Clear Cover (mm)</label>
              <input type="number" step="5" value={input.clear_cover_mm} onChange={(e) => onChange({ ...input, clear_cover_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">{isFlanged ? 'Web Width bw (mm)' : 'Width b (mm)'}</label>
              <input type="number" step="10" value={input.width_mm} onChange={(e) => onChange({ ...input, width_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Overall Depth D (mm)</label>
              <input type="number" step="25" value={input.overall_depth_mm} onChange={(e) => onChange({ ...input, overall_depth_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Left Support (mm)</label>
              <input type="number" step="10" value={input.left_support_width_mm} onChange={(e) => onChange({ ...input, left_support_width_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Right Support (mm)</label>
              <input type="number" step="10" disabled={input.support_condition === 'cantilever'} value={input.right_support_width_mm} onChange={(e) => onChange({ ...input, right_support_width_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-100" />
            </div>
            {isFlanged && (
              <>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Flange Thickness Df (mm)</label>
                  <input type="number" step="5" value={input.flange_thickness_mm} onChange={(e) => onChange({ ...input, flange_thickness_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Actual Flange Width (mm)</label>
                  <input type="number" step="50" value={input.actual_flange_width_mm} onChange={(e) => onChange({ ...input, actual_flange_width_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums" />
                </div>
              </>
            )}
          </div>

          {sec && (
            <dl className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-slate-500">Beam System</dt><dd className="font-medium text-slate-900">{formatBeamType(sec.beam_type)}</dd></div>
              <div><dt className="text-slate-500">Support</dt><dd className="font-medium text-slate-900">{formatSupport(sec.support_condition)}</dd></div>
              <div><dt className="text-slate-500">Effective Span (Leff)</dt><dd className="font-mono tabular-nums font-semibold text-slate-900">{sec.effective_span_m.toFixed(3)} m</dd></div>
              <div><dt className="text-slate-500">Effective Depth (d)</dt><dd className="font-mono tabular-nums font-semibold text-slate-900">{sec.effective_depth_mm.toFixed(1)} mm</dd></div>
              <div><dt className="text-slate-500">Cross-Section Area</dt><dd className="font-mono tabular-nums font-semibold text-slate-900">{(sec.cross_section_area_mm2 / 1e3).toFixed(1)} ×10³ mm²</dd></div>
              <div><dt className="text-slate-500">I_gross</dt><dd className="font-mono tabular-nums font-semibold text-slate-900">{(sec.i_gross_mm4 / 1e6).toFixed(2)} ×10⁶ mm⁴</dd></div>
              <div><dt className="text-slate-500">Centroid ȳ (from top)</dt><dd className="font-mono tabular-nums font-semibold text-slate-900">{sec.gross_centroid_from_top_mm.toFixed(1)} mm</dd></div>
              <div><dt className="text-slate-500">Self-Weight</dt><dd className="font-mono tabular-nums font-semibold text-slate-900">{sec.self_weight_knm.toFixed(2)} kN/m</dd></div>
              {isFlanged && (
                <div className="col-span-2 pt-2 border-t border-slate-100">
                  <dt className="text-slate-500">Effective Flange Width (bf)</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#2563EB]">{sec.effective_flange_width_mm.toFixed(1)} mm</dd>
                  <dd className="text-[11px] text-slate-500 mt-0.5">{sec.flange_formula_used}</dd>
                </div>
              )}
            </dl>
          )}
        </div>

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Parametric Cross-Section Drawing</h2>
          {result ? <CrossSectionSVG result={result} id="geometry-cross-section-svg" /> : null}
        </div>
      </div>

      {sec && <CalculationTable title="Section Property Derivation" subtitle="IS 456:2000 Cl. 22.2 & Cl. 23.1.2" steps={sec.steps} />}
    </div>
  );
}

export function LoadAnalysisView({
  result,
  onNavigateEdit,
}: {
  result: BeamDesignResult | null;
  onNavigateEdit: () => void;
}) {
  const loads = result?.loads;
  if (!loads || !result?.section) {
    return <div className="text-sm text-slate-500 py-10">Provide valid beam inputs to compute load analysis.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Load Analysis</h1>
          <p className="text-sm text-slate-500 mt-1">
            Breakdown of self-weight, superimposed dead load, live load, service load, and IS 456 factored load combinations.
          </p>
        </div>
        <button onClick={onNavigateEdit} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap">
          Edit Loads
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Self-Weight', value: `${loads.self_weight_knm.toFixed(2)} kN/m`, sub: 'No double-counting' },
          { label: 'Total Dead UDL', value: `${loads.total_dead_udl_knm.toFixed(2)} kN/m`, sub: 'SW + DL + Add. DL' },
          { label: 'Live Load UDL', value: `${loads.total_live_udl_knm.toFixed(2)} kN/m`, sub: 'Unfactored' },
          { label: 'Service UDL', value: `${loads.service_udl_knm.toFixed(2)} kN/m`, sub: '1.0(DL + LL)' },
          { label: 'Factored UDL (wu)', value: `${loads.factored_udl_knm.toFixed(2)} kN/m`, sub: '1.5(DL + LL)' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{k.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">{k.value}</div>
            <div className="text-[11px] text-slate-400 mt-1">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Load Combinations Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">IS 456:2000 Load Combinations (Table 18)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Combination</th>
                <th className="py-2.5 px-4 font-semibold">Clause</th>
                <th className="py-2.5 px-4 font-semibold text-right">γDL</th>
                <th className="py-2.5 px-4 font-semibold text-right">γLL</th>
                <th className="py-2.5 px-4 font-semibold text-right">UDL (kN/m)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Point Loads (kN)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Total Load (kN)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {loads.combinations.map((c) => (
                <tr key={c.name} className={c.governing ? 'bg-blue-50/40' : ''}>
                  <td className="py-3 px-4 font-sans font-medium text-slate-900">
                    {c.name} {c.governing && <span className="text-[11px] text-[#2563EB] font-semibold ml-1.5">· Governing ULS</span>}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{c.clause}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{c.dl_factor.toFixed(1)}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{c.ll_factor.toFixed(1)}</td>
                  <td className="py-3 px-4 text-right text-slate-900 font-semibold">{c.udl_knm.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-slate-900">{c.total_point_kn.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-slate-900 font-semibold">{c.total_vertical_kn.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <CalculationTable title="Load Derivation Steps" subtitle="IS 875 Part 1 & IS 456:2000" steps={loads.steps} />
    </div>
  );
}
