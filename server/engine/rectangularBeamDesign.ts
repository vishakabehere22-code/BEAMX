import type {
  BeamInput,
  DesignStatus,
  FlexuralDesignResult,
  SectionPropertiesResult,
  StructuralAnalysisResult,
} from '../../src/types/beam.ts';
import { designRectangularFlexureZone } from './flexuralDesign.ts';

export function designRectangularBeamFlexure(
  input: BeamInput,
  section: SectionPropertiesResult,
  analysis: StructuralAnalysisResult
): FlexuralDesignResult {
  const muSag = Math.max(0, analysis.max_positive_moment_knm);
  const muHogLeft = Math.max(0, -analysis.left_support_moment_factored_knm);
  const muHogRight = Math.max(0, -analysis.right_support_moment_factored_knm);
  const muHogMax = Math.max(muHogLeft, muHogRight, Math.max(0, -analysis.max_negative_moment_knm));

  const forceDoubly = input.reinforcement_mode === 'doubly';

  const sagging = designRectangularFlexureZone({
    zone: 'sagging',
    label: 'Midspan Sagging Zone',
    muKnm: muSag,
    b: section.web_width_mm,
    section,
    steelGrade: input.steel_grade,
    forceDoubly,
  });

  const hoggingLeft =
    muHogLeft > 0.01 || input.support_condition !== 'simply_supported'
      ? designRectangularFlexureZone({
          zone: 'hogging_left',
          label: input.support_condition === 'cantilever' ? 'Fixed Support Hogging Zone' : 'Left Support Hogging Zone',
          muKnm: muHogLeft > 0.01 ? muHogLeft : muHogMax,
          b: section.web_width_mm,
          section,
          steelGrade: input.steel_grade,
          forceDoubly,
        })
      : undefined;

  const hoggingRight =
    input.support_condition === 'fixed_ended' && muHogRight > 0.01
      ? designRectangularFlexureZone({
          zone: 'hogging_right',
          label: 'Right Support Hogging Zone',
          muKnm: muHogRight,
          b: section.web_width_mm,
          section,
          steelGrade: input.steel_grade,
          forceDoubly,
        })
      : undefined;

  const govBottomAst = Math.max(
    sagging.ast_required_mm2,
    hoggingLeft?.asc_required_mm2 || 0,
    hoggingRight?.asc_required_mm2 || 0
  );
  const govTopAst = Math.max(
    hoggingLeft?.ast_required_mm2 || 0,
    hoggingRight?.ast_required_mm2 || 0
  );
  const govTopAsc = sagging.asc_required_mm2;

  const statuses: DesignStatus[] = [sagging.status];
  if (hoggingLeft) statuses.push(hoggingLeft.status);
  if (hoggingRight) statuses.push(hoggingRight.status);

  // If user requested strictly singly reinforced and demand exceeds Mu,lim -> flag revision
  let status: DesignStatus = statuses.includes('UNSAFE')
    ? 'UNSAFE'
    : statuses.includes('REQUIRES REVISION')
    ? 'REQUIRES REVISION'
    : 'SAFE';

  if (input.reinforcement_mode === 'singly' && (sagging.is_doubly_reinforced || hoggingLeft?.is_doubly_reinforced || hoggingRight?.is_doubly_reinforced)) {
    status = 'REQUIRES REVISION';
  }

  return {
    beam_type: input.beam_type,
    governing_mu_sagging_knm: muSag,
    governing_mu_hogging_knm: muHogMax,
    sagging,
    hogging_left: hoggingLeft,
    hogging_right: hoggingRight,
    governing_bottom_ast_req_mm2: govBottomAst,
    governing_top_ast_req_mm2: govTopAst,
    governing_top_asc_req_mm2: govTopAsc,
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
