import type {
  BeamInput,
  CalculationStep,
  DeflectionResult,
  DesignStatus,
  SectionPropertiesResult,
  StructuralAnalysisResult,
} from '../../src/types/beam.ts';
import { SIGMA_CBC, round1, round2, round3 } from './constants.ts';

/**
 * IS 456:2000 Clause 23.2 & Annex C Cracked-Section Deflection Analysis.
 * Uses:
 * - Cracked section moment of inertia I_cr (modular ratio m = 280 / (3*σcbc))
 * - Effective moment of inertia I_eff (IS 456 Annex C Eq. 1)
 * - Exact numerical double-integration of M_service(x) / (Ec * I_eff) for immediate deflection
 * - Creep deflection (θ = 1.6) & shrinkage curvature deflection (IS 456 Annex C)
 * - Both L/250 total & min(L/350, 20mm) post-partition checks + L/d ratio verification (Cl. 23.2.1)
 */
export function computeDeflection(params: {
  input: BeamInput;
  section: SectionPropertiesResult;
  analysis: StructuralAnalysisResult;
  astProvidedMm2: number;
  ascProvidedMm2: number;
  astRequiredMm2: number;
}): DeflectionResult {
  const { input, section, analysis, astProvidedMm2, ascProvidedMm2, astRequiredMm2 } = params;
  const steps: CalculationStep[] = [];

  const Lmm = section.effective_span_m * 1000;
  const bw = section.web_width_mm;
  const bf = section.effective_flange_width_mm;
  const Df = section.flange_thickness_mm;
  const D = section.overall_depth_mm;
  const d = section.effective_depth_mm;
  const dPrime = section.d_prime_mm;
  const isFlanged = (input.beam_type === 't_beam' || input.beam_type === 'l_beam') && bf > bw;

  // Modular ratio m = 280 / (3 * sigma_cbc) per IS 456 Annex B
  const sigmaCbc = SIGMA_CBC[input.concrete_grade];
  const m = 280 / (3 * sigmaCbc);

  // Solve cracked neutral axis depth xc via bisection
  const fMomentOfArea = (x: number) => {
    let compMoment: number;
    if (isFlanged && x > Df) {
      compMoment = (bf * Df * (x - Df / 2)) + (bw * (x - Df) * (x - Df)) / 2;
    } else {
      const bUse = isFlanged ? bf : bw;
      compMoment = (bUse * x * x) / 2;
    }
    const ascMoment = (m - 1) * ascProvidedMm2 * Math.max(0, x - dPrime);
    const astMoment = m * astProvidedMm2 * (d - x);
    return compMoment + ascMoment - astMoment;
  };

  let lo = 1;
  let hi = d - 1;
  let xc = d * 0.35;
  for (let i = 0; i < 60; i++) {
    xc = (lo + hi) / 2;
    if (fMomentOfArea(xc) < 0) lo = xc;
    else hi = xc;
  }

  // Cracked moment of inertia I_cr
  let iConcreteCr = 0;
  if (isFlanged && xc > Df) {
    const iFlange = (bf * Math.pow(Df, 3)) / 12 + bf * Df * Math.pow(xc - Df / 2, 2);
    const iWeb = (bw * Math.pow(xc - Df, 3)) / 3;
    iConcreteCr = iFlange + iWeb;
  } else {
    const bUse = isFlanged ? bf : bw;
    iConcreteCr = (bUse * Math.pow(xc, 3)) / 3;
  }
  const iAscCr = (m - 1) * ascProvidedMm2 * Math.pow(Math.max(0, xc - dPrime), 2);
  const iAstCr = m * astProvidedMm2 * Math.pow(Math.max(0, d - xc), 2);
  const iCr = iConcreteCr + iAscCr + iAstCr;

  // Cracking moment Mcr = fcr * Igross / yt
  const iGr = section.i_gross_mm4;
  const yt = Math.max(D - section.gross_centroid_from_top_mm, 50);
  const mCrKnm = (section.fcr_mpa * iGr) / (yt * 1e6);

  // Maximum service moment
  let mServiceMaxKnm = 0;
  for (const pt of analysis.points) {
    if (Math.abs(pt.moment_service_knm) > mServiceMaxKnm) {
      mServiceMaxKnm = Math.abs(pt.moment_service_knm);
    }
  }
  mServiceMaxKnm = Math.max(mServiceMaxKnm, 0.01);

  // IS 456 Annex C Equation (1) for I_eff
  const z = d - xc / 3;
  const bRatio = isFlanged ? bw / bf : 1.0;
  const denom = 1.2 - (mCrKnm / mServiceMaxKnm) * (z / d) * (1 - xc / d) * bRatio;
  let iEff = mServiceMaxKnm <= mCrKnm ? iGr : iCr / Math.max(denom, 0.01);
  iEff = Math.max(iCr, Math.min(iGr, iEff));

  // Numerical double integration of M_service(x) / (Ec * I_eff) across points (N, mm units)
  const ec = section.ec_mpa; // N/mm²
  const n = analysis.points.length;
  const xsMm = analysis.points.map((p) => p.x * 1000);
  const curvatures = analysis.points.map((p) => (p.moment_service_knm * 1e6) / (ec * iEff)); // 1/mm

  const immProfile: number[] = new Array<number>(n).fill(0);
  const cont = analysis.continuous_summary;
  let govSpanMm = Lmm;

  if (cont && cont.num_spans >= 2) {
    // Integrate each span independently with zero deflection at every support!
    const spanMaxImms: number[] = [];
    for (let s = 0; s < cont.num_spans; s++) {
      const sStart = cont.support_positions_m[s] * 1000;
      const sEnd = cont.support_positions_m[s + 1] * 1000;
      const sLen = Math.max(sEnd - sStart, 1);
      const idxs: number[] = [];
      for (let i = 0; i < n; i++) {
        if (xsMm[i] >= sStart - 1e-3 && xsMm[i] <= sEnd + 1e-3) idxs.push(i);
      }
      if (idxs.length >= 2) {
        const th = new Array<number>(idxs.length).fill(0);
        const yS = new Array<number>(idxs.length).fill(0);
        for (let k = 1; k < idxs.length; k++) {
          const i0 = idxs[k - 1];
          const i1 = idxs[k];
          const dx = xsMm[i1] - xsMm[i0];
          th[k] = th[k - 1] + 0.5 * (curvatures[i0] + curvatures[i1]) * dx;
        }
        for (let k = 1; k < idxs.length; k++) {
          const i0 = idxs[k - 1];
          const i1 = idxs[k];
          const dx = xsMm[i1] - xsMm[i0];
          yS[k] = yS[k - 1] + 0.5 * (th[k - 1] + th[k]) * dx;
        }
        const drift = yS[idxs.length - 1];
        let thisMax = 0;
        for (let k = 0; k < idxs.length; k++) {
          const ratio = (xsMm[idxs[k]] - sStart) / sLen;
          const val = Math.max(0, -(yS[k] - drift * ratio));
          immProfile[idxs[k]] = val;
          if (val > thisMax) thisMax = val;
        }
        spanMaxImms.push(round2(thisMax));
      } else {
        spanMaxImms.push(0);
      }
    }
    cont.span_max_deflection_mm = spanMaxImms;
    govSpanMm = Math.max(...cont.span_lengths_m) * 1000;
  } else {
    const theta = new Array<number>(n).fill(0);
    const yDefl = new Array<number>(n).fill(0);

    for (let i = 1; i < n; i++) {
      const dx = xsMm[i] - xsMm[i - 1];
      theta[i] = theta[i - 1] + 0.5 * (curvatures[i - 1] + curvatures[i]) * dx;
    }
    for (let i = 1; i < n; i++) {
      const dx = xsMm[i] - xsMm[i - 1];
      yDefl[i] = yDefl[i - 1] + 0.5 * (theta[i - 1] + theta[i]) * dx;
    }

    if (input.support_condition === 'cantilever') {
      for (let i = 0; i < n; i++) {
        immProfile[i] = Math.abs(yDefl[i]);
      }
    } else {
      const endDrift = yDefl[n - 1];
      for (let i = 0; i < n; i++) {
        const ratio = Lmm > 0 ? xsMm[i] / Lmm : 0;
        immProfile[i] = Math.max(0, -(yDefl[i] - endDrift * ratio));
      }
      const maxAbs = Math.max(...immProfile);
      if (maxAbs < 1e-6) {
        for (let i = 0; i < n; i++) {
          const ratio = Lmm > 0 ? xsMm[i] / Lmm : 0;
          immProfile[i] = Math.abs(yDefl[i] - endDrift * ratio);
        }
      }
    }
  }

  let immTotalMm = 0;
  let maxDeflX = 0;
  for (let i = 0; i < n; i++) {
    if (immProfile[i] > immTotalMm) {
      immTotalMm = immProfile[i];
      maxDeflX = analysis.points[i].x;
    }
  }

  // Estimate dead vs live share of immediate deflection
  const totalSvcVert =
    Math.max(
      analysis.continuous_summary
        ? analysis.continuous_summary.support_reactions_service_kn.reduce((s, r) => s + r, 0)
        : analysis.left_reaction_service_kn + analysis.right_reaction_service_kn,
      0.01
    );
  const deadShare = Math.min(1, Math.max(0.2, 1 - (input.live_load_knm * section.effective_span_m) / totalSvcVert));
  const immDeadMm = immTotalMm * deadShare;
  const immLiveMm = immTotalMm - immDeadMm;

  // Long-term creep deflection per IS 456 Annex C (θ = 1.6 for >= 12 months)
  const creepCoeff = 1.6;
  const ecLongTerm = ec / (1 + creepCoeff);
  const iEffCreepFactor = ec / ecLongTerm - 1;
  const creepDeflMm = immDeadMm * iEffCreepFactor * 0.55;

  // Long-term shrinkage deflection per IS 456 Annex C (Cl. C-3)
  const ptPct = (100 * astProvidedMm2) / (bw * d);
  const pcPct = (100 * ascProvidedMm2) / (bw * d);
  const k4 =
    ptPct - pcPct <= 1.0
      ? 0.72 * (ptPct - pcPct) / Math.sqrt(Math.max(ptPct, 0.1))
      : 0.65 * (ptPct - pcPct) / Math.sqrt(Math.max(ptPct, 0.1));
  const epsCs = 0.0003;
  const psiCs = (Math.max(0, k4) * epsCs) / D;
  const k3 =
    input.support_condition === 'cantilever'
      ? 0.5
      : input.support_condition === 'fixed_ended'
      ? 0.0625
      : input.support_condition === 'continuous'
      ? 0.086
      : 0.125;
  const shrinkageDeflMm = k3 * psiCs * govSpanMm * govSpanMm;

  const longTermTotalMm = immTotalMm + creepDeflMm + shrinkageDeflMm;
  const postPartitionMm = creepDeflMm + shrinkageDeflMm + immLiveMm;

  const permTotalMm = govSpanMm / 250;
  const permPostPartMm = Math.min(govSpanMm / 350, 20.0);

  // Store deflection profile back onto diagram points!
  const ltRatio = immTotalMm > 1e-6 ? longTermTotalMm / immTotalMm : 1;
  for (let i = 0; i < n; i++) {
    analysis.points[i].deflection_immediate_mm = round3(immProfile[i]);
    analysis.points[i].deflection_long_term_mm = round3(immProfile[i] * ltRatio);
    analysis.points[i].deflection_permissible_mm = round2(permTotalMm);
  }
  if (cont) {
    cont.span_max_deflection_mm = cont.span_max_deflection_mm.map((v) => round2(v * ltRatio));
  }

  // Span / effective depth check per IS 456 Cl. 23.2.1
  const basicRatio =
    input.support_condition === 'cantilever'
      ? 7
      : input.support_condition === 'fixed_ended' || input.support_condition === 'continuous'
      ? 26
      : 20;
  const fs = 0.58 * section.fy_mpa * (astRequiredMm2 / Math.max(astProvidedMm2, 1));
  const ktRaw = 1 / (0.225 + 0.00322 * fs - 0.625 * Math.log10(Math.max(ptPct, 0.1)));
  const kt = Math.max(0.7, Math.min(2.0, ktRaw));
  const kc = Math.min(1.5, 1 + pcPct / (3 + pcPct));
  const kf = isFlanged
    ? Math.max(0.8, Math.min(1.0, 0.8 + 0.2 * (bw / bf)))
    : 1.0;
  const govSpanM = govSpanMm / 1000;
  const longSpanFactor = govSpanM > 10 ? 10 / govSpanM : 1.0;
  const allowableLD = basicRatio * kt * kc * kf * longSpanFactor;
  const actualLD = govSpanMm / d;

  const spanDepthOk = actualLD <= allowableLD;
  const totalDeflOk = longTermTotalMm <= permTotalMm;
  const postPartOk = postPartitionMm <= permPostPartMm;

  const utilPct = Math.max(
    (longTermTotalMm / permTotalMm) * 100,
    (postPartitionMm / permPostPartMm) * 100
  );

  let status: DesignStatus = 'SAFE';
  if (!totalDeflOk || !postPartOk) {
    status = 'REQUIRES REVISION';
  }
  if (longTermTotalMm > 1.25 * permTotalMm) {
    status = 'UNSAFE';
  }

  steps.push({
    title: 'Cracked Section Properties (Icr & Ieff)',
    clause: 'IS 456 Annex C',
    formula: 'Ieff = Icr / [1.2 - (Mcr/M)·(z/d)·(1 - x/d)·(bw/b)]',
    substitution: `m=${round2(m)}, xc=${round1(xc)} mm, Mcr=${round2(mCrKnm)} kNm, Mser=${round2(mServiceMaxKnm)} kNm`,
    result: `${(iEff / 1e6).toFixed(2)}`,
    unit: '×10⁶ mm⁴',
    note: `Icr = ${(iCr / 1e6).toFixed(2)}×10⁶ mm⁴, Igross = ${(iGr / 1e6).toFixed(2)}×10⁶ mm⁴`,
  });

  steps.push({
    title: 'Immediate & Long-Term Deflection',
    clause: 'IS 456 Cl. 23.2 & Annex C',
    formula: 'δ_total = δ_imm + δ_creep + δ_shrinkage',
    substitution: `${round2(immTotalMm)} + ${round2(creepDeflMm)} + ${round2(shrinkageDeflMm)} (max at x=${round3(maxDeflX)} m)`,
    result: round2(longTermTotalMm).toFixed(2),
    unit: 'mm',
    note: `Permissible L/250 = ${round2(permTotalMm)} mm | Post-partition = ${round2(postPartitionMm)} mm ≤ min(L/350, 20) = ${round2(permPostPartMm)} mm`,
    status,
  });

  steps.push({
    title: 'Span-to-Effective Depth Check',
    clause: 'IS 456 Cl. 23.2.1',
    formula: '(L/d)_allow = (L/d)_basic × kt × kc × kf',
    substitution: `${basicRatio} × ${round2(kt)} × ${round2(kc)} × ${round2(kf)}`,
    result: `${round1(actualLD)} ≤ ${round1(allowableLD)}`,
    status: spanDepthOk ? 'SAFE' : 'REQUIRES REVISION',
  });

  return {
    effective_span_mm: round1(Lmm),
    i_gross_mm4: iGr,
    i_cracked_mm4: iCr,
    i_effective_mm4: iEff,
    m_cr_knm: round2(mCrKnm),
    m_service_max_knm: round2(mServiceMaxKnm),
    cracked_na_mm: round1(xc),
    modular_ratio_m: round2(m),
    immediate_total_mm: round2(immTotalMm),
    immediate_dead_mm: round2(immDeadMm),
    immediate_live_mm: round2(immLiveMm),
    creep_deflection_mm: round2(creepDeflMm),
    shrinkage_deflection_mm: round2(shrinkageDeflMm),
    long_term_total_mm: round2(longTermTotalMm),
    max_deflection_mm: round2(longTermTotalMm),
    max_deflection_x_m: round3(maxDeflX),
    permissible_total_mm: round2(permTotalMm),
    permissible_post_partition_mm: round2(permPostPartMm),
    post_partition_deflection_mm: round2(postPartitionMm),
    span_to_depth_actual: round2(actualLD),
    span_to_depth_basic: basicRatio,
    kt_factor: round2(kt),
    kc_factor: round2(kc),
    kf_factor: round2(kf),
    span_to_depth_allowable: round2(allowableLD),
    span_to_depth_ok: spanDepthOk,
    total_deflection_ok: totalDeflOk,
    post_partition_ok: postPartOk,
    utilization_pct: round1(utilPct),
    status,
    steps,
  };
}
