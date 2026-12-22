import type {
  CalculationStep,
  DesignStatus,
  FlexuralZoneResult,
  SectionPropertiesResult,
  SteelGrade,
} from '../../src/types/beam.ts';
import { getSteelStressFromStrain, round1, round2 } from './constants.ts';

/**
 * Computes flexural moment capacity of a singly-reinforced rectangular section
 * given xu (mm), width b (mm), effective depth d (mm), fck (MPa).
 */
function rectMomentFromXu(b: number, d: number, fck: number, xu: number): number {
  return (0.36 * fck * b * xu * (d - 0.416 * xu)) / 1e6; // kNm
}

/**
 * Computes compression force and moment of a flanged section (T or L) in sagging
 * for a given neutral axis depth xu > Df (mm).
 */
function flangedComponentsFromXu(
  bf: number,
  bw: number,
  Df: number,
  d: number,
  fck: number,
  xu: number
): { cfKn: number; cwKn: number; muF_knm: number; muW_knm: number; yf: number; isVariable: boolean } {
  const isVariable = Df / d > 0.2;
  const yf = isVariable ? Math.min(0.15 * xu + 0.65 * Df, Df) : Df;
  const cwN = 0.36 * fck * bw * xu;
  const cfN = 0.447 * fck * (bf - bw) * yf;
  const muWNm = cwN * (d - 0.416 * xu);
  const muFNm = cfN * (d - 0.5 * yf);
  return {
    cfKn: cfN / 1000,
    cwKn: cwN / 1000,
    muF_knm: muFNm / 1e6,
    muW_knm: muWNm / 1e6,
    yf,
    isVariable,
  };
}

