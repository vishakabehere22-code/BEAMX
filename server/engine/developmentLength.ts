import type {
  BarArrangement,
  BeamInput,
  CalculationStep,
  DesignStatus,
  DevelopmentLengthCheckItem,
  DevelopmentLengthResult,
  FlexuralDesignResult,
  SectionPropertiesResult,
  ShearDesignResult,
  StructuralAnalysisResult,
} from '../../src/types/beam.ts';
import { barAreaMm2, round1, round2 } from './constants.ts';

/**
 * IS 456:2000 Clause 26.2.1 Development Length and Clause 26.2.2 / 26.2.3 Anchorage Verification.
 *
 * Ld = (φ × σs) / (4 × τbd)
 * Where:
 * - σs = 0.87 × fy (tension bars) or fsc (compression bars)
 * - τbd = basic bond stress × 1.6 (deformed bars) × 1.25 (compression bars)
 *
 * Bend/hook anchorage value (IS 456 Cl. 26.2.2.1):
 * - 90° standard bend = 8φ (4φ per 45°)
 * - 180° standard U-hook = 16φ
 */
export function verifyDevelopmentLengthAndAnchorage(params: {
  input: BeamInput;
  section: SectionPropertiesResult;
  analysis: StructuralAnalysisResult;
  flexure: FlexuralDesignResult;
  shear: ShearDesignResult;
  bottomBars: BarArrangement;
  topBars: BarArrangement;
  autoCorrectionLog?: string[];
  autoCorrectionApplied?: boolean;
}): DevelopmentLengthResult {
  const {
    input,
    section,
    analysis,
    flexure,
    shear,
    bottomBars,
    topBars,
    autoCorrectionLog = [],
    autoCorrectionApplied = false,
  } = params;

  const steps: CalculationStep[] = [];
  const checks: DevelopmentLengthCheckItem[] = [];

  const tauBasic = section.tau_bd_plain_mpa;
  const tauTension = section.tau_bd_tension_mpa;
  const tauComp = section.tau_bd_compression_mpa;
  const hookType = input.anchorage_hook_type || '90_bend';
  const hookFactor = hookType === '180_hook' ? 16 : hookType === '90_bend' ? 8 : 0;
  const hookLabel = hookType === '180_hook' ? '180° hook (16φ)' : hookType === '90_bend' ? '90° bend (8φ)' : 'Straight (0)';

  const sigmaTension = 0.87 * section.fy_mpa;
  const sigmaComp = flexure.sagging.fsc_mpa > 0 ? flexure.sagging.fsc_mpa : 0.87 * section.fy_mpa;

  steps.push({
    title: 'Design Bond Stress (τbd)',
    clause: 'IS 456 Cl. 26.2.1.1',
    formula: 'τbd,ten = τbd,plain × k_bar | τbd,comp = 1.25 × τbd,ten',
    substitution: `Plain (${input.concrete_grade}) = ${tauBasic} MPa, ${input.bar_type === 'deformed' ? '×1.6 HYSD' : '×1.0 plain'}`,
    result: `Ten: ${round2(tauTension)} | Comp: ${round2(tauComp)}`,
    unit: 'MPa',
  });

  // Helper to compute straight Ld = phi * sigma_s / (4 * tau_bd)
  const calcLd = (dia: number, sigma: number, tau: number) => (dia * sigma) / (4 * tau);

  // Actual moment capacity of provided bottom bars for M1/V check (Cl. 26.2.3.3)
  const astProvBot = bottomBars.area_provided_mm2;
  const bForM1 = input.beam_type === 'rectangular' ? section.web_width_mm : section.effective_flange_width_mm;
  const xuProv = Math.min(section.xu_max_mm, (0.87 * section.fy_mpa * astProvBot) / (0.36 * section.fck_mpa * bForM1));
  const m1BotKnm = (0.87 * section.fy_mpa * astProvBot * Math.max(section.effective_depth_mm - 0.416 * xuProv, 50)) / 1e6;

  // Simply supported bottom bar end anchorage checks (Left & Right supports)
  const ldBotStraight = calcLd(bottomBars.bar_dia_mm, sigmaTension, tauTension);

  const checkBottomSupport = (side: 'left_support' | 'right_support', supportWidthMm: number, shearKn: number) => {
    const label = side === 'left_support' ? 'Bottom Tension Bars — Left Support' : 'Bottom Tension Bars — Right Support';
    const vSafe = Math.max(Math.abs(shearKn), 1.0);
    // Cl. 26.2.3.3: At simple supports confined by compressive reaction, 1.3 * M1/V + L0 >= Ld;
    // at fixed/continuous supports, 1.0 * M1/V + L0 >= Ld (hogging governs at support face).
    const isSimplySupported = input.support_condition === 'simply_supported';
    const hasMomentShift =
      input.support_condition === 'simply_supported' ||
      input.support_condition === 'fixed_ended' ||
      input.support_condition === 'continuous';
    const confinementFactor = isSimplySupported ? 1.3 : 1.0;
    const m1OverV = hasMomentShift ? (confinementFactor * m1BotKnm * 1000) / vSafe : 0; // (kNm * 1000 / kN = mm)

    // L0 extension beyond centre of support = supportWidth/2 - cover + hook
    const availableBeyondCenter = Math.max(0, supportWidthMm / 2 - section.clear_cover_mm);
    const codeL0 = Math.max(section.effective_depth_mm, 12 * bottomBars.bar_dia_mm);
    // Practical anchorage provided inside support including bend/hook contribution
    const hookVal = hookFactor * bottomBars.bar_dia_mm;
    const effectiveL0 = hasMomentShift
      ? Math.min(codeL0, availableBeyondCenter + hookVal + 12 * bottomBars.bar_dia_mm)
      : availableBeyondCenter + hookVal;

    const totalProvided = hasMomentShift
      ? m1OverV + availableBeyondCenter + hookVal
      : Math.max(supportWidthMm - section.clear_cover_mm + hookVal, 0);

    // Note: if M1/V check is used for simply supported, verify against Ld
    const required = ldBotStraight;
    const util = required > 0 ? (required / Math.max(totalProvided, 1)) * 100 : 0;
    const status: DesignStatus = totalProvided >= required ? 'SAFE' : 'REQUIRES REVISION';

    checks.push({
      id: `bot_${side}`,
      label,
      role: 'bottom_tension',
      location: side,
      bar_dia_mm: bottomBars.bar_dia_mm,
      steel_stress_mpa: round1(sigmaTension),
      tau_bd_mpa: round2(tauTension),
      ld_required_mm: round1(required),
      ld_straight_mm: round1(ldBotStraight),
      m1_over_v_mm: round1(m1OverV),
      l0_extension_mm: round1(effectiveL0),
      hook_bend_allowance_mm: round1(hookVal),
      hook_bend_type: hookLabel,
      available_anchorage_mm: round1(availableBeyondCenter + (hasMomentShift ? m1OverV : 0)),
      anchorage_provided_mm: round1(totalProvided),
      utilization_pct: round1(util),
      clause: hasMomentShift ? 'IS 456 Cl. 26.2.1 & 26.2.3.3' : 'IS 456 Cl. 26.2.1 & 26.2.2.1',
      status,
      note: hasMomentShift
        ? `${confinementFactor.toFixed(1)}·M1/V (${round1(m1OverV)} mm) + embedment (${round1(availableBeyondCenter)} mm) + ${hookLabel} (${round1(hookVal)} mm)`
        : `Embedment in support (${round1(Math.max(0, supportWidthMm - section.clear_cover_mm))} mm) + ${hookLabel} (${round1(hookVal)} mm)`,
    });
  };

  if (input.support_condition === 'cantilever') {
    // Check bottom compression bar embedment at fixed support
    const ldBotComp = calcLd(bottomBars.bar_dia_mm, sigmaComp, tauComp);
    const hookVal = hookType === 'none' ? 0 : Math.min(hookFactor * bottomBars.bar_dia_mm, 8 * bottomBars.bar_dia_mm);
    const embedment = Math.max(0, input.left_support_width_mm - section.clear_cover_mm);
    const avail = embedment + Math.max(0, section.overall_depth_mm - 2 * section.clear_cover_mm) * 0.5 + hookVal;
    const status: DesignStatus = avail >= ldBotComp ? 'SAFE' : 'REQUIRES REVISION';
    checks.push({
      id: 'bot_cantilever_support',
      label: 'Bottom Bars — Cantilever Support Embedment',
      role: 'compression',
      location: 'cantilever_support',
      bar_dia_mm: bottomBars.bar_dia_mm,
      steel_stress_mpa: round1(sigmaComp),
      tau_bd_mpa: round2(tauComp),
      ld_required_mm: round1(ldBotComp),
      ld_straight_mm: round1(ldBotComp),
      m1_over_v_mm: 0,
      l0_extension_mm: round1(embedment),
      hook_bend_allowance_mm: round1(hookVal),
      hook_bend_type: hookLabel,
      available_anchorage_mm: round1(embedment),
      anchorage_provided_mm: round1(avail),
      utilization_pct: round1((ldBotComp / Math.max(avail, 1)) * 100),
      clause: 'IS 456 Cl. 26.2.1 (Compression)',
      status,
      note: 'Embedded into supporting column/wall with 90° vertical bend inside core.',
    });
  } else {
    checkBottomSupport('left_support', input.left_support_width_mm, analysis.left_reaction_factored_kn);
    checkBottomSupport('right_support', input.right_support_width_mm, analysis.right_reaction_factored_kn);
  }

  // Top tension bars anchorage check (critical for cantilever & fixed-ended!)
  const ldTopTension = calcLd(topBars.bar_dia_mm, sigmaTension, tauTension);
  const topHookVal = hookFactor * topBars.bar_dia_mm;

  if (
    input.support_condition === 'cantilever' ||
    input.support_condition === 'fixed_ended' ||
    input.support_condition === 'continuous' ||
    flexure.governing_top_ast_req_mm2 > 10
  ) {
    const checkTopSupport = (side: 'left_support' | 'right_support' | 'cantilever_support', supWidth: number) => {
      const isContinuousInterior = input.support_condition === 'continuous';
      const straightEmbed = Math.max(0, supWidth - section.clear_cover_mm);
      // Continuous bars run continuously across interior support (extension >= Ld/3 + straight embedment)
      const contExtension = isContinuousInterior ? Math.max(ldTopTension, (section.effective_span_m * 1000) / 4) : 0;
      // Vertical leg inside the column joint when bent downward (up to core depth D - 2*cover, plus standard bend allowance)
      const maxJointVerticalLeg = Math.max(12 * topBars.bar_dia_mm, section.overall_depth_mm - 2 * section.clear_cover_mm);
      const verticalLegAllowed =
        hookType === 'none'
          ? 0
          : Math.min(Math.max(0, ldTopTension - straightEmbed), maxJointVerticalLeg + topHookVal);
      const provided = isContinuousInterior ? contExtension : straightEmbed + Math.max(0, verticalLegAllowed);
      const status: DesignStatus = provided >= ldTopTension ? 'SAFE' : 'REQUIRES REVISION';
      checks.push({
        id: `top_${side}`,
        label:
          side === 'cantilever_support'
            ? 'Top Tension Bars — Cantilever Fixed Support'
            : isContinuousInterior
            ? side === 'left_support'
              ? 'Top Hogging Bars — Interior Support Continuity'
              : 'Top Bars — End Support Anchorage'
            : side === 'left_support'
            ? 'Top Tension Bars — Left Support'
            : 'Top Tension Bars — Right Support',
        role: 'top_tension',
        location: side,
        bar_dia_mm: topBars.bar_dia_mm,
        steel_stress_mpa: round1(sigmaTension),
        tau_bd_mpa: round2(tauTension),
        ld_required_mm: round1(ldTopTension),
        ld_straight_mm: round1(ldTopTension),
        m1_over_v_mm: 0,
        l0_extension_mm: round1(isContinuousInterior ? contExtension : straightEmbed),
        hook_bend_allowance_mm: round1(topHookVal),
        hook_bend_type: isContinuousInterior ? 'Continuous bar extension' : hookLabel,
        available_anchorage_mm: round1(isContinuousInterior ? contExtension : straightEmbed),
        anchorage_provided_mm: round1(provided),
        utilization_pct: round1((ldTopTension / Math.max(provided, 1)) * 100),
        clause: 'IS 456 Cl. 26.2.1 & 26.2.2',
        status,
        note: isContinuousInterior
          ? `Extend top hogging bars continuously ≥ Ld (${round1(ldTopTension)} mm) each side of interior support.`
          : status === 'SAFE'
          ? `Support embedment (${round1(straightEmbed)} mm) + downward leg & ${hookLabel} satisfies Ld.`
          : `Support width (${supWidth} mm) is insufficient even with ${hookLabel}. Reduce bar dia, widen support, or use mechanical coupler.`,
      });
    };

    if (input.support_condition === 'cantilever') {
      checkTopSupport('cantilever_support', input.left_support_width_mm);
    } else if (input.support_condition === 'continuous') {
      checkTopSupport('left_support', input.left_support_width_mm);
    } else {
      checkTopSupport('left_support', input.left_support_width_mm);
      checkTopSupport('right_support', input.right_support_width_mm);
    }
  } else {
    // Simply supported top hanger bars — informational check
    const ldHanger = calcLd(topBars.bar_dia_mm, sigmaTension, tauTension);
    checks.push({
      id: 'top_hanger',
      label: 'Top Hanger Bars — Support Anchorage',
      role: 'top_tension',
      location: 'left_support',
      bar_dia_mm: topBars.bar_dia_mm,
      steel_stress_mpa: round1(sigmaTension),
      tau_bd_mpa: round2(tauTension),
      ld_required_mm: round1(ldHanger),
      ld_straight_mm: round1(ldHanger),
      m1_over_v_mm: 0,
      l0_extension_mm: round1(Math.max(0, input.left_support_width_mm / 2 - section.clear_cover_mm)),
      hook_bend_allowance_mm: round1(topHookVal),
      hook_bend_type: hookLabel,
      available_anchorage_mm: round1(ldHanger),
      anchorage_provided_mm: round1(ldHanger),
      utilization_pct: 100,
      clause: 'IS 456 Cl. 26.5.1.2 (Nominal hanger)',
      status: 'SAFE',
      note: 'Nominal hanger bars carrying stirrups (no flexural tension demand); extend into supports with standard bend.',
    });
  }

  // Compression steel development length check if doubly reinforced
  if (flexure.governing_top_asc_req_mm2 > 10) {
    const ldComp = calcLd(topBars.bar_dia_mm, sigmaComp, tauComp);
    const straightEmbed = Math.max(0, input.left_support_width_mm - section.clear_cover_mm);
    const avail = Math.max(straightEmbed, (section.effective_span_m * 1000) / 4); // extends into span
    checks.push({
      id: 'comp_midspan',
      label: 'Compression Bars — Midspan Development Length',
      role: 'compression',
      location: 'midspan',
      bar_dia_mm: topBars.bar_dia_mm,
      steel_stress_mpa: round1(sigmaComp),
      tau_bd_mpa: round2(tauComp),
      ld_required_mm: round1(ldComp),
      ld_straight_mm: round1(ldComp),
      m1_over_v_mm: 0,
      l0_extension_mm: round1(avail),
      hook_bend_allowance_mm: 0,
      hook_bend_type: 'Compression straight embedment',
      available_anchorage_mm: round1(avail),
      anchorage_provided_mm: round1(avail),
      utilization_pct: round1((ldComp / Math.max(avail, 1)) * 100),
      clause: 'IS 456 Cl. 26.2.1 (Compression)',
      status: avail >= ldComp ? 'SAFE' : 'REQUIRES REVISION',
      note: `Extended by ≥ Ld = ${round1(ldComp)} mm beyond point of maximum compression stress.`,
    });
  }

  // Ensure steps capture exact Ld equation substitutions
  steps.push({
    title: 'Bottom Tension Bar Development Length (Ld)',
    clause: 'IS 456 Cl. 26.2.1',
    formula: 'Ld = (φ × σs) / (4 × τbd)',
    substitution: `(${bottomBars.bar_dia_mm} × ${round1(sigmaTension)}) / (4 × ${round2(tauTension)})`,
    result: round1(ldBotStraight).toFixed(1),
    unit: 'mm',
    note: `Ratio Ld/φ = ${round1(ldBotStraight / bottomBars.bar_dia_mm)} · M1 capacity = ${round2(m1BotKnm)} kNm (Ast,prov=${round1(barAreaMm2(bottomBars.bar_dia_mm) * bottomBars.bar_count)} mm²)`,
  });

  steps.push({
    title: 'Top Bar Development Length (Ld)',
    clause: 'IS 456 Cl. 26.2.1',
    formula: 'Ld = (φ × σs) / (4 × τbd)',
    substitution: `(${topBars.bar_dia_mm} × ${round1(sigmaTension)}) / (4 × ${round2(tauTension)})`,
    result: round1(ldTopTension).toFixed(1),
    unit: 'mm',
    note: `Ratio Ld/φ = ${round1(ldTopTension / topBars.bar_dia_mm)}`,
  });

  const maxLd = Math.max(...checks.map((c) => c.ld_required_mm), 0);
  const govUtil = Math.max(...checks.map((c) => c.utilization_pct), 0);
  const status: DesignStatus = checks.some((c) => c.status === 'UNSAFE')
    ? 'UNSAFE'
    : checks.some((c) => c.status === 'REQUIRES REVISION')
    ? 'REQUIRES REVISION'
    : 'SAFE';

  return {
    tau_bd_basic_mpa: tauBasic,
    tau_bd_tension_mpa: round2(tauTension),
    tau_bd_compression_mpa: round2(tauComp),
    bar_type: input.bar_type,
    checks,
    auto_correction_applied: autoCorrectionApplied,
    auto_correction_log: autoCorrectionLog,
    max_ld_required_mm: round1(maxLd),
    governing_utilization_pct: round1(govUtil),
    status,
    steps,
  };
}
