import type {
  BeamDesignResult,
  BeamInput,
  DesignStatus,
  ReinforcementDetailingResult,
  SafetyCheckRow,
} from '../../src/types/beam.ts';
import { performStructuralAnalysis } from './beamCalculator.ts';
import { STANDARD_BAR_DIAS, round1, round2 } from './constants.ts';
import { computeDeflection } from './deflection.ts';
import { verifyDevelopmentLengthAndAnchorage } from './developmentLength.ts';
import { designLBeamFlexure } from './lBeamDesign.ts';
import { computeLoadAnalysis } from './loadAnalysis.ts';
import { designRectangularBeamFlexure } from './rectangularBeamDesign.ts';
import { generateReinforcementSelection } from './reinforcement.ts';
import { computeSectionProperties } from './sectionProperties.ts';
import { designShear } from './shearDesign.ts';
import { designTBeamFlexure } from './tBeamDesign.ts';
import { validateBeamInput } from './validation.ts';

function runCorePipeline(input: BeamInput): Omit<BeamDesignResult, 'timestamp'> {
  const issues = validateBeamInput(input);
  const hasFatal = issues.some((i) => i.severity === 'error');
  if (hasFatal) {
    return {
      input,
      valid: false,
      validation_issues: issues,
      safety_checks: [],
      overall_status: 'NOT VERIFIED',
      assumptions: [],
      code_references: ['IS 456:2000'],
    };
  }

  // Pass 1: initial section properties & analysis
  const section = computeSectionProperties(input);
  const loads = computeLoadAnalysis(input, section);
  const analysis = performStructuralAnalysis(section, loads, input);

  // Flexural design by beam cross-section type
  const flexure =
    input.beam_type === 't_beam'
      ? designTBeamFlexure(input, section, analysis)
      : input.beam_type === 'l_beam'
      ? designLBeamFlexure(input, section, analysis)
      : designRectangularBeamFlexure(input, section, analysis);

  // Initial reinforcement selection (pass 1)
  const initialStirrupDia = input.selection_mode === 'manual' && input.manual_reinforcement?.stirrup_dia
    ? input.manual_reinforcement.stirrup_dia
    : 8;

  let reinf = generateReinforcementSelection({
    input,
    section,
    flexure,
    stirrupDia: initialStirrupDia,
  });

  // Shear design uses actual provided tension steel at critical support
  const astForShear =
    input.support_condition === 'cantilever' ||
    input.support_condition === 'fixed_ended' ||
    input.support_condition === 'continuous'
      ? reinf.top.area_provided_mm2
      : reinf.bottom.area_provided_mm2;

  let shear = designShear({
    input,
    section,
    analysis,
    astTensionSupportMm2: astForShear,
  });

  // Development length & anchorage verification with automatic bar-diameter correction loop
  const autoCorrectionLog: string[] = [];
  let autoCorrected = false;

  let devLength = verifyDevelopmentLengthAndAnchorage({
    input,
    section,
    analysis,
    flexure,
    shear,
    bottomBars: reinf.bottom,
    topBars: reinf.top,
  });

  if (input.selection_mode === 'auto' && devLength.status !== 'SAFE') {
    const failedBot = devLength.checks.some((c) => c.role === 'bottom_tension' && c.status !== 'SAFE');
    const failedTop = devLength.checks.some((c) => c.role === 'top_tension' && c.status !== 'SAFE');

    let maxBotDia = reinf.bottom.bar_dia_mm;
    let maxTopDia = reinf.top.bar_dia_mm;

    for (let attempt = 0; attempt < 5 && devLength.status !== 'SAFE'; attempt++) {
      let stepped = false;
      if (failedBot) {
        const lower = [...STANDARD_BAR_DIAS].reverse().find((d) => d < maxBotDia && d >= 10);
        if (lower) {
          autoCorrectionLog.push(`Bottom anchorage exceeded Ld with φ${maxBotDia} mm; trying φ${lower} mm bars.`);
          maxBotDia = lower;
          stepped = true;
        }
      }
      if (failedTop) {
        const lower = [...STANDARD_BAR_DIAS].reverse().find((d) => d < maxTopDia && d >= 10);
        if (lower) {
          autoCorrectionLog.push(`Top anchorage exceeded Ld with φ${maxTopDia} mm; trying φ${lower} mm bars.`);
          maxTopDia = lower;
          stepped = true;
        }
      }
      if (!stepped) break;

      const candidateReinf = generateReinforcementSelection({
        input,
        section,
        flexure,
        stirrupDia: shear.stirrup_dia_mm,
        maxBottomDiaAllowed: maxBotDia,
        maxTopDiaAllowed: maxTopDia,
      });

      if (!candidateReinf.bottom.fits_in_width || !candidateReinf.top.fits_in_width) {
        autoCorrectionLog.push(`Skipped φ${maxBotDia}/φ${maxTopDia} combination because bars did not physically fit in web width ${section.web_width_mm} mm.`);
        continue;
      }

      const candidateShear = designShear({
        input,
        section,
        analysis,
        astTensionSupportMm2:
          input.support_condition === 'cantilever' ||
          input.support_condition === 'fixed_ended' ||
          input.support_condition === 'continuous'
            ? candidateReinf.top.area_provided_mm2
            : candidateReinf.bottom.area_provided_mm2,
      });

      const candidateDev = verifyDevelopmentLengthAndAnchorage({
        input,
        section,
        analysis,
        flexure,
        shear: candidateShear,
        bottomBars: candidateReinf.bottom,
        topBars: candidateReinf.top,
        autoCorrectionApplied: true,
        autoCorrectionLog,
      });

      if (
        candidateDev.governing_utilization_pct < devLength.governing_utilization_pct ||
        candidateDev.status === 'SAFE'
      ) {
        reinf = candidateReinf;
        shear = candidateShear;
        devLength = candidateDev;
        autoCorrected = true;
        if (candidateDev.status === 'SAFE') {
          autoCorrectionLog.push(`Anchorage compliance achieved with Bottom ${reinf.bottom.label} and Top ${reinf.top.label}.`);
        }
      }
    }
  }

  // Cracked-section deflection analysis (populates diagram points too!)
  const astForDefl = input.support_condition === 'cantilever' ? reinf.top.area_provided_mm2 : reinf.bottom.area_provided_mm2;
  const ascForDefl = input.support_condition === 'cantilever' ? reinf.bottom.area_provided_mm2 : (flexure.governing_top_asc_req_mm2 > 10 ? reinf.top.area_provided_mm2 : 0);
  const astReqForDefl = input.support_condition === 'cantilever' ? flexure.governing_top_ast_req_mm2 : flexure.governing_bottom_ast_req_mm2;

  const deflection = computeDeflection({
    input,
    section,
    analysis,
    astProvidedMm2: astForDefl,
    ascProvidedMm2: ascForDefl,
    astRequiredMm2: astReqForDefl,
  });

  // Final reinforcement detailing summary
  const minSteelOk = reinf.bottom.area_provided_mm2 >= flexure.ast_min_mm2 - 0.5;
  const maxSteelOk =
    reinf.bottom.area_provided_mm2 <= flexure.ast_max_mm2 + 0.5 &&
    reinf.top.area_provided_mm2 <= flexure.ast_max_mm2 + 0.5;
  const spacingOk = reinf.bottom.spacing_ok && reinf.top.spacing_ok && reinf.bottom.fits_in_width && reinf.top.fits_in_width;
  const coverOk = input.clear_cover_mm >= 20;

  const sideFaceReq = section.overall_depth_mm > 750;
  const detailingStatus: DesignStatus =
    minSteelOk && maxSteelOk && spacingOk && coverOk ? 'SAFE' : 'REQUIRES REVISION';

  const reinforcement: ReinforcementDetailingResult = {
    bottom_bars: reinf.bottom,
    top_bars: reinf.top,
    compression_bars: reinf.compression,
    stirrup_dia_mm: shear.stirrup_dia_mm,
    stirrup_legs: shear.stirrup_legs,
    stirrup_spacing_support_mm: shear.sv_provided_support_mm,
    stirrup_spacing_midspan_mm: shear.sv_provided_midspan_mm,
    pt_bottom_pct: round2((100 * reinf.bottom.area_provided_mm2) / (section.web_width_mm * section.effective_depth_mm)),
    pt_top_pct: round2((100 * reinf.top.area_provided_mm2) / (section.web_width_mm * section.effective_depth_mm)),
    pc_pct: flexure.governing_top_asc_req_mm2 > 10 ? round2((100 * reinf.top.area_provided_mm2) / (section.web_width_mm * section.effective_depth_mm)) : 0,
    min_steel_ok: minSteelOk,
    max_steel_ok: maxSteelOk,
    spacing_ok: spacingOk,
    cover_ok: coverOk,
    side_face_reinf_required: sideFaceReq,
    side_face_reinf_note: sideFaceReq
      ? `Required (D = ${section.overall_depth_mm} mm > 750 mm): provide 0.1% of web area = ${round1(0.001 * section.web_width_mm * section.overall_depth_mm)} mm² equally on both faces.`
      : 'Not required (overall depth D ≤ 750 mm).',
    status: detailingStatus,
    steps: reinf.steps,
  };

  // Master safety check matrix
  const safetyChecks: SafetyCheckRow[] = [
    {
      category: 'Flexure',
      check: 'Sagging Moment Capacity',
      clause: input.beam_type === 'rectangular' ? 'IS 456 Annex G' : 'IS 456 Cl. 23.1.2 & Annex G',
      demand: `${round2(flexure.governing_mu_sagging_knm)} kNm`,
      capacity: `${round2(flexure.sagging.moment_capacity_knm)} kNm`,
      utilization_pct: flexure.sagging.moment_capacity_knm > 0 ? round1((flexure.governing_mu_sagging_knm / flexure.sagging.moment_capacity_knm) * 100) : 0,
      status: flexure.sagging.status,
    },
    ...(flexure.hogging_left
      ? [
          {
            category: 'Flexure',
            check: 'Support Hogging Moment Capacity',
            clause: 'IS 456 Annex G',
            demand: `${round2(flexure.governing_mu_hogging_knm)} kNm`,
            capacity: `${round2(Math.max(flexure.hogging_left.moment_capacity_knm, flexure.hogging_right?.moment_capacity_knm || 0))} kNm`,
            utilization_pct: round1((flexure.governing_mu_hogging_knm / Math.max(flexure.hogging_left.moment_capacity_knm, 1)) * 100),
            status: flexure.hogging_left.status,
          },
        ]
      : []),
    {
      category: 'Shear',
      check: 'Nominal Shear Stress vs τc,max',
      clause: 'IS 456 Table 20',
      demand: `${shear.tau_v_face_mpa} MPa`,
      capacity: `${shear.tau_c_max_mpa} MPa`,
      utilization_pct: round1((shear.tau_v_face_mpa / shear.tau_c_max_mpa) * 100),
      status: shear.tau_v_face_mpa <= shear.tau_c_max_mpa ? 'SAFE' : 'UNSAFE',
    },
    {
      category: 'Shear',
      check: 'Total Shear Capacity (Concrete + Stirrups)',
      clause: 'IS 456 Cl. 40.4',
      demand: `${shear.vu_critical_kn} kN`,
      capacity: `${shear.shear_capacity_provided_kn} kN`,
      utilization_pct: shear.utilization_pct,
      status: shear.status,
    },
    {
      category: 'Serviceability',
      check: 'Total Long-Term Deflection (L/250)',
      clause: 'IS 456 Cl. 23.2 & Annex C',
      demand: `${deflection.long_term_total_mm} mm`,
      capacity: `${deflection.permissible_total_mm} mm`,
      utilization_pct: round1((deflection.long_term_total_mm / deflection.permissible_total_mm) * 100),
      status: deflection.total_deflection_ok ? 'SAFE' : deflection.long_term_total_mm > 1.25 * deflection.permissible_total_mm ? 'UNSAFE' : 'REQUIRES REVISION',
    },
    {
      category: 'Serviceability',
      check: 'Post-Partition Deflection (min L/350, 20 mm)',
      clause: 'IS 456 Cl. 23.2',
      demand: `${deflection.post_partition_deflection_mm} mm`,
      capacity: `${deflection.permissible_post_partition_mm} mm`,
      utilization_pct: round1((deflection.post_partition_deflection_mm / deflection.permissible_post_partition_mm) * 100),
      status: deflection.post_partition_ok ? 'SAFE' : 'REQUIRES REVISION',
    },
    {
      category: 'Serviceability',
      check: 'Span / Effective Depth Ratio',
      clause: 'IS 456 Cl. 23.2.1',
      demand: `${deflection.span_to_depth_actual}`,
      capacity: `${deflection.span_to_depth_allowable}`,
      utilization_pct: round1((deflection.span_to_depth_actual / deflection.span_to_depth_allowable) * 100),
      status: deflection.span_to_depth_ok ? 'SAFE' : 'REQUIRES REVISION',
    },
    {
      category: 'Anchorage',
      check: 'Development Length & End Anchorage',
      clause: 'IS 456 Cl. 26.2.1 & 26.2.3.3',
      demand: `Ld ≤ ${devLength.max_ld_required_mm} mm`,
      capacity: `Max Util ${devLength.governing_utilization_pct}%`,
      utilization_pct: devLength.governing_utilization_pct,
      status: devLength.status,
    },
    {
      category: 'Detailing',
      check: 'Min / Max Reinforcement & Bar Fit',
      clause: 'IS 456 Cl. 26.3.2 & 26.5.1',
      demand: `${round1(flexure.ast_min_mm2)}–${round1(flexure.ast_max_mm2)} mm²`,
      capacity: `${round1(reinf.bottom.area_provided_mm2)} mm² (${reinf.bottom.clear_spacing_mm} mm gap)`,
      utilization_pct: reinf.bottom.utilization_pct,
      status: detailingStatus,
    },
  ];

  // Overall design status: NEVER SAFE if ANY mandatory check fails!
  const statuses = safetyChecks.map((c) => c.status);
  if (devLength.status !== 'SAFE') statuses.push(devLength.status);
  if (flexure.status !== 'SAFE') statuses.push(flexure.status);
  if (shear.status !== 'SAFE') statuses.push(shear.status);

  let overallStatus: DesignStatus = 'SAFE';
  if (statuses.includes('NOT VERIFIED')) overallStatus = 'NOT VERIFIED';
  else if (statuses.includes('UNSAFE')) overallStatus = 'UNSAFE';
  else if (statuses.includes('REQUIRES REVISION')) overallStatus = 'REQUIRES REVISION';

  const assumptions = [
    'Limit State Method as per IS 456:2000 with partial safety factors γc = 1.5, γs = 1.15.',
    'Load combination governed by 1.5(DL + LL) for collapse and 1.0(DL + LL) for serviceability.',
    'Long-term deflection accounts for creep (θ = 1.6) and ultimate shrinkage strain (εcs = 0.0003) per IS 456 Annex C.',
    'Flanged beams (T/L) resist sagging with effective flange width bf and hogging as rectangular sections of web width bw.',
    'All structural designs generated here must be independently reviewed and stamped by a qualified structural engineer prior to construction.',
  ];

  const codeReferences = [
    'IS 456:2000 Cl. 22.2 — Effective Span',
    'IS 456:2000 Cl. 23.1.2 — Effective Width of Flange',
    'IS 456:2000 Cl. 23.2 & Annex C — Deflection & Cracked Inertia',
    'IS 456:2000 Cl. 26.2.1 & 26.2.3.3 — Development Length & Anchorage',
    'IS 456:2000 Cl. 26.3.2 & 26.5.1 — Bar Spacing & Reinforcement Limits',
    'IS 456:2000 Cl. 38 & Annex G — Limit State of Flexure',
    'IS 456:2000 Cl. 40, Table 19 & Table 20 — Limit State of Shear',
  ];

  return {
    input,
    valid: true,
    validation_issues: issues,
    section,
    loads,
    analysis,
    flexure,
    shear,
    deflection,
    development_length: devLength,
    reinforcement,
    safety_checks: safetyChecks,
    overall_status: overallStatus,
    assumptions,
    code_references: codeReferences,
  };
}