export function designRectangularFlexureZone(params: {
  zone: 'sagging' | 'hogging_left' | 'hogging_right';
  label: string;
  muKnm: number;
  b: number;
  section: SectionPropertiesResult;
  steelGrade: SteelGrade;
  forceDoubly?: boolean;
}): FlexuralZoneResult {
  const { zone, label, muKnm, b, section, steelGrade, forceDoubly } = params;
  const steps: CalculationStep[] = [];
  const d = section.effective_depth_mm;
  const dPrime = section.d_prime_mm;
  const fck = section.fck_mpa;
  const fy = section.fy_mpa;
  const xuMax = section.xu_max_mm;
  const astMin = (0.85 * b * d) / fy;
  const astMax = 0.04 * b * section.overall_depth_mm;
  const ascMax = 0.04 * b * section.overall_depth_mm;

  const muLim = rectMomentFromXu(b, d, fck, xuMax);

  if (muKnm <= 0.01) {
    return {
      zone,
      label,
      mu_knm: 0,
      mu_lim_knm: round2(muLim),
      is_doubly_reinforced: false,
      section_behavior: 'rectangular',
      neutral_axis_case: 'Minimum reinforcement governs',
      b_effective_used_mm: b,
      xu_mm: 0,
      xu_max_mm: round1(xuMax),
      yf_mm: 0,
      flange_compression_kn: 0,
      web_compression_kn: 0,
      mu_flange_knm: 0,
      mu_web_knm: round2(muLim),
      ast_required_mm2: round1(astMin),
      asc_required_mm2: 0,
      ast_min_mm2: round1(astMin),
      ast_max_mm2: round1(astMax),
      asc_max_mm2: round1(ascMax),
      fsc_mpa: 0,
      moment_capacity_knm: round2(muLim),
      classification: 'Under-reinforced',
      status: 'SAFE',
      steps: [
        {
          title: `${label} — Limiting Moment`,
          clause: 'IS 456 Annex G',
          formula: 'Mu,lim = 0.36·fck·b·xu,max·(d - 0.416·xu,max)',
          substitution: `0.36×${fck}×${b}×${round1(xuMax)}×(${d}-0.416×${round1(xuMax)})`,
          result: round2(muLim).toFixed(2),
          unit: 'kNm',
          note: 'No design moment demand in this zone; minimum reinforcement applies.',
        },
      ],
    };
  }

  steps.push({
    title: `${label} — Limiting Moment Capacity`,
    clause: 'IS 456 Annex G (G-1.1)',
    formula: 'Mu,lim = 0.36·fck·b·xu,max·(d - 0.416·xu,max)',
    substitution: `0.36×${fck}×${b}×${round1(xuMax)}×(${d} - 0.416×${round1(xuMax)}) / 10⁶`,
    result: round2(muLim).toFixed(2),
    unit: 'kNm',
  });

  if (muKnm <= muLim && !forceDoubly) {
    // Singly reinforced section
    const muNmm = muKnm * 1e6;
    const disc = 1 - (4.6 * muNmm) / (fck * b * d * d);
    const astCalc =
      disc >= 0 ? (0.5 * fck * b * d / fy) * (1 - Math.sqrt(disc)) : astMax + 1;
    const astReq = Math.max(astCalc, astMin);
    const xu = (0.87 * fy * astCalc) / (0.36 * fck * b);
    const cwKn = (0.36 * fck * b * xu) / 1000;
    const capacity = rectMomentFromXu(b, d, fck, Math.min(xu, xuMax));
    const status: DesignStatus = astReq <= astMax ? 'SAFE' : 'REQUIRES REVISION';

    steps.push({
      title: `${label} — Neutral Axis Depth (Singly)`,
      clause: 'IS 456 Annex G (G-1.1)',
      formula: 'xu = 0.87·fy·Ast / (0.36·fck·b)',
      substitution: `0.87×${fy}×${round1(astCalc)} / (0.36×${fck}×${b})`,
      result: round1(xu).toFixed(1),
      unit: 'mm',
      note: `xu/d = ${(xu / d).toFixed(3)} ≤ xu,max/d = ${section.xu_max_ratio.toFixed(3)} (Under-reinforced)`,
    });

    steps.push({
      title: `${label} — Required Tension Steel`,
      clause: 'IS 456 Annex G & Cl. 26.5.1.1',
      formula: 'Ast = max(0.5·(fck/fy)·[1 - √(1 - 4.6·Mu/(fck·b·d²))]·b·d, 0.85·b·d/fy)',
      substitution: `max(${round1(astCalc)} mm², Ast,min = ${round1(astMin)} mm²)`,
      result: round1(astReq).toFixed(1),
      unit: 'mm²',
      status,
    });

    return {
      zone,
      label,
      mu_knm: round2(muKnm),
      mu_lim_knm: round2(muLim),
      is_doubly_reinforced: false,
      section_behavior: b === section.web_width_mm ? 'rectangular' : 'rectangular_flange_na_in_flange',
      neutral_axis_case: 'Singly reinforced (xu ≤ xu,max)',
      b_effective_used_mm: b,
      xu_mm: round1(xu),
      xu_max_mm: round1(xuMax),
      yf_mm: 0,
      flange_compression_kn: 0,
      web_compression_kn: round2(cwKn),
      mu_flange_knm: 0,
      mu_web_knm: round2(capacity),
      ast_required_mm2: round1(astReq),
      asc_required_mm2: 0,
      ast_min_mm2: round1(astMin),
      ast_max_mm2: round1(astMax),
      asc_max_mm2: round1(ascMax),
      fsc_mpa: 0,
      moment_capacity_knm: round2(Math.max(capacity, muKnm)),
      classification: Math.abs(xu - xuMax) < 2 ? 'Balanced' : 'Under-reinforced',
      status,
      steps,
    };
  }

  // Doubly reinforced section (Mu > Mu,lim)
  const mu2Knm = Math.max(0, muKnm - muLim);
  const mu2Nmm = mu2Knm * 1e6;
  const esc = 0.0035 * (1 - dPrime / xuMax);
  const fsc = getSteelStressFromStrain(steelGrade, esc);
  const fscEff = Math.max(fsc - 0.447 * fck, 50);
  const leverArmC = Math.max(d - dPrime, 20);

  const ascReq = mu2Nmm / (fscEff * leverArmC);
  const ast1 = (0.36 * fck * b * xuMax) / (0.87 * fy);
  const ast2 = (fscEff * ascReq) / (0.87 * fy);
  const astReq = Math.max(ast1 + ast2, astMin);

  const okLimits = astReq <= astMax && ascReq <= ascMax;
  const status: DesignStatus = okLimits ? 'SAFE' : 'REQUIRES REVISION';

  steps.push({
    title: `${label} — Doubly Reinforced Excess Moment`,
    clause: 'IS 456 Annex G (G-1.2)',
    formula: 'Mu2 = Mu - Mu,lim',
    substitution: `${round2(muKnm)} - ${round2(muLim)}`,
    result: round2(mu2Knm).toFixed(2),
    unit: 'kNm',
    note: muKnm > muLim ? 'Mu exceeds Mu,lim; compression steel is required.' : 'Doubly reinforced mode selected by user.',
  });

  steps.push({
    title: `${label} — Compression Steel Stress (fsc)`,
    clause: 'IS 456 Cl. 38.1 & SP 16',
    formula: 'εsc = 0.0035·(1 - d′/xu,max)',
    substitution: `0.0035×(1 - ${dPrime}/${round1(xuMax)}) = ${esc.toFixed(5)}`,
    result: round1(fsc).toFixed(1),
    unit: 'MPa',
  });

  steps.push({
    title: `${label} — Compression Steel Required (Asc)`,
    clause: 'IS 456 Annex G (G-1.2)',
    formula: 'Asc = Mu2 / [(fsc - 0.447·fck)·(d - d′)]',
    substitution: `${round2(mu2Knm)}×10⁶ / [(${round1(fsc)} - 0.447×${fck})×(${d} - ${dPrime})]`,
    result: round1(ascReq).toFixed(1),
    unit: 'mm²',
    status: ascReq <= ascMax ? 'SAFE' : 'REQUIRES REVISION',
  });

  steps.push({
    title: `${label} — Total Tension Steel Required (Ast)`,
    clause: 'IS 456 Annex G (G-1.2)',
    formula: 'Ast = Ast1 + Ast2',
    substitution: `${round1(ast1)} + ${round1(ast2)}`,
    result: round1(astReq).toFixed(1),
    unit: 'mm²',
    status,
  });

  return {
    zone,
    label,
    mu_knm: round2(muKnm),
    mu_lim_knm: round2(muLim),
    is_doubly_reinforced: true,
    section_behavior: 'rectangular',
    neutral_axis_case: 'Doubly reinforced (Mu > Mu,lim, xu = xu,max)',
    b_effective_used_mm: b,
    xu_mm: round1(xuMax),
    xu_max_mm: round1(xuMax),
    yf_mm: 0,
    flange_compression_kn: 0,
    web_compression_kn: round2((0.36 * fck * b * xuMax) / 1000),
    mu_flange_knm: 0,
    mu_web_knm: round2(muLim),
    ast_required_mm2: round1(astReq),
    asc_required_mm2: round1(ascReq),
    ast_min_mm2: round1(astMin),
    ast_max_mm2: round1(astMax),
    asc_max_mm2: round1(ascMax),
    fsc_mpa: round1(fsc),
    moment_capacity_knm: round2(muLim + mu2Knm),
    classification: 'Doubly-reinforced',
    status,
    steps,
  };
}

