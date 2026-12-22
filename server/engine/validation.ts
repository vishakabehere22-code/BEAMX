import type { BeamInput, ValidationIssue } from '../../src/types/beam.ts';
import { CONCRETE_FCK, STEEL_FY } from './constants.ts';

export function validateBeamInput(input: BeamInput): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!input.clear_span_m || !Number.isFinite(input.clear_span_m) || input.clear_span_m <= 0) {
    issues.push({ field: 'clear_span_m', severity: 'error', message: 'Clear span must be greater than 0 m.' });
  } else if (input.clear_span_m > 30) {
    issues.push({ field: 'clear_span_m', severity: 'warning', message: 'Clear span exceeds 30 m; verify deep/long-span effects and prestressing alternatives.' });
  }

  if (input.left_support_width_mm < 0 || !Number.isFinite(input.left_support_width_mm)) {
    issues.push({ field: 'left_support_width_mm', severity: 'error', message: 'Left support width cannot be negative.' });
  }
  if (input.right_support_width_mm < 0 || !Number.isFinite(input.right_support_width_mm)) {
    issues.push({ field: 'right_support_width_mm', severity: 'error', message: 'Right support width cannot be negative.' });
  }

  if (!input.width_mm || input.width_mm < 100) {
    issues.push({ field: 'width_mm', severity: 'error', message: 'Beam web width must be at least 100 mm.' });
  } else if (input.width_mm < 200) {
    issues.push({ field: 'width_mm', severity: 'warning', message: 'Web width below 200 mm may restrict practical reinforcement placement and cover.' });
  }

  if (!input.overall_depth_mm || input.overall_depth_mm < 150) {
    issues.push({ field: 'overall_depth_mm', severity: 'error', message: 'Overall depth must be at least 150 mm.' });
  }

  if (input.clear_cover_mm < 15) {
    issues.push({ field: 'clear_cover_mm', severity: 'error', message: 'Clear cover must be at least 15 mm (IS 456 Table 16).' });
  } else if (input.clear_cover_mm < 20) {
    issues.push({ field: 'clear_cover_mm', severity: 'warning', message: 'IS 456 Table 16 recommends minimum 20 mm nominal cover for beams (mild exposure).' });
  }

  if (!input.auto_effective_depth && input.effective_depth_mm !== undefined) {
    if (input.effective_depth_mm <= 0 || input.effective_depth_mm >= input.overall_depth_mm) {
      issues.push({
        field: 'effective_depth_mm',
        severity: 'error',
        message: 'Effective depth must be positive and strictly less than overall depth.',
      });
    }
  }

  if (input.aggregate_size_mm < 10 || input.aggregate_size_mm > 40) {
    issues.push({
      field: 'aggregate_size_mm',
      severity: 'error',
      message: 'Nominal coarse aggregate size must be between 10 mm and 40 mm.',
    });
  }

  if (input.beam_type === 't_beam' || input.beam_type === 'l_beam') {
    if (input.flange_thickness_mm <= 0 || input.flange_thickness_mm >= input.overall_depth_mm) {
      issues.push({
        field: 'flange_thickness_mm',
        severity: 'error',
        message: 'Flange thickness (Df) must be positive and less than overall beam depth (D).',
      });
    }
    if (input.actual_flange_width_mm < input.width_mm) {
      issues.push({
        field: 'actual_flange_width_mm',
        severity: 'error',
        message: 'Actual flange width must be greater than or equal to web width (bw).',
      });
    }
    if (input.beam_type === 'l_beam' && input.slab_extension_mm < 0) {
      issues.push({
        field: 'slab_extension_mm',
        severity: 'error',
        message: 'Slab extension width cannot be negative.',
      });
    }
  }

  // Loading checks
  if (input.dead_load_knm < 0 || !Number.isFinite(input.dead_load_knm)) {
    issues.push({ field: 'dead_load_knm', severity: 'error', message: 'Dead load cannot be negative.' });
  }
  if (input.live_load_knm < 0 || !Number.isFinite(input.live_load_knm)) {
    issues.push({ field: 'live_load_knm', severity: 'error', message: 'Live load cannot be negative.' });
  }
  if (input.additional_dead_load_knm < 0 || !Number.isFinite(input.additional_dead_load_knm)) {
    issues.push({ field: 'additional_dead_load_knm', severity: 'error', message: 'Additional dead load cannot be negative.' });
  }

  const approxD = !input.auto_effective_depth && input.effective_depth_mm
    ? input.effective_depth_mm
    : Math.max(0, input.overall_depth_mm - input.clear_cover_mm - 18);
  let approxEffectiveSpan =
    input.support_condition === 'cantilever'
      ? input.clear_span_m + approxD / 2000
      : input.clear_span_m + (input.left_support_width_mm + input.right_support_width_mm) / 2000;

  if (input.support_condition === 'continuous' || input.beam_type === 'continuous') {
    const spans = input.continuous_spans || [];
    if (spans.length < 2) {
      issues.push({
        field: 'continuous_spans',
        severity: 'error',
        message: 'A continuous beam requires at least 2 spans.',
      });
    } else {
      let totalApprox = 0;
      let prevW = input.left_support_width_mm;
      spans.forEach((sp, idx) => {
        if (!sp.clear_span_m || !Number.isFinite(sp.clear_span_m) || sp.clear_span_m <= 0) {
          issues.push({
            field: 'continuous_spans',
            severity: 'error',
            message: `Span ${idx + 1} clear span must be greater than 0 m.`,
          });
        }
        if (sp.right_support_width_mm < 0 || !Number.isFinite(sp.right_support_width_mm)) {
          issues.push({
            field: 'continuous_spans',
            severity: 'error',
            message: `Span ${idx + 1} right support width cannot be negative.`,
          });
        }
        if (sp.dead_load_knm !== undefined && sp.dead_load_knm < 0) {
          issues.push({
            field: 'continuous_spans',
            severity: 'error',
            message: `Span ${idx + 1} dead load cannot be negative.`,
          });
        }
        if (sp.live_load_knm !== undefined && sp.live_load_knm < 0) {
          issues.push({
            field: 'continuous_spans',
            severity: 'error',
            message: `Span ${idx + 1} live load cannot be negative.`,
          });
        }
        totalApprox += sp.clear_span_m + (prevW + sp.right_support_width_mm) / 2000;
        prevW = sp.right_support_width_mm;
      });
      approxEffectiveSpan = totalApprox;
    }
  }

  for (const pl of input.point_loads || []) {
    if (pl.magnitude_kn < 0 || !Number.isFinite(pl.magnitude_kn)) {
      issues.push({ field: 'point_loads', severity: 'error', message: `Point load magnitude must be non-negative (${pl.magnitude_kn} kN).` });
    }
    if (pl.position_m < 0 || pl.position_m > approxEffectiveSpan + 1e-6) {
      issues.push({
        field: 'point_loads',
        severity: 'error',
        message: `Point load at ${pl.position_m} m lies outside the total effective span (0 to ${approxEffectiveSpan.toFixed(3)} m).`,
      });
    }
  }

  for (const am of input.applied_moments || []) {
    if (!Number.isFinite(am.magnitude_knm)) {
      issues.push({ field: 'applied_moments', severity: 'error', message: 'Applied moment must be a finite number.' });
    }
    if (am.position_m < 0 || am.position_m > approxEffectiveSpan + 1e-6) {
      issues.push({
        field: 'applied_moments',
        severity: 'error',
        message: `Applied moment at ${am.position_m} m lies outside the effective span (0 to ${approxEffectiveSpan.toFixed(3)} m).`,
      });
    }
  }

  for (const uvl of input.uvl_loads || []) {
    if (uvl.w_start_knm < 0 || uvl.w_end_knm < 0 || !Number.isFinite(uvl.w_start_knm) || !Number.isFinite(uvl.w_end_knm)) {
      issues.push({ field: 'uvl_loads', severity: 'error', message: 'UVL intensities (w1, w2) must be non-negative finite numbers.' });
    }
    if (uvl.start_m < 0 || uvl.end_m > approxEffectiveSpan + 1e-6 || uvl.end_m <= uvl.start_m) {
      issues.push({
        field: 'uvl_loads',
        severity: 'error',
        message: `UVL interval (${uvl.start_m} m to ${uvl.end_m} m) must satisfy 0 ≤ start < end ≤ ${approxEffectiveSpan.toFixed(3)} m.`,
      });
    }
  }

  if (!CONCRETE_FCK[input.concrete_grade]) {
    issues.push({ field: 'concrete_grade', severity: 'error', message: `Unsupported concrete grade: ${input.concrete_grade}` });
  }
  if (!STEEL_FY[input.steel_grade]) {
    issues.push({ field: 'steel_grade', severity: 'error', message: `Unsupported steel grade: ${input.steel_grade}` });
  }

  if (input.support_condition === 'cantilever' && input.left_support_width_mm < 150) {
    issues.push({
      field: 'left_support_width_mm',
      severity: 'warning',
      message: 'Cantilever fixed support width is below 150 mm; top bar anchorage may fail.',
    });
  }

  // Warn if total gravity load is zero
  const hasPointLoad = (input.point_loads || []).some((p) => p.magnitude_kn > 0);
  const hasMoment = (input.applied_moments || []).some((m) => Math.abs(m.magnitude_knm) > 0);
  const hasUvl = (input.uvl_loads || []).some((u) => u.w_start_knm > 0 || u.w_end_knm > 0);
  const hasUdl = input.dead_load_knm > 0 || input.live_load_knm > 0 || input.additional_dead_load_knm > 0 || input.include_self_weight;
  if (!hasUdl && !hasPointLoad && !hasMoment && !hasUvl) {
    issues.push({ field: 'loading', severity: 'error', message: 'No loading applied. Enable self-weight or enter a non-zero UDL, UVL, point load, or moment.' });
  }

  return issues;
}
