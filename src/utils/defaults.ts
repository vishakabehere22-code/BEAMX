import { BeamInput, BeamType } from '../types/beam.ts';

export type NavSection =
  | 'dashboard'
  | 'new_design'
  | 'compare'
  | 'geometry'
  | 'loads'
  | 'analysis'
  | 'sfd'
  | 'bmd'
  | 'deflection'
  | 'rcc_design'
  | 'dev_length'
  | 'detailing'
  | 't_beam'
  | 'l_beam'
  | 'history'
  | 'reports'
  | 'settings';

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultBeamInput(type: BeamType = 'rectangular'): BeamInput {
  const isContinuous = type === 'continuous';
  const base: BeamInput = {
    project_name: 'Commercial Floor Frame',
    beam_id:
      type === 't_beam'
        ? 'TB-101'
        : type === 'l_beam'
        ? 'LB-101'
        : type === 'cantilever'
        ? 'CB-101'
        : type === 'fixed_ended'
        ? 'FB-101'
        : isContinuous
        ? 'CB-M1'
        : 'B-101',
    project_description: 'RCC structural beam design per IS 456:2000 Limit State Method.',
    location: 'Grid A–B / Level 2',
    design_date: todayIso(),
    beam_type: type,
    support_condition:
      type === 'cantilever'
        ? 'cantilever'
        : type === 'fixed_ended'
        ? 'fixed_ended'
        : isContinuous
        ? 'continuous'
        : 'simply_supported',
    clear_span_m:
      type === 'cantilever'
        ? 2.5
        : type === 't_beam'
        ? 7.0
        : type === 'l_beam'
        ? 6.0
        : isContinuous
        ? 10.0
        : 5.5,
    left_support_width_mm: type === 'cantilever' ? 400 : 300,
    right_support_width_mm: type === 'cantilever' ? 0 : 300,
    continuous_spans: isContinuous
      ? [
          { id: 'sp-1', clear_span_m: 5.0, right_support_width_mm: 300 },
          { id: 'sp-2', clear_span_m: 5.0, right_support_width_mm: 300 },
        ]
      : undefined,
    width_mm: type === 't_beam' ? 300 : type === 'l_beam' ? 250 : 300,
    overall_depth_mm: type === 't_beam' ? 600 : type === 'l_beam' ? 550 : type === 'cantilever' ? 450 : 500,
    auto_effective_depth: true,
    clear_cover_mm: 25,
    aggregate_size_mm: 20,
    flange_thickness_mm: type === 't_beam' ? 125 : type === 'l_beam' ? 120 : 0,
    actual_flange_width_mm: type === 't_beam' ? 1600 : type === 'l_beam' ? 850 : 300,
    slab_extension_mm: type === 'l_beam' ? 600 : 0,
    flange_direction: 'right',
    dead_load_knm: type === 't_beam' ? 16 : type === 'l_beam' ? 12 : type === 'cantilever' ? 8 : 12,
    live_load_knm: type === 't_beam' ? 14 : type === 'l_beam' ? 10 : type === 'cantilever' ? 6 : 10,
    additional_dead_load_knm: 2,
    include_self_weight: true,
    slab_self_weight_included: type === 't_beam' || type === 'l_beam',
    point_loads:
      type === 'rectangular'
        ? [{ id: 'pl-1', magnitude_kn: 20, position_m: 2.75, load_type: 'live', label: 'Secondary beam' }]
        : [],
    applied_moments: [],
    uvl_loads: [],
    concrete_grade: 'M25',
    steel_grade: 'Fe500',
    bar_type: 'deformed',
    reinforcement_mode: 'auto',
    sizing_mode: 'manual',
    selection_mode: 'auto',
    anchorage_hook_type: '90_bend',
    exposure_condition: 'moderate',
  };
  return base;
}

export const BEAM_TYPE_LABELS: Record<BeamType, string> = {
  rectangular: 'Rectangular Beam',
  t_beam: 'T-Beam',
  l_beam: 'L-Beam',
  cantilever: 'Cantilever Beam',
  fixed_ended: 'Fixed-Ended Beam',
  continuous: 'Continuous Beam',
};

export const SUPPORT_LABELS: Record<string, string> = {
  simply_supported: 'Simply Supported',
  cantilever: 'Cantilever',
  fixed_ended: 'Fixed-Ended',
  continuous: 'Continuous (Multi-Span)',
};

export function formatBeamType(type: string): string {
  return (BEAM_TYPE_LABELS as Record<string, string>)[type] || type;
}

export function formatSupport(support: string): string {
  return SUPPORT_LABELS[support] || support;
}
