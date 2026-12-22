import type {
  BeamInput,
  DesignStatus,
  FlexuralDesignResult,
  SectionPropertiesResult,
  StructuralAnalysisResult,
} from '../../src/types/beam.ts';
import { designFlangedSaggingZone, designRectangularFlexureZone } from './flexuralDesign.ts';

/**
 * T-Beam flexural design per IS 456:2000 Cl. 23.1.2 & Annex G (G-2).
 * Sagging zones utilize effective flange width bf (compression in flange).
 * Hogging zones (at continuous/fixed/cantilever supports) place flange in tension
 * and are rigorously designed as rectangular sections of width bw.
 */
export function designTBeamFlexure(
  input: BeamInput,
  section: SectionPropertiesResult,
  analysis: StructuralAnalysisResult
): FlexuralDesignResult {
  const muSag = Math.max(0, analysis.max_positive_moment_knm);
  const muHogLeft = Math.max(0, -analysis.left_support_moment_factored_knm);
  const muHogRight = Math.max(0, -analysis.right_support_moment_factored_knm);
  const muHogMax = Math.max(muHogLeft, muHogRight, Math.max(0, -analysis.max_negative_moment_knm));

  const sagging = designFlangedSaggingZone({
    label: 'T-Beam Midspan Sagging Zone',
    muKnm: muSag,
    section,
    steelGrade: input.steel_grade,
  });

  // Hogging puts flange in tension -> rectangular web width bw only!
  const hoggingLeft =
    muHogLeft > 0.01 || input.support_condition !== 'simply_supported'
      ? designRectangularFlexureZone({
          zone: 'hogging_left',
          label: 'T-Beam Left Support Hogging (Web bw)',
          muKnm: muHogLeft > 0.01 ? muHogLeft : muHogMax,
          b: section.web_width_mm,
          section,
          steelGrade: input.steel_grade,
        })
      : undefined;

  const hoggingRight =
    input.support_condition === 'fixed_ended' && muHogRight > 0.01
      ? designRectangularFlexureZone({
          zone: 'hogging_right',
          label: 'T-Beam Right Support Hogging (Web bw)',
          muKnm: muHogRight,
          b: section.web_width_mm,
          section,
          steelGrade: input.steel_grade,
        })
      : undefined;

  const statuses: DesignStatus[] = [sagging.status];
  if (hoggingLeft) statuses.push(hoggingLeft.status);
  if (hoggingRight) statuses.push(hoggingRight.status);

  const status: DesignStatus = statuses.includes('UNSAFE')
    ? 'UNSAFE'
    : statuses.includes('REQUIRES REVISION')
    ? 'REQUIRES REVISION'
    : 'SAFE';

  return {
    beam_type: 't_beam',
    governing_mu_sagging_knm: muSag,
    governing_mu_hogging_knm: muHogMax,
    sagging,
    hogging_left: hoggingLeft,
    hogging_right: hoggingRight,
    governing_bottom_ast_req_mm2: Math.max(sagging.ast_required_mm2, hoggingLeft?.asc_required_mm2 || 0, hoggingRight?.asc_required_mm2 || 0),
    governing_top_ast_req_mm2: Math.max(hoggingLeft?.ast_required_mm2 || 0, hoggingRight?.ast_required_mm2 || 0),
    governing_top_asc_req_mm2: sagging.asc_required_mm2,
    ast_min_mm2: sagging.ast_min_mm2,
    ast_max_mm2: sagging.ast_max_mm2,
    mu_lim_knm: sagging.mu_lim_knm,
    moment_capacity_knm: muSag >= muHogMax ? sagging.moment_capacity_knm : Math.max(hoggingLeft?.moment_capacity_knm || 0, hoggingRight?.moment_capacity_knm || 0),
    status,
    steps: [
      ...sagging.steps,
      ...(hoggingLeft ? hoggingLeft.steps : []),
      ...(hoggingRight ? hoggingRight.steps : []),
    ],
  };
}
