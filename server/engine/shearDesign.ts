import type {
  BeamInput,
  CalculationStep,
  DesignStatus,
  SectionPropertiesResult,
  ShearDesignResult,
  StructuralAnalysisResult,
} from '../../src/types/beam.ts';
import { STIRRUP_BAR_DIAS, barAreaMm2, interpolateTauC, round1, round2, round3 } from './constants.ts';

/**
 * IS 456:2000 Clause 40 Shear Design using web width bw.
 */
export function designShear(params: {
  input: BeamInput;
  section: SectionPropertiesResult;
  analysis: StructuralAnalysisResult;
  astTensionSupportMm2: number;
}): ShearDesignResult {
  const { input, section, analysis, astTensionSupportMm2 } = params;
  const steps: CalculationStep[] = [];
  const bw = section.web_width_mm;
  const d = section.effective_depth_mm;
  const fy = Math.min(section.fy_mpa, 415); // IS 456 Cl. 40.4 restricts stirrup fy to 415 MPa max!

  const vuCrit = analysis.design_shear_vu_kn;
  const vuFace = analysis.max_abs_shear_kn;

  const tauV = (vuCrit * 1000) / (bw * d);
  const tauVFace = (vuFace * 1000) / (bw * d);
  const tauCMax = section.tau_c_max_mpa;

  const pt = Math.max(0.15, (100 * astTensionSupportMm2) / (bw * d));
  const tauC = interpolateTauC(input.concrete_grade, pt);

  const vucKn = (tauC * bw * d) / 1000;
  const vusKn = Math.max(0, vuCrit - vucKn);
  const shearReinfReq = tauV > tauC;

  steps.push({
    title: 'Nominal Shear Stress (Critical & Support Face)',
    clause: 'IS 456 Cl. 40.1',
    formula: 'τv = Vu / (bw · d)',
    substitution: `${round2(vuCrit)}×10³ / (${bw} × ${round1(d)})`,
    result: round3(tauV).toFixed(3),
    unit: 'MPa',
    note: `Support face τv,face = ${round3(tauVFace)} MPa ≤ τc,max = ${tauCMax} MPa`,
    status: tauVFace <= tauCMax ? 'SAFE' : 'UNSAFE',
  });

  steps.push({
    title: 'Design Concrete Shear Strength (τc)',
    clause: 'IS 456 Table 19',
    formula: 'τc = f(pt, fck), pt = 100·Ast / (bw·d)',
    substitution: `pt = ${round2(pt)}%, Concrete = ${input.concrete_grade}`,
    result: round3(tauC).toFixed(3),
    unit: 'MPa',
    note: `Vc = ${round2(vucKn)} kN (${shearReinfReq ? 'Shear stirrups required' : 'Minimum shear stirrups govern'})`,
  });

  // Select stirrup diameter & legs
  const isManual = input.selection_mode === 'manual' && input.manual_reinforcement;
  let chosenDia = isManual && input.manual_reinforcement?.stirrup_dia ? input.manual_reinforcement.stirrup_dia : 8;
  let chosenLegs: 2 | 4 = isManual && input.manual_reinforcement?.stirrup_legs ? input.manual_reinforcement.stirrup_legs : 2;
  let chosenSpacing = 150;

  const svMaxLimit = Math.min(0.75 * d, 300);

  const computeFor = (dia: number, legs: 2 | 4) => {
    const asv = legs * barAreaMm2(dia);
    const svMinReinf = (0.87 * fy * asv) / (0.4 * bw);
    const svStrength = vusKn > 0.01 ? (0.87 * fy * asv * d) / (vusKn * 1000) : svMaxLimit;
    const svGov = Math.min(svStrength, svMinReinf, svMaxLimit);
    return { asv, svMinReinf, svStrength, svGov };
  };

  if (isManual && input.manual_reinforcement?.stirrup_spacing) {
    chosenSpacing = input.manual_reinforcement.stirrup_spacing;
  } else {
    // Try 2-legged 8mm, 10mm, 12mm, then 4-legged 8mm, 10mm, 12mm for practical spacing >= 75mm
    let found = false;
    for (const legs of [2, 4] as const) {
      for (const dia of STIRRUP_BAR_DIAS) {
        const res = computeFor(dia, legs);
        if (res.svGov >= 90) {
          chosenDia = dia;
          chosenLegs = legs;
          chosenSpacing = Math.floor(res.svGov / 10) * 10;
          chosenSpacing = Math.max(75, Math.min(chosenSpacing, Math.floor(svMaxLimit / 10) * 10));
          found = true;
          break;
        }
      }
      if (found) break;
    }
    if (!found) {
      chosenDia = 12;
      chosenLegs = 4;
      const res = computeFor(12, 4);
      chosenSpacing = Math.max(50, Math.floor(res.svGov / 5) * 5);
    }
  }

  const finalCalc = computeFor(chosenDia, chosenLegs);
  const vusProvidedKn = (0.87 * fy * finalCalc.asv * d) / (chosenSpacing * 1000);
  const totalCapKn = vucKn + vusProvidedKn;
  const utilPct = totalCapKn > 0 ? (vuCrit / totalCapKn) * 100 : 100;

  // Practical midspan spacing (larger spacing up to min(svMinReinf, svMaxLimit))
  const svMidspan = Math.min(
    Math.floor(Math.min(finalCalc.svMinReinf, svMaxLimit) / 25) * 25,
    300
  );
  const svMidspanFinal = Math.max(chosenSpacing, Math.min(svMidspan, Math.floor(svMaxLimit / 10) * 10));

  let status: DesignStatus = 'SAFE';
  if (tauVFace > tauCMax) {
    status = 'UNSAFE';
  } else if (chosenSpacing < 60 || chosenSpacing > svMaxLimit || totalCapKn < vuCrit - 0.1) {
    status = 'REQUIRES REVISION';
  }

  steps.push({
    title: 'Vertical Stirrup Design & Spacing',
    clause: 'IS 456 Cl. 26.5.1.6 & Cl. 40.4',
    formula: 'sv = 0.87·fy·Asv·d / Vus (fy capped at 415 MPa)',
    substitution: `${chosenLegs}-leg φ${chosenDia} (Asv=${round1(finalCalc.asv)} mm²), Vus=${round2(vusKn)} kN, sv,max=${round1(svMaxLimit)} mm`,
    result: `${chosenSpacing} mm c/c`,
    note: `Midspan spacing: ${svMidspanFinal} mm c/c · Shear capacity = ${round2(totalCapKn)} kN`,
    status,
  });

  return {
    vu_critical_kn: round2(vuCrit),
    vu_support_face_kn: round2(vuFace),
    web_width_mm: bw,
    effective_depth_mm: round1(d),
    tau_v_mpa: round3(tauV),
    tau_v_face_mpa: round3(tauVFace),
    tau_c_max_mpa: tauCMax,
    pt_percent: round2(pt),
    tau_c_mpa: round3(tauC),
    concrete_capacity_vuc_kn: round2(vucKn),
    stirrup_shear_vus_kn: round2(vusKn),
    shear_reinforcement_required: shearReinfReq,
    stirrup_dia_mm: chosenDia,
    stirrup_legs: chosenLegs,
    asv_mm2: round1(finalCalc.asv),
    sv_required_mm: round1(Math.min(finalCalc.svStrength, finalCalc.svMinReinf)),
    sv_min_reinf_mm: round1(finalCalc.svMinReinf),
    sv_max_mm: round1(svMaxLimit),
    sv_provided_support_mm: chosenSpacing,
    sv_provided_midspan_mm: svMidspanFinal,
    shear_capacity_provided_kn: round2(totalCapKn),
    utilization_pct: round1(utilPct),
    status,
    steps,
  };
}
