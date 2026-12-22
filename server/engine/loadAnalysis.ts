import type {
  BeamInput,
  CalculationStep,
  LoadAnalysisResult,
  LoadCombinationRow,
  SectionPropertiesResult,
} from '../../src/types/beam.ts';
import { round2 } from './constants.ts';

export function computeLoadAnalysis(
  input: BeamInput,
  section: SectionPropertiesResult
): LoadAnalysisResult {
  const L = section.effective_span_m;
  const selfWeight = section.self_weight_knm;
  const dlSuper = input.dead_load_knm || 0;
  const dlAdd = input.additional_dead_load_knm || 0;
  const llUdl = input.live_load_knm || 0;

  const totalDeadUdl = selfWeight + dlSuper + dlAdd;
  const serviceUdl = totalDeadUdl + llUdl;
  const factoredUdl = 1.5 * (totalDeadUdl + llUdl);

  const pointLoads = (input.point_loads || []).map((pl) => ({
    ...pl,
    position_m: Math.min(Math.max(0, pl.position_m), L),
    factored_kn: round2(pl.magnitude_kn * 1.5),
  }));

  const appliedMoments = (input.applied_moments || []).map((am) => ({
    ...am,
    position_m: Math.min(Math.max(0, am.position_m), L),
    factored_knm: round2(am.magnitude_knm * 1.5),
  }));

  const uvlLoads = (input.uvl_loads || []).map((u) => {
    const start_m = Math.min(Math.max(0, u.start_m), L);
    const end_m = Math.min(Math.max(start_m, u.end_m), L);
    const len = end_m - start_m;
    const totSvc = 0.5 * (u.w_start_knm + u.w_end_knm) * len;
    return {
      ...u,
      start_m,
      end_m,
      w_start_factored_knm: round2(u.w_start_knm * 1.5),
      w_end_factored_knm: round2(u.w_end_knm * 1.5),
      total_service_kn: round2(totSvc),
      total_factored_kn: round2(totSvc * 1.5),
    };
  });

  const deadPt = pointLoads.filter((p) => p.load_type === 'dead').reduce((s, p) => s + p.magnitude_kn, 0);
  const livePt = pointLoads.filter((p) => p.load_type === 'live').reduce((s, p) => s + p.magnitude_kn, 0);
  const servicePt = deadPt + livePt;
  const factoredPt = 1.5 * servicePt;

  const deadUvlForce = uvlLoads.filter((u) => u.load_type === 'dead').reduce((s, u) => s + u.total_service_kn, 0);
  const liveUvlForce = uvlLoads.filter((u) => u.load_type === 'live').reduce((s, u) => s + u.total_service_kn, 0);
  const serviceUvlForce = deadUvlForce + liveUvlForce;
  const factoredUvlForce = 1.5 * serviceUvlForce;

  const totalServiceVertical = serviceUdl * L + servicePt + serviceUvlForce;
  const totalFactoredVertical = factoredUdl * L + factoredPt + factoredUvlForce;

  const combinations: LoadCombinationRow[] = [
    {
      name: '1.5(DL + LL) — Collapse',
      clause: 'IS 456 Table 18',
      dl_factor: 1.5,
      ll_factor: 1.5,
      udl_knm: round2(1.5 * totalDeadUdl + 1.5 * llUdl),
      total_point_kn: round2(1.5 * (deadPt + deadUvlForce) + 1.5 * (livePt + liveUvlForce)),
      total_vertical_kn: round2(totalFactoredVertical),
      governing: true,
    },
    {
      name: '1.5 DL — Dead Only',
      clause: 'IS 456 Table 18',
      dl_factor: 1.5,
      ll_factor: 0,
      udl_knm: round2(1.5 * totalDeadUdl),
      total_point_kn: round2(1.5 * (deadPt + deadUvlForce)),
      total_vertical_kn: round2(1.5 * totalDeadUdl * L + 1.5 * (deadPt + deadUvlForce)),
      governing: false,
    },
    {
      name: '1.0(DL + LL) — Serviceability',
      clause: 'IS 456 Table 18',
      dl_factor: 1.0,
      ll_factor: 1.0,
      udl_knm: round2(serviceUdl),
      total_point_kn: round2(servicePt + serviceUvlForce),
      total_vertical_kn: round2(totalServiceVertical),
      governing: false,
    },
    {
      name: '1.0 DL — Permanent Load',
      clause: 'IS 456 Annex C',
      dl_factor: 1.0,
      ll_factor: 0,
      udl_knm: round2(totalDeadUdl),
      total_point_kn: round2(deadPt + deadUvlForce),
      total_vertical_kn: round2(totalDeadUdl * L + deadPt + deadUvlForce),
      governing: false,
    },
  ];

  const steps: CalculationStep[] = [
    {
      title: 'Beam Self-Weight',
      clause: 'IS 875 Part 1',
      formula: 'w_sw = Area × 25 kN/m³',
      substitution: section.self_weight_basis,
      result: round2(selfWeight).toFixed(2),
      unit: 'kN/m',
    },
    {
      title: 'Total Dead Load (UDL)',
      clause: 'IS 875 Part 1',
      formula: 'w_DL = w_sw + w_DL,sup + w_DL,add',
      substitution: `${round2(selfWeight)} + ${round2(dlSuper)} + ${round2(dlAdd)}`,
      result: round2(totalDeadUdl).toFixed(2),
      unit: 'kN/m',
    },
    {
      title: 'Service Load (UDL)',
      clause: 'IS 456 Table 18',
      formula: 'w_ser = 1.0 × (w_DL + w_LL)',
      substitution: `${round2(totalDeadUdl)} + ${round2(llUdl)}`,
      result: round2(serviceUdl).toFixed(2),
      unit: 'kN/m',
    },
    {
      title: 'Factored Design Load (UDL)',
      clause: 'IS 456 Table 18',
      formula: 'w_u = 1.5 × (w_DL + w_LL)',
      substitution: `1.5 × (${round2(totalDeadUdl)} + ${round2(llUdl)})`,
      result: round2(factoredUdl).toFixed(2),
      unit: 'kN/m',
    },
    ...(uvlLoads.length > 0
      ? [
          {
            title: 'Uniformly Varying Loads (UVL)',
            clause: 'IS 875 & Statics',
            formula: 'F_uvl = ½ · (w1 + w2) · (x_end - x_start)',
            substitution: `${uvlLoads.length} UVL segment(s) · Service=${round2(serviceUvlForce)} kN`,
            result: round2(factoredUvlForce).toFixed(2),
            unit: 'kN (factored)',
          },
        ]
      : []),
    {
      title: 'Total Factored Vertical Load',
      clause: 'IS 456 Cl. 36.4',
      formula: 'W_u = w_u × Leff + Σ P_u + Σ F_uvl,u',
      substitution: `${round2(factoredUdl)} × ${L.toFixed(3)} + ${round2(factoredPt)} + ${round2(factoredUvlForce)}`,
      result: round2(totalFactoredVertical).toFixed(2),
      unit: 'kN',
    },
  ];

  return {
    self_weight_knm: round2(selfWeight),
    dead_load_superimposed_knm: round2(dlSuper),
    additional_dead_load_knm: round2(dlAdd),
    total_dead_udl_knm: round2(totalDeadUdl),
    total_live_udl_knm: round2(llUdl),
    service_udl_knm: round2(serviceUdl),
    factored_udl_knm: round2(factoredUdl),
    total_dead_point_kn: round2(deadPt),
    total_live_point_kn: round2(livePt),
    total_service_point_kn: round2(servicePt),
    total_factored_point_kn: round2(factoredPt),
    total_uvl_service_kn: round2(serviceUvlForce),
    total_uvl_factored_kn: round2(factoredUvlForce),
    total_service_load_kn: round2(totalServiceVertical),
    total_factored_load_kn: round2(totalFactoredVertical),
    combinations,
    point_loads_factored: pointLoads,
    applied_moments_factored: appliedMoments,
    uvl_loads_factored: uvlLoads,
    steps,
  };
}