/**
 * Full public entry point including optional Automatic Beam Sizing (IS 456 Cl. 23.2 span/d starting estimate).
 */
export function runBeamDesign(rawInput: BeamInput): BeamDesignResult {
  const input: BeamInput = structuredClone(rawInput);

  if (input.sizing_mode === 'auto' && input.clear_span_m > 0) {
    // Choose initial width & depth using span/depth ratio and iterate up to 8 depth increments if unsafe/revision
    const basicRatio =
      input.support_condition === 'cantilever'
        ? 7
        : input.support_condition === 'fixed_ended'
        ? 22
        : input.support_condition === 'continuous'
        ? 20
        : 15;
    let D = Math.max(300, Math.ceil(((input.clear_span_m * 1000) / basicRatio + 45) / 50) * 50);
    let b = Math.max(230, Math.ceil((D * 0.5) / 25) * 25);
    if (input.beam_type === 't_beam' || input.beam_type === 'l_beam') {
      b = Math.max(230, Math.min(b, 400));
    }

    let bestResult = runCorePipeline({ ...input, width_mm: b, overall_depth_mm: D, auto_effective_depth: true });
    for (let i = 0; i < 10 && bestResult.overall_status !== 'SAFE'; i++) {
      if (bestResult.shear && bestResult.shear.tau_v_face_mpa > bestResult.shear.tau_c_max_mpa) {
        b += 25;
      }
      D += 50;
      const candidate = runCorePipeline({ ...input, width_mm: b, overall_depth_mm: D, auto_effective_depth: true });
      bestResult = candidate;
      if (candidate.overall_status === 'SAFE') break;
    }

    return {
      ...bestResult,
      auto_sized_dimensions: {
        width_mm: b,
        overall_depth_mm: D,
        note: `Auto-sized to ${b} × ${D} mm for span ${input.clear_span_m} m (${input.support_condition.replace('_', ' ')}).`,
      },
      timestamp: new Date().toISOString(),
    };
  }

  return {
    ...runCorePipeline(input),
    timestamp: new Date().toISOString(),
  };
}
