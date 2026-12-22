import type { BeamInput, CalculationStep, SectionPropertiesResult } from '../../src/types/beam.ts';
import {
  CONCRETE_FCK,
  CONCRETE_UNIT_WEIGHT_KNM3,
  STEEL_ES_MPA,
  STEEL_FY,
  TAU_BD_PLAIN,
  TAU_C_MAX,
  XU_MAX_RATIO,
  round1,
  round2,
  round3,
} from './constants.ts';

export function computeSectionProperties(
  input: BeamInput,
  assumedBarDiaMm = 20,
  assumedStirrupDiaMm = 8
): SectionPropertiesResult {
  const steps: CalculationStep[] = [];
  const bw = input.width_mm;
  const D = input.overall_depth_mm;
  const cover = input.clear_cover_mm;

  const autoD = D - cover - assumedStirrupDiaMm - assumedBarDiaMm / 2;
  const d = !input.auto_effective_depth && input.effective_depth_mm ? input.effective_depth_mm : Math.max(autoD, 50);
  const dPrime = cover + assumedStirrupDiaMm + 16 / 2; // centroid of compression steel

  // Effective span per IS 456:2000 Clause 22.2
  const clearSpanMm = input.clear_span_m * 1000;
  let effectiveSpanMm = clearSpanMm;
  let effectiveSpanBasis = '';

  if (input.support_condition === 'cantilever') {
    effectiveSpanMm = clearSpanMm + d / 2;
    effectiveSpanBasis = 'Clear span + d/2 (IS 456 Cl. 22.2(c))';
    steps.push({
      title: 'Effective Span (Cantilever)',
      clause: 'IS 456 Cl. 22.2(c)',
      formula: 'Leff = L_clear + d / 2',
      substitution: `${round1(clearSpanMm)} + ${round1(d)} / 2`,
      result: round3(effectiveSpanMm / 1000).toFixed(3),
      unit: 'm',
    });
  } else if (input.support_condition === 'continuous' && input.continuous_spans && input.continuous_spans.length >= 2) {
    let totalMm = 0;
    let prevSup = input.left_support_width_mm;
    const spanStrs: string[] = [];
    for (const sp of input.continuous_spans) {
      const spClear = sp.clear_span_m * 1000;
      const cToC = spClear + (prevSup + sp.right_support_width_mm) / 2;
      const spEff = Math.min(cToC, spClear + d);
      totalMm += spEff;
      spanStrs.push(`${round3(spEff / 1000).toFixed(3)} m`);
      prevSup = sp.right_support_width_mm;
    }
    effectiveSpanMm = totalMm;
    effectiveSpanBasis = `Sum of ${input.continuous_spans.length} continuous effective spans: ${spanStrs.join(' + ')}`;
    steps.push({
      title: `Total Continuous Effective Span (${input.continuous_spans.length} Spans)`,
      clause: 'IS 456 Cl. 22.2(b)',
      formula: 'Σ Leff,i = Σ min(L_clear,i + (b_{i-1} + b_i)/2, L_clear,i + d)',
      substitution: spanStrs.join(' + '),
      result: round3(effectiveSpanMm / 1000).toFixed(3),
      unit: 'm',
      note: effectiveSpanBasis,
    });
  } else {
    const cToC = clearSpanMm + (input.left_support_width_mm + input.right_support_width_mm) / 2;
    const clearPlusD = clearSpanMm + d;
    effectiveSpanMm = Math.min(cToC, clearPlusD);
    effectiveSpanBasis =
      effectiveSpanMm === cToC
        ? 'Centre-to-centre distance between supports (governs per IS 456 Cl. 22.2(a))'
        : 'Clear span + effective depth d (governs per IS 456 Cl. 22.2(a))';
    steps.push({
      title: 'Effective Span',
      clause: 'IS 456 Cl. 22.2(a)',
      formula: 'Leff = min(L_clear + (b1 + b2)/2, L_clear + d)',
      substitution: `min(${round1(cToC)}, ${round1(clearPlusD)})`,
      result: round3(effectiveSpanMm / 1000).toFixed(3),
      unit: 'm',
      note: effectiveSpanBasis,
    });
  }

  const effectiveSpanM = effectiveSpanMm / 1000;

  // Flange properties per IS 456:2000 Clause 23.1.2
  const isFlanged = input.beam_type === 't_beam' || input.beam_type === 'l_beam';
  const Df = isFlanged ? input.flange_thickness_mm : 0;
  const actualBf = isFlanged ? Math.max(input.actual_flange_width_mm, bw) : bw;
  let bf = bw;
  let flangeFormulaUsed = 'Rectangular web width bw';

  if (input.beam_type === 't_beam') {
    // l0 = distance between points of zero moments (1.0*Leff for SS, ~0.7*Leff for fixed)
    const l0 = input.support_condition === 'fixed_ended' ? 0.7 * effectiveSpanMm : effectiveSpanMm;
    const bfCode = l0 / 6 + bw + 6 * Df;
    bf = Math.min(bfCode, actualBf);
    flangeFormulaUsed =
      bf === actualBf
        ? `min(l0/6 + bw + 6Df = ${round1(bfCode)} mm, actual bf = ${round1(actualBf)} mm)`
        : `l0/6 + bw + 6Df (l0 = ${round1(l0)} mm)`;
    steps.push({
      title: 'Effective Flange Width (T-Beam)',
      clause: 'IS 456 Cl. 23.1.2',
      formula: 'bf = min(l0 / 6 + bw + 6·Df, b_actual)',
      substitution: `min(${round1(l0)}/6 + ${bw} + 6×${Df}, ${actualBf})`,
      result: round1(bf).toFixed(1),
      unit: 'mm',
      note: flangeFormulaUsed,
    });
  } else if (input.beam_type === 'l_beam') {
    const l0 = input.support_condition === 'fixed_ended' ? 0.7 * effectiveSpanMm : effectiveSpanMm;
    const bfCode = l0 / 12 + bw + 3 * Df;
    const actualLimit = input.slab_extension_mm > 0 ? bw + input.slab_extension_mm : actualBf;
    const physicalActual = Math.max(bw, Math.min(actualBf, actualLimit));
    bf = Math.min(bfCode, physicalActual);
    flangeFormulaUsed = `min(l0/12 + bw + 3Df = ${round1(bfCode)} mm, actual width = ${round1(physicalActual)} mm)`;
    steps.push({
      title: 'Effective Flange Width (L-Beam)',
      clause: 'IS 456 Cl. 23.1.2',
      formula: 'bf = min(l0 / 12 + bw + 3·Df, bw + b_slab_ext)',
      substitution: `min(${round1(l0)}/12 + ${bw} + 3×${Df}, ${round1(physicalActual)})`,
      result: round1(bf).toFixed(1),
      unit: 'mm',
      note: flangeFormulaUsed,
    });
  }

  // Gross cross-section area, centroid, and Igross using parallel axis theorem
  let areaMm2: number;
  let yBarFromTop: number;
  let iGross: number;
  let selfWeightKnm: number;
  let selfWeightBasis: string;

  if (isFlanged && Df > 0 && bf > bw) {
    const A_flange = bf * Df;
    const A_web = bw * (D - Df);
    areaMm2 = A_flange + A_web;
    const y_flange = Df / 2;
    const y_web = Df + (D - Df) / 2;
    yBarFromTop = (A_flange * y_flange + A_web * y_web) / areaMm2;
    const I_flange = (bf * Math.pow(Df, 3)) / 12 + A_flange * Math.pow(yBarFromTop - y_flange, 2);
    const I_web = (bw * Math.pow(D - Df, 3)) / 12 + A_web * Math.pow(y_web - yBarFromTop, 2);
    iGross = I_flange + I_web;

    if (input.slab_self_weight_included) {
      // Only include stem/rib below flange to prevent double counting slab weight
      selfWeightKnm = (A_web / 1e6) * CONCRETE_UNIT_WEIGHT_KNM3;
      selfWeightBasis = `Web rib only: bw × (D - Df) × 25 kN/m³ (slab self-weight already in dead load)`;
    } else {
      // Include rib + flange area using actual effective flange width for self-weight if not already counted
      const A_sw = actualBf * Df + A_web;
      selfWeightKnm = (A_sw / 1e6) * CONCRETE_UNIT_WEIGHT_KNM3;
      selfWeightBasis = `Full flanged section (actual flange + web rib) × 25 kN/m³`;
    }
  } else {
    areaMm2 = bw * D;
    yBarFromTop = D / 2;
    iGross = (bw * Math.pow(D, 3)) / 12;
    selfWeightKnm = (areaMm2 / 1e6) * CONCRETE_UNIT_WEIGHT_KNM3;
    selfWeightBasis = `b × D × 25 kN/m³ = (${bw / 1000} × ${D / 1000}) × 25`;
  }

  if (!input.include_self_weight) {
    selfWeightKnm = 0;
    selfWeightBasis = 'Excluded by user (ensure self-weight is included in Dead Load input)';
  }

  const fck = CONCRETE_FCK[input.concrete_grade];
  const fy = STEEL_FY[input.steel_grade];
  const ec = 5000 * Math.sqrt(fck);
  const fcr = 0.7 * Math.sqrt(fck);
  const xuMaxRatio = XU_MAX_RATIO[input.steel_grade];
  const xuMaxMm = xuMaxRatio * d;
  const tauCMax = TAU_C_MAX[input.concrete_grade];
  const tauBdPlain = TAU_BD_PLAIN[input.concrete_grade];
  const tauBdTension = input.bar_type === 'deformed' ? 1.6 * tauBdPlain : tauBdPlain;
  const tauBdCompression = 1.25 * tauBdTension;

  steps.push({
    title: 'Effective Depth',
    clause: 'IS 456 Cl. 26.4',
    formula: 'd = D - cover - φ_stirrup - φ_main / 2',
    substitution: input.auto_effective_depth
      ? `${D} - ${cover} - ${assumedStirrupDiaMm} - ${assumedBarDiaMm}/2`
      : `User-defined effective depth`,
    result: round1(d).toFixed(1),
    unit: 'mm',
  });

  steps.push({
    title: 'Gross Moment of Inertia',
    clause: 'Structural Mechanics',
    formula: isFlanged ? 'I_gr = Σ(b·h³/12 + A·(y - ȳ)²)' : 'I_gr = b · D³ / 12',
    substitution: isFlanged
      ? `Flange (${round1(bf)}×${Df}) + Web (${bw}×${D - Df}), ȳ = ${round1(yBarFromTop)} mm`
      : `${bw} × ${D}³ / 12`,
    result: (iGross / 1e6).toFixed(2),
    unit: '×10⁶ mm⁴',
  });

  steps.push({
    title: 'Material Parameters',
    clause: 'IS 456 Cl. 6.2 & Cl. 26.2.1.1',
    formula: 'Ec = 5000√fck, fcr = 0.7√fck, τbd(tension)',
    substitution: `fck = ${fck} MPa, fy = ${fy} MPa, ${input.bar_type} bars`,
    result: `Ec=${round1(ec)} | τbd=${round2(tauBdTension)}`,
    unit: 'MPa',
  });

  return {
    beam_type: input.beam_type,
    support_condition: input.support_condition,
    effective_span_m: round3(effectiveSpanM),
    effective_span_basis: effectiveSpanBasis,
    web_width_mm: bw,
    overall_depth_mm: D,
    effective_depth_mm: round1(d),
    d_prime_mm: round1(dPrime),
    clear_cover_mm: cover,
    flange_thickness_mm: Df,
    actual_flange_width_mm: actualBf,
    effective_flange_width_mm: round1(bf),
    flange_formula_used: flangeFormulaUsed,
    flange_direction: input.flange_direction || 'right',
    cross_section_area_mm2: round1(areaMm2),
    gross_centroid_from_top_mm: round1(yBarFromTop),
    i_gross_mm4: iGross,
    fck_mpa: fck,
    fy_mpa: fy,
    ec_mpa: round1(ec),
    fcr_mpa: round2(fcr),
    es_mpa: STEEL_ES_MPA,
    xu_max_ratio: xuMaxRatio,
    xu_max_mm: round1(xuMaxMm),
    tau_c_max_mpa: tauCMax,
    tau_bd_plain_mpa: tauBdPlain,
    tau_bd_tension_mpa: round2(tauBdTension),
    tau_bd_compression_mpa: round2(tauBdCompression),
    self_weight_knm: round2(selfWeightKnm),
    self_weight_basis: selfWeightBasis,
    steps,
  };
}