export function designFlangedSaggingZone(params: {
  label: string;
  muKnm: number;
  section: SectionPropertiesResult;
  steelGrade: SteelGrade;
}): FlexuralZoneResult {
  const { label, muKnm, section, steelGrade } = params;
  const steps: CalculationStep[] = [];
  const bf = section.effective_flange_width_mm;
  const bw = section.web_width_mm;
  const Df = section.flange_thickness_mm;
  const d = section.effective_depth_mm;
  const dPrime = section.d_prime_mm;
  const fck = section.fck_mpa;
  const fy = section.fy_mpa;
  const xuMax = section.xu_max_mm;

  const astMin = (0.85 * bw * d) / fy;
  const astMax = 0.04 * bw * section.overall_depth_mm;
  const ascMax = 0.04 * bw * section.overall_depth_mm;

  // Check if neutral axis lies within flange (xu <= Df)
  const muAtFlangeBottom = rectMomentFromXu(bf, d, fck, Math.min(Df, xuMax));
  const limComp = flangedComponentsFromXu(bf, bw, Df, d, fck, Math.max(xuMax, Df));
  const muLimFlanged = xuMax <= Df ? muAtFlangeBottom : limComp.muW_knm + limComp.muF_knm;

  steps.push({
    title: 'Flange Depth Capacity Check (xu = Df)',
    clause: 'IS 456 Annex G (G-2.1)',
    formula: 'Mu,f = 0.36·fck·bf·Df·(d - 0.416·Df)',
    substitution: `0.36×${fck}×${round1(bf)}×${Df}×(${d} - 0.416×${Df}) / 10⁶`,
    result: round2(muAtFlangeBottom).toFixed(2),
    unit: 'kNm',
    note:
      muKnm <= muAtFlangeBottom
        ? `Mu (${round2(muKnm)}) ≤ Mu,f (${round2(muAtFlangeBottom)}) → Case 1: Neutral axis lies inside flange.`
        : `Mu (${round2(muKnm)}) > Mu,f (${round2(muAtFlangeBottom)}) → Case 2: Neutral axis falls below flange.`,
  });

  // Case 1: Neutral axis within flange (or Df >= xu,max)
  if (muKnm <= muAtFlangeBottom || Df >= xuMax) {
    const res = designRectangularFlexureZone({
      zone: 'sagging',
      label,
      muKnm,
      b: bf,
      section,
      steelGrade,
    });
    // Use web width for min/max steel limits per IS 456 Cl. 26.5.1.1
    const astMinWeb = astMin;
    const astMaxWeb = astMax;
    res.ast_min_mm2 = round1(astMinWeb);
    res.ast_max_mm2 = round1(astMaxWeb);
    res.ast_required_mm2 = round1(Math.max(res.ast_required_mm2, astMinWeb));
    res.section_behavior = 'rectangular_flange_na_in_flange';
    res.neutral_axis_case = 'Case 1: Neutral axis within flange (xu ≤ Df)';
    res.flange_compression_kn = res.web_compression_kn;
    res.web_compression_kn = 0;
    res.mu_flange_knm = res.mu_web_knm;
    res.mu_web_knm = 0;
    res.mu_lim_knm = round2(muLimFlanged);
    res.steps = [...steps, ...res.steps];
    res.status = res.ast_required_mm2 <= astMaxWeb ? 'SAFE' : 'REQUIRES REVISION';
    return res;
  }

  // Case 2: Neutral axis below flange (xu > Df)
  if (muKnm <= muLimFlanged) {
    // Solve exact xu via bisection in [Df, xuMax]
    let lo = Df;
    let hi = xuMax;
    let xu = (lo + hi) / 2;
    for (let i = 0; i < 60; i++) {
      xu = (lo + hi) / 2;
      const c = flangedComponentsFromXu(bf, bw, Df, d, fck, xu);
      const m = c.muW_knm + c.muF_knm;
      if (m < muKnm) lo = xu;
      else hi = xu;
    }

    const comp = flangedComponentsFromXu(bf, bw, Df, d, fck, xu);
    const totalCKn = comp.cfKn + comp.cwKn;
    const astCalc = (totalCKn * 1000) / (0.87 * fy);
    const astReq = Math.max(astCalc, astMin);
    const status: DesignStatus = astReq <= astMax ? 'SAFE' : 'REQUIRES REVISION';

    const subcaseLabel = comp.isVariable
      ? `Case 2b: NA below flange (Df/d = ${(Df / d).toFixed(3)} > 0.2, yf = ${round1(comp.yf)} mm)`
      : `Case 2a: NA below flange (Df/d = ${(Df / d).toFixed(3)} ≤ 0.2, yf = Df = ${Df} mm)`;

    steps.push({
      title: 'Flanged Neutral Axis Depth',
      clause: comp.isVariable ? 'IS 456 Annex G (G-2.2.1)' : 'IS 456 Annex G (G-2.2)',
      formula: 'Mu = 0.36·fck·bw·xu·(d - 0.416·xu) + 0.447·fck·(bf - bw)·yf·(d - 0.5·yf)',
      substitution: `bf=${round1(bf)}, bw=${bw}, Df=${Df}, yf=${round1(comp.yf)} mm → solved xu`,
      result: round1(xu).toFixed(1),
      unit: 'mm',
      note: subcaseLabel,
    });

    steps.push({
      title: 'Flange & Web Compression Forces',
      clause: 'IS 456 Annex G (G-2.2)',
      formula: 'Cf = 0.447·fck·(bf-bw)·yf | Cw = 0.36·fck·bw·xu',
      substitution: `Cf = ${round2(comp.cfKn)} kN (${round2(comp.muF_knm)} kNm), Cw = ${round2(comp.cwKn)} kN (${round2(comp.muW_knm)} kNm)`,
      result: round2(totalCKn).toFixed(2),
      unit: 'kN',
    });

    steps.push({
      title: 'Required Tension Steel (Ast)',
      clause: 'IS 456 Annex G & Cl. 26.5.1.1',
      formula: 'Ast = (Cf + Cw) / (0.87·fy)',
      substitution: `${round2(totalCKn)}×10³ / (0.87×${fy})`,
      result: round1(astReq).toFixed(1),
      unit: 'mm²',
      status,
    });

    return {
      zone: 'sagging',
      label,
      mu_knm: round2(muKnm),
      mu_lim_knm: round2(muLimFlanged),
      is_doubly_reinforced: false,
      section_behavior: comp.isVariable
        ? 'flanged_na_below_flange_variable'
        : 'flanged_na_below_flange_uniform',
      neutral_axis_case: subcaseLabel,
      b_effective_used_mm: bf,
      xu_mm: round1(xu),
      xu_max_mm: round1(xuMax),
      yf_mm: round1(comp.yf),
      flange_compression_kn: round2(comp.cfKn),
      web_compression_kn: round2(comp.cwKn),
      mu_flange_knm: round2(comp.muF_knm),
      mu_web_knm: round2(comp.muW_knm),
      ast_required_mm2: round1(astReq),
      asc_required_mm2: 0,
      ast_min_mm2: round1(astMin),
      ast_max_mm2: round1(astMax),
      asc_max_mm2: round1(ascMax),
      fsc_mpa: 0,
      moment_capacity_knm: round2(comp.muF_knm + comp.muW_knm),
      classification: 'Under-reinforced',
      status,
      steps,
    };
  }

  // Case 2 Doubly Reinforced Flanged Section (Mu > Mu,lim,flanged)
  const mu2Knm = muKnm - muLimFlanged;
  const esc = 0.0035 * (1 - dPrime / xuMax);
  const fsc = getSteelStressFromStrain(steelGrade, esc);
  const fscEff = Math.max(fsc - 0.447 * fck, 50);
  const leverArmC = Math.max(d - dPrime, 20);
  const ascReq = (mu2Knm * 1e6) / (fscEff * leverArmC);
  const ast1 = ((limComp.cfKn + limComp.cwKn) * 1000) / (0.87 * fy);
  const ast2 = (fscEff * ascReq) / (0.87 * fy);
  const astReq = Math.max(ast1 + ast2, astMin);
  const status: DesignStatus = astReq <= astMax && ascReq <= ascMax ? 'SAFE' : 'REQUIRES REVISION';

  steps.push({
    title: 'Doubly Reinforced Flanged Section',
    clause: 'IS 456 Annex G (G-2.2 + G-1.2)',
    formula: 'Mu2 = Mu - Mu,lim,flanged',
    substitution: `${round2(muKnm)} - ${round2(muLimFlanged)} = ${round2(mu2Knm)} kNm, fsc = ${round1(fsc)} MPa`,
    result: `Ast=${round1(astReq)} | Asc=${round1(ascReq)}`,
    unit: 'mm²',
    status,
  });

  return {
    zone: 'sagging',
    label,
    mu_knm: round2(muKnm),
    mu_lim_knm: round2(muLimFlanged),
    is_doubly_reinforced: true,
    section_behavior: limComp.isVariable
      ? 'flanged_na_below_flange_variable'
      : 'flanged_na_below_flange_uniform',
    neutral_axis_case: 'Case 2 Doubly Reinforced (Mu > Mu,lim,flanged)',
    b_effective_used_mm: bf,
    xu_mm: round1(xuMax),
    xu_max_mm: round1(xuMax),
    yf_mm: round1(limComp.yf),
    flange_compression_kn: round2(limComp.cfKn),
    web_compression_kn: round2(limComp.cwKn),
    mu_flange_knm: round2(limComp.muF_knm),
    mu_web_knm: round2(limComp.muW_knm),
    ast_required_mm2: round1(astReq),
    asc_required_mm2: round1(ascReq),
    ast_min_mm2: round1(astMin),
    ast_max_mm2: round1(astMax),
    asc_max_mm2: round1(ascMax),
    fsc_mpa: round1(fsc),
    moment_capacity_knm: round2(muLimFlanged + mu2Knm),
    classification: 'Doubly-reinforced',
    status,
    steps,
  };
}
