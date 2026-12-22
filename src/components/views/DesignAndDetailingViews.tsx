import { ArrowRight, Download } from 'lucide-react';
import { BeamDesignResult, BeamType } from '../../types/beam.ts';
import { CalculationTable } from '../CalculationTable.tsx';
import { CrossSectionSVG, LongitudinalElevationSVG } from '../ReinforcementDrawings.tsx';
import { StatusText } from '../StatusText.tsx';

function downloadSvgElement(elementId: string, filename: string) {
  const svg = document.getElementById(elementId);
  if (!svg) return;
  const serialized = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function RccDesignView({ result }: { result: BeamDesignResult | null }) {
  if (!result || !result.flexure || !result.shear || !result.reinforcement || !result.section) {
    return <div className="text-sm text-slate-500 py-10">Provide valid beam inputs to compute RCC design.</div>;
  }

  const flex = result.flexure;
  const sh = result.shear;
  const reinf = result.reinforcement;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">RCC Flexural & Shear Design</h1>
          <p className="text-sm text-slate-500 mt-1">
            IS 456:2000 Limit State Design results, zone capacities, stirrup spacing, and master safety verification matrix.
          </p>
        </div>
        <StatusText status={result.overall_status} />
      </div>

      {/* Results KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Neutral Axis (xu / xu,max)</div><div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">{flex.sagging.xu_mm} / {flex.sagging.xu_max_mm} mm</div><div className="text-[11px] text-slate-400">{flex.sagging.classification}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Mu,lim / Capacity</div><div className="text-lg font-semibold font-mono tabular-nums text-[#2563EB] mt-1">{flex.mu_lim_knm} / {flex.moment_capacity_knm} kNm</div><div className="text-[11px] text-slate-400">Demand: {flex.governing_mu_sagging_knm} kNm</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Bottom Steel (Req / Prov)</div><div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">{flex.governing_bottom_ast_req_mm2} / {reinf.bottom_bars.area_provided_mm2} mm²</div><div className="text-[11px] text-slate-400">{reinf.bottom_bars.label} (pt={reinf.pt_bottom_pct}%)</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Top Steel (Req / Prov)</div><div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">{Math.max(flex.governing_top_ast_req_mm2, flex.governing_top_asc_req_mm2)} / {reinf.top_bars.area_provided_mm2} mm²</div><div className="text-[11px] text-slate-400">{reinf.top_bars.label}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Shear Stirrups</div><div className="text-lg font-semibold font-mono tabular-nums text-[#0891B2] mt-1">{sh.stirrup_legs}L-φ{sh.stirrup_dia_mm} @ {sh.sv_provided_support_mm}</div><div className="text-[11px] text-slate-400">τv={sh.tau_v_mpa} / τc={sh.tau_c_mpa} MPa</div></div>
      </div>

      {/* Master Safety Verification Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Safety Verification Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Category</th>
                <th className="py-2.5 px-4 font-semibold">Mandatory Check</th>
                <th className="py-2.5 px-4 font-semibold">Clause</th>
                <th className="py-2.5 px-4 font-semibold text-right">Demand</th>
                <th className="py-2.5 px-4 font-semibold text-right">Capacity</th>
                <th className="py-2.5 px-4 font-semibold text-right">Utilization</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.safety_checks.map((s) => (
                <tr key={s.check} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-600">{s.category}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{s.check}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">{s.clause}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">{s.demand}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">{s.capacity}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{s.utilization_pct !== null ? `${s.utilization_pct}%` : '—'}</td>
                  <td className="py-3 px-4"><StatusText status={s.status} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <CalculationTable title="Flexural Design Steps" subtitle={flex.sagging.neutral_axis_case} steps={flex.steps} />
      <CalculationTable title="Shear Design Steps" subtitle="IS 456:2000 Cl. 40, Table 19 & Table 20" steps={sh.steps} />
    </div>
  );
}

export function DevelopmentLengthView({ result }: { result: BeamDesignResult | null }) {
  const dev = result?.development_length;
  if (!result || !dev) {
    return <div className="text-sm text-slate-500 py-10">Provide valid beam inputs to verify development length and anchorage.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Development Length & Anchorage</h1>
          <p className="text-sm text-slate-500 mt-1">
            Ld = (φ × σs) / (4 × τbd) per IS 456:2000 Clause 26.2.1 with end-support anchorage verification and auto-correction.
          </p>
        </div>
        <StatusText status={dev.status} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Basic Bond Stress (τbd)</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{dev.tau_bd_basic_mpa} MPa</div><div className="text-[11px] text-slate-400">{result.input.concrete_grade} plain tension</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Design τbd (Tension)</div><div className="text-xl font-semibold font-mono tabular-nums text-[#2563EB] mt-1">{dev.tau_bd_tension_mpa} MPa</div><div className="text-[11px] text-slate-400">{dev.bar_type === 'deformed' ? '+60% HYSD bars' : 'Plain bars'}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Design τbd (Compression)</div><div className="text-xl font-semibold font-mono tabular-nums text-[#0891B2] mt-1">{dev.tau_bd_compression_mpa} MPa</div><div className="text-[11px] text-slate-400">+25% compression factor</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Governing Ld Required</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{dev.max_ld_required_mm} mm</div><div className="text-[11px] text-slate-400">Peak util: {dev.governing_utilization_pct}%</div></div>
      </div>

      {dev.auto_correction_log.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-semibold text-blue-900">Automatic Anchorage Correction Log</div>
          {dev.auto_correction_log.map((line, i) => (
            <div key={i} className="text-xs text-blue-800">• {line}</div>
          ))}
        </div>
      )}

      {/* Detailed Anchorage Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Support & Bar Anchorage Checks</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Bar Group & Location</th>
                <th className="py-2.5 px-4 font-semibold text-right">φ (mm)</th>
                <th className="py-2.5 px-4 font-semibold text-right">σs (MPa)</th>
                <th className="py-2.5 px-4 font-semibold text-right">τbd (MPa)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Ld Req (mm)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Provided (mm)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Util (%)</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dev.checks.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{c.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{c.clause} · {c.note}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{c.bar_dia_mm}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{c.steel_stress_mpa}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{c.tau_bd_mpa}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">{c.ld_required_mm}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">{c.anchorage_provided_mm}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    <div className="flex flex-col items-end gap-1">
                      <span>{c.utilization_pct}%</span>
                      <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${c.status === 'SAFE' ? 'bg-emerald-600' : 'bg-amber-600'}`}
                          style={{ width: `${Math.min(100, c.utilization_pct)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4"><StatusText status={c.status} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <CalculationTable title="Development Length Formula Derivation" steps={dev.steps} />
    </div>
  );
}

export function DetailingView({ result }: { result: BeamDesignResult | null }) {
  const reinf = result?.reinforcement;
  if (!result || !reinf || !result.section) {
    return <div className="text-sm text-slate-500 py-10">Provide valid beam inputs to generate reinforcement detailing drawings.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reinforcement Detailing</h1>
          <p className="text-sm text-slate-500 mt-1">
            Dynamically generated CAD-style longitudinal elevation and cross-section drawings from calculated bar layouts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadSvgElement('detailing-elevation-svg', `${result.input.beam_id}_elevation.svg`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Elevation SVG
          </button>
          <button
            onClick={() => downloadSvgElement('detailing-cross-svg', `${result.input.beam_id}_cross_section.svg`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Section SVG
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Longitudinal Beam Elevation & Anchorage</h2>
        <LongitudinalElevationSVG result={result} id="detailing-elevation-svg" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Beam Cross-Section (A–A)</h2>
          <CrossSectionSVG result={result} id="detailing-cross-svg" />
        </div>
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Reinforcement Schedule & Fit Check</h2>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {[
              { label: 'Bottom Main Bars', data: reinf.bottom_bars },
              { label: reinf.top_bars.role === 'top_hanger' ? 'Top Hanger Bars' : 'Top Main / Compression', data: reinf.top_bars },
            ].map((row) => (
              <div key={row.label} className="p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{row.label}</div>
                  <div className="font-mono text-slate-600 mt-0.5">
                    {row.data.label} · {row.data.area_provided_mm2} mm² (req {row.data.area_required_mm2} mm²)
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Clear spacing: {row.data.clear_spacing_mm} mm (min {row.data.min_required_spacing_mm} mm) · Layers: {row.data.bars_per_layer.join(' + ')}
                  </div>
                </div>
                <StatusText status={row.data.fits_in_width && row.data.spacing_ok ? 'SAFE' : 'REQUIRES REVISION'} compact />
              </div>
            ))}
            <div className="p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900">Shear Stirrups</div>
                <div className="font-mono text-slate-600 mt-0.5">
                  {reinf.stirrup_legs}-legged φ{reinf.stirrup_dia_mm} @ {reinf.stirrup_spacing_support_mm} mm c/c (support zone)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Midspan zone: {reinf.stirrup_spacing_midspan_mm} mm c/c · Cover: {result.section.clear_cover_mm} mm
                </div>
              </div>
              <StatusText status={result.shear?.status || 'NOT VERIFIED'} compact />
            </div>
            <div className="p-4">
              <div className="font-semibold text-slate-900">Side Face Reinforcement (IS 456 Cl. 26.5.1.3)</div>
              <div className="text-slate-600 mt-0.5">{reinf.side_face_reinf_note}</div>
            </div>
          </div>
        </div>
      </div>

      <CalculationTable title="Bar Selection & Spacing Verification" steps={reinf.steps} />
    </div>
  );
}

export function FlangedBeamView({
  kind,
  result,
  onSwitchToBeamType,
}: {
  kind: 't_beam' | 'l_beam';
  result: BeamDesignResult | null;
  onSwitchToBeamType: (type: BeamType) => void;
}) {
  const isMatch = result?.input.beam_type === kind;
  const title = kind === 't_beam' ? 'T-Beam Design Module' : 'L-Beam Design Module';
  const desc =
    kind === 't_beam'
      ? 'Effective flange width bf = min(l0/6 + bw + 6Df, b_actual), Case 1 (NA in flange) & Case 2 (NA below flange), web shear check.'
      : 'One-sided flange width bf = min(l0/12 + bw + 3Df, bw + slab_ext), flange compression, web shear check, and edge detailing.';

  if (!isMatch || !result?.section || !result.flexure || !result.shear || !result.reinforcement) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500 mt-2">{desc}</p>
        <p className="text-xs text-slate-400 mt-3">
          Currently active beam is <span className="font-medium text-slate-700">{result?.input.beam_type.replace('_', ' ')}</span>. Switch to {kind === 't_beam' ? 'T-Beam' : 'L-Beam'} to calculate and view live flanged design results.
        </p>
        <button
          onClick={() => onSwitchToBeamType(kind)}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors"
        >
          Configure {kind === 't_beam' ? 'T-Beam' : 'L-Beam'} Inputs
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const sec = result.section;
  const flex = result.flexure;
  const sh = result.shear;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500 mt-1">{desc}</p>
        </div>
        <StatusText status={result.overall_status} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Effective Flange (bf)</div><div className="text-xl font-semibold font-mono tabular-nums text-[#2563EB] mt-1">{sec.effective_flange_width_mm} mm</div><div className="text-[11px] text-slate-400">Actual: {sec.actual_flange_width_mm} mm</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Flange / Web (Df / bw)</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{sec.flange_thickness_mm} / {sec.web_width_mm} mm</div><div className="text-[11px] text-slate-400">D = {sec.overall_depth_mm} mm</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Neutral Axis (xu)</div><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{flex.sagging.xu_mm} mm</div><div className="text-[11px] text-slate-400">{flex.sagging.xu_mm <= sec.flange_thickness_mm ? 'Inside flange' : 'Below flange'}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Flange / Web Force</div><div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">{flex.sagging.flange_compression_kn} / {flex.sagging.web_compression_kn} kN</div><div className="text-[11px] text-slate-400">Cf / Cw compression</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs text-slate-500">Web Shear (bw)</div><div className="text-lg font-semibold font-mono tabular-nums text-[#0891B2] mt-1">{sh.tau_v_mpa} MPa</div><div className="text-[11px] text-slate-400">{sh.stirrup_legs}L-φ{sh.stirrup_dia_mm} @ {sh.sv_provided_support_mm} c/c</div></div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            {kind === 't_beam' ? 'T-Beam Cross-Section Detailing' : `L-Beam Cross-Section (Flange ${sec.flange_direction})`}
          </h2>
          <CrossSectionSVG result={result} id={`flanged-${kind}-svg`} />
        </div>
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Flanged Section Longitudinal Elevation</h2>
          <LongitudinalElevationSVG result={result} id={`flanged-${kind}-elev`} />
        </div>
      </div>

      <CalculationTable title={`${kind === 't_beam' ? 'T-Beam' : 'L-Beam'} Flexural Design Derivation`} subtitle={flex.sagging.neutral_axis_case} steps={flex.steps} />
      <CalculationTable title="Web Shear Design (Using bw)" steps={sh.steps} />
    </div>
  );
}
