import { useState } from 'react';
import { BeamDesignResult } from '../../types/beam.ts';
import { CalculationTable } from '../CalculationTable.tsx';
import { BmdChart, DeflectionChart, SfdChart } from '../EngineeringCharts.tsx';
import { StatusText } from '../StatusText.tsx';

export function AnalysisOverviewView({ result }: { result: BeamDesignResult | null }) {
  const [mode, setMode] = useState<'factored' | 'service'>('factored');
  const an = result?.analysis;
  if (!result || !an) {
    return <div className="text-sm text-slate-500 py-10">Provide valid beam inputs to run structural analysis.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Structural Analysis</h1>
          <p className="text-sm text-slate-500 mt-1">{an.sign_convention}</p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            onClick={() => setMode('factored')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${mode === 'factored' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Factored (ULS)
          </button>
          <button
            onClick={() => setMode('service')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${mode === 'service' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Service (SLS)
          </button>
        </div>
      </div>

      {/* Reactions & Extremes */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Left Reaction (RA)', value: `${(mode === 'factored' ? an.left_reaction_factored_kn : an.left_reaction_service_kn).toFixed(2)} kN` },
          { label: 'Right Reaction (RB)', value: `${(mode === 'factored' ? an.right_reaction_factored_kn : an.right_reaction_service_kn).toFixed(2)} kN` },
          { label: 'Support Mom. (MA)', value: `${(mode === 'factored' ? an.left_support_moment_factored_knm : an.left_support_moment_service_knm).toFixed(2)} kNm` },
          { label: 'Max +V / -V', value: `${an.max_positive_shear_kn.toFixed(1)} / ${an.max_negative_shear_kn.toFixed(1)} kN` },
          { label: 'Max +M (Sag)', value: `${an.max_positive_moment_knm.toFixed(2)} kNm` },
          { label: 'Max -M (Hog)', value: `${an.max_negative_moment_knm.toFixed(2)} kNm` },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] text-slate-500">{k.label}</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">{k.value}</div>
          </div>
        ))}
      </div>

      {/* SFD & BMD side by side */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-900">Shear Force Diagram ({mode})</h2>
            <span className="text-xs font-mono text-[#0891B2]">Peak |V| = {an.max_abs_shear_kn.toFixed(2)} kN</span>
          </div>
          <SfdChart result={result} height={270} mode={mode} />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-900">Bending Moment Diagram ({mode})</h2>
            <span className="text-xs font-mono text-[#2563EB]">Peak |M| = {an.max_abs_moment_knm.toFixed(2)} kNm</span>
          </div>
          <BmdChart result={result} height={270} mode={mode} invertMoment />
        </div>
      </div>

      {/* Continuous Beam Support Reactions, Moments & Per-Span Summary */}
      {an.continuous_summary && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Continuous Beam Support Reactions & Moments</h2>
              <p className="text-xs text-slate-500 mt-0.5">{an.continuous_summary.method}</p>
            </div>
            <span className="text-xs font-mono text-slate-600">
              {an.continuous_summary.num_spans} Spans · Peak Reaction: {an.continuous_summary.max_reaction_kn.toFixed(2)} kN
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Support</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Position x (m)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Width (mm)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">R Service (kN)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">R Factored (kN)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">M Service (kNm)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">M Factored (kNm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {an.continuous_summary.support_positions_m.map((pos, idx) => {
                  const cs = an.continuous_summary!;
                  const isGov = idx === cs.max_hogging_support_index && Math.abs(cs.support_moments_factored_knm[idx]) > 0.01;
                  return (
                    <tr key={`cs-row-${idx}`} className={isGov ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}>
                      <td className="py-2.5 px-4 font-sans font-medium text-slate-900">
                        Support {idx + 1} ({idx === 0 || idx === cs.num_spans ? 'Exterior' : 'Interior'})
                        {isGov ? ' — Governing Hogging' : ''}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{pos.toFixed(3)}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{cs.support_widths_mm[idx] ?? 300}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{cs.support_reactions_service_kn[idx].toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#0891B2]">{cs.support_reactions_factored_kn[idx].toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{cs.support_moments_service_knm[idx].toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#2563EB]">{cs.support_moments_factored_knm[idx].toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {an.continuous_summary.span_lengths_m.map((sl, idx) => (
              <div key={`span-sum-${idx}`}>
                <div className="text-slate-500">Span {idx + 1} (Leff = {sl.toFixed(2)} m)</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                  +{an.continuous_summary!.span_max_sagging_knm[idx].toFixed(2)} kNm · δ={an.continuous_summary!.span_max_deflection_mm[idx].toFixed(2)} mm
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Critical Sections Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Shear & Moment at Critical Sections</h2>
          <span className="text-xs font-mono text-slate-500">
            Eq. Force Err: {an.equilibrium_force_error_kn} kN · Moment Closure Err: {an.equilibrium_moment_error_knm} kNm
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Critical Section</th>
                <th className="py-2.5 px-4 font-semibold text-right">Position x (m)</th>
                <th className="py-2.5 px-4 font-semibold text-right">V Service (kN)</th>
                <th className="py-2.5 px-4 font-semibold text-right">V Factored (kN)</th>
                <th className="py-2.5 px-4 font-semibold text-right">M Service (kNm)</th>
                <th className="py-2.5 px-4 font-semibold text-right">M Factored (kNm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {an.critical_points.map((cp) => (
                <tr key={`${cp.label}-${cp.x_m}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{cp.label}</td>
                  <td className="py-2.5 px-4 text-right text-slate-700">{cp.x_m.toFixed(3)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-700">{cp.shear_service_kn.toFixed(2)}</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-[#0891B2]">{cp.shear_factored_kn.toFixed(2)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-700">{cp.moment_service_knm.toFixed(2)}</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-[#2563EB]">{cp.moment_factored_knm.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <CalculationTable title="Structural Analysis Calculations" steps={an.steps} />
    </div>
  );
}

export function DiagramSingleView({
  kind,
  result,
}: {
  kind: 'sfd' | 'bmd' | 'deflection';
  result: BeamDesignResult | null;
}) {
  const [mode, setMode] = useState<'factored' | 'service'>('factored');
  const [invertMoment, setInvertMoment] = useState(true);

  if (!result || !result.analysis || !result.deflection) {
    return <div className="text-sm text-slate-500 py-10">Provide valid beam inputs to render diagrams.</div>;
  }

  const an = result.analysis;
  const defl = result.deflection;

  if (kind === 'sfd') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Shear Force Diagram (SFD)</h1>
            <p className="text-sm text-slate-500 mt-1">Interactive shear force distribution across effective span {result.section?.effective_span_m.toFixed(3)} m.</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button onClick={() => setMode('factored')} className={`px-3 py-1.5 text-xs font-medium rounded-md ${mode === 'factored' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Factored</button>
            <button onClick={() => setMode('service')} className={`px-3 py-1.5 text-xs font-medium rounded-md ${mode === 'service' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Service</button>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Max Positive Shear</div><div className="text-xl font-semibold font-mono tabular-nums text-[#0891B2] mt-1">{an.max_positive_shear_kn.toFixed(2)} kN</div><div className="text-[11px] text-slate-400">at x = {an.max_positive_shear_x_m.toFixed(3)} m</div></div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Max Negative Shear</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{an.max_negative_shear_kn.toFixed(2)} kN</div><div className="text-[11px] text-slate-400">at x = {an.max_negative_shear_x_m.toFixed(3)} m</div></div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Critical Shear (at d)</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{an.design_shear_vu_kn.toFixed(2)} kN</div><div className="text-[11px] text-slate-400">IS 456 Cl. 22.6.2</div></div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Shear Check</div><div className="mt-2"><StatusText status={result.shear?.status || 'NOT VERIFIED'} /></div><div className="text-[11px] text-slate-400 mt-1">τv = {result.shear?.tau_v_mpa} MPa</div></div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <SfdChart result={result} height={420} mode={mode} />
        </div>
        {result.shear && <CalculationTable title="Shear Design Verification" steps={result.shear.steps} />}
      </div>
    );
  }

  if (kind === 'bmd') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Bending Moment Diagram (BMD)</h1>
            <p className="text-sm text-slate-500 mt-1">Sagging (+M) plotted downward on the tension face by default (toggleable).</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setInvertMoment((v) => !v)} className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50">
              {invertMoment ? 'Tension-Side Down (IS)' : 'Standard +Y Up'}
            </button>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button onClick={() => setMode('factored')} className={`px-3 py-1.5 text-xs font-medium rounded-md ${mode === 'factored' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Factored</button>
              <button onClick={() => setMode('service')} className={`px-3 py-1.5 text-xs font-medium rounded-md ${mode === 'service' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Service</button>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Max Sagging (+M)</div><div className="text-xl font-semibold font-mono tabular-nums text-[#2563EB] mt-1">{an.max_positive_moment_knm.toFixed(2)} kNm</div><div className="text-[11px] text-slate-400">at x = {an.max_positive_moment_x_m.toFixed(3)} m</div></div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Max Hogging (-M)</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{an.max_negative_moment_knm.toFixed(2)} kNm</div><div className="text-[11px] text-slate-400">at x = {an.max_negative_moment_x_m.toFixed(3)} m</div></div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Moment Capacity</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{result.flexure?.moment_capacity_knm.toFixed(2)} kNm</div><div className="text-[11px] text-slate-400">Mu,lim = {result.flexure?.mu_lim_knm.toFixed(2)} kNm</div></div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Flexure Check</div><div className="mt-2"><StatusText status={result.flexure?.status || 'NOT VERIFIED'} /></div><div className="text-[11px] text-slate-400 mt-1">{result.flexure?.sagging.classification}</div></div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <BmdChart result={result} height={420} mode={mode} invertMoment={invertMoment} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Deflection Analysis</h1>
        <p className="text-sm text-slate-500 mt-1">Cracked-section effective moment of inertia (I_eff), creep, and shrinkage deflection per IS 456:2000 Annex C.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Immediate Defl.</div><div className="text-xl font-semibold font-mono tabular-nums text-[#0891B2] mt-1">{defl.immediate_total_mm} mm</div><div className="text-[11px] text-slate-400">DL: {defl.immediate_dead_mm} · LL: {defl.immediate_live_mm}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Creep + Shrinkage</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{(defl.creep_deflection_mm + defl.shrinkage_deflection_mm).toFixed(2)} mm</div><div className="text-[11px] text-slate-400">{defl.creep_deflection_mm} + {defl.shrinkage_deflection_mm} mm</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Long-Term Total</div><div className="text-xl font-semibold font-mono tabular-nums text-[#4F46E5] mt-1">{defl.long_term_total_mm} mm</div><div className="text-[11px] text-slate-400">at x = {defl.max_deflection_x_m.toFixed(2)} m</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Permissible (L/250)</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{defl.permissible_total_mm} mm</div><div className="text-[11px] text-slate-400">Post-part ≤ {defl.permissible_post_partition_mm} mm</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Serviceability Check</div><div className="mt-2"><StatusText status={defl.status} /></div><div className="text-[11px] text-slate-400 mt-1">L/d: {defl.span_to_depth_actual} / {defl.span_to_depth_allowable}</div></div>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <DeflectionChart result={result} height={400} />
      </div>
      <CalculationTable title="Cracked-Section Deflection Calculations" subtitle="IS 456:2000 Cl. 23.2 & Annex C" steps={defl.steps} />
    </div>
  );
}
