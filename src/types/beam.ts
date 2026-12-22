export type BeamType =
  | 'rectangular'
  | 't_beam'
  | 'l_beam'
  | 'cantilever'
  | 'fixed_ended'
  | 'continuous';

export type SupportCondition =
  | 'simply_supported'
  | 'cantilever'
  | 'fixed_ended'
  | 'continuous';

export interface ContinuousSpanInput {
  id: string;
  clear_span_m: number;
  right_support_width_mm: number;
  dead_load_knm?: number; // optional per-span superimposed DL override
  live_load_knm?: number; // optional per-span LL override
}

export type ConcreteGrade = 'M20' | 'M25' | 'M30' | 'M35' | 'M40';
export type SteelGrade = 'Fe415' | 'Fe500';
export type BarSurfaceType = 'deformed' | 'plain';
export type ReinforcementMode = 'singly' | 'doubly' | 'auto';
export type SizingMode = 'manual' | 'auto';
export type SelectionMode = 'auto' | 'manual';
export type FlangeDirection = 'left' | 'right';
export type DesignStatus = 'SAFE' | 'UNSAFE' | 'REQUIRES REVISION' | 'NOT VERIFIED';

export interface PointLoad {
  id: string;
  magnitude_kn: number; // kN (service dead or live)
  position_m: number;   // distance from left support in m
  load_type: 'dead' | 'live';
  label?: string;
}

export interface AppliedMoment {
  id: string;
  magnitude_knm: number; // kNm (+ clockwise)
  position_m: number;    // distance from left support in m
  load_type: 'dead' | 'live';
}

export interface UvlLoad {
  id: string;
  w_start_knm: number;   // intensity at start_m (kN/m)
  w_end_knm: number;     // intensity at end_m (kN/m)
  start_m: number;       // start position from left support (m)
  end_m: number;         // end position from left support (m)
  load_type: 'dead' | 'live';
  label?: string;
}

export interface ManualReinforcement {
  bottom_bar_dia?: number;
  bottom_bar_count?: number;
  top_bar_dia?: number;
  top_bar_count?: number;
  stirrup_dia?: number;
  stirrup_legs?: 2 | 4;
  stirrup_spacing?: number;
}

export interface BeamInput {
  // A. Project Information
  project_name: string;
  beam_id: string;
  project_description: string;
  location: string;
  design_date: string;

  // B. Beam Type & Support
  beam_type: BeamType;
  support_condition: SupportCondition;

  // C. Beam Geometry
  clear_span_m: number;
  left_support_width_mm: number;
  right_support_width_mm: number;
  continuous_spans?: ContinuousSpanInput[];
  width_mm: number;          // web width bw for T/L beams
  overall_depth_mm: number;
  effective_depth_mm?: number; // optional manual override
  auto_effective_depth: boolean;
  clear_cover_mm: number;
  aggregate_size_mm: number;

  // Flange inputs (T-beam & L-beam)
  flange_thickness_mm: number;
  actual_flange_width_mm: number;
  slab_extension_mm: number; // for L-beam
  flange_direction: FlangeDirection;

  // D. Loading Details
  dead_load_knm: number;        // superimposed dead load / wall / finishes (kN/m)
  live_load_knm: number;        // live load (kN/m)
  additional_dead_load_knm: number; // extra dead load (kN/m)
  include_self_weight: boolean;
  slab_self_weight_included?: boolean; // when flanged, avoid double-counting slab
  point_loads: PointLoad[];
  applied_moments: AppliedMoment[];
  uvl_loads?: UvlLoad[];

  // E. Material Properties
  concrete_grade: ConcreteGrade;
  steel_grade: SteelGrade;
  bar_type: BarSurfaceType;

  // F. Design Preferences
  reinforcement_mode: ReinforcementMode;
  sizing_mode: SizingMode;
  selection_mode: SelectionMode;
  manual_reinforcement?: ManualReinforcement;
  exposure_condition?: 'mild' | 'moderate' | 'severe' | 'very_severe' | 'extreme';
  anchorage_hook_type?: 'none' | '90_bend' | '180_hook';
}

export interface CalculationStep {
  title: string;
  clause: string;
  formula: string;
  substitution: string;
  result: string;
  unit?: string;
  status?: DesignStatus;
  note?: string;
}

export interface ValidationIssue {
  field: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface SectionPropertiesResult {
  beam_type: BeamType;
  support_condition: SupportCondition;
  effective_span_m: number;
  effective_span_basis: string;
  web_width_mm: number;
  overall_depth_mm: number;
  effective_depth_mm: number;
  d_prime_mm: number;
  clear_cover_mm: number;
  flange_thickness_mm: number;
  actual_flange_width_mm: number;
  effective_flange_width_mm: number;
  flange_formula_used: string;
  flange_direction: FlangeDirection;
  cross_section_area_mm2: number;
  gross_centroid_from_top_mm: number;
  i_gross_mm4: number;
  fck_mpa: number;
  fy_mpa: number;
  ec_mpa: number;
  fcr_mpa: number;
  es_mpa: number;
  xu_max_ratio: number;
  xu_max_mm: number;
  tau_c_max_mpa: number;
  tau_bd_plain_mpa: number;
  tau_bd_tension_mpa: number;
  tau_bd_compression_mpa: number;
  self_weight_knm: number;
  self_weight_basis: string;
  steps: CalculationStep[];
}

export interface LoadCombinationRow {
  name: string;
  clause: string;
  dl_factor: number;
  ll_factor: number;
  udl_knm: number;
  total_point_kn: number;
  total_vertical_kn: number;
  governing: boolean;
}

export interface LoadAnalysisResult {
  self_weight_knm: number;
  dead_load_superimposed_knm: number;
  additional_dead_load_knm: number;
  total_dead_udl_knm: number;
  total_live_udl_knm: number;
  service_udl_knm: number;
  factored_udl_knm: number;
  total_dead_point_kn: number;
  total_live_point_kn: number;
  total_service_point_kn: number;
  total_factored_point_kn: number;
  total_service_load_kn: number;
  total_factored_load_kn: number;
  total_uvl_service_kn?: number;
  total_uvl_factored_kn?: number;
  combinations: LoadCombinationRow[];
  point_loads_factored: Array<PointLoad & { factored_kn: number }>;
  applied_moments_factored: Array<AppliedMoment & { factored_knm: number }>;
  uvl_loads_factored?: Array<UvlLoad & { w_start_factored_knm: number; w_end_factored_knm: number; total_service_kn: number; total_factored_kn: number }>;
  steps: CalculationStep[];
}

export interface DiagramPoint {
  x: number;
  shear_service_kn: number;
  shear_factored_kn: number;
  moment_service_knm: number;
  moment_factored_knm: number;
  deflection_immediate_mm: number;
  deflection_long_term_mm: number;
  deflection_permissible_mm: number;
}

export interface CriticalPoint {
  label: string;
  x_m: number;
  shear_factored_kn: number;
  moment_factored_knm: number;
  shear_service_kn: number;
  moment_service_knm: number;
}

export interface ContinuousBeamSummary {
  num_spans: number;
  span_lengths_m: number[];
  support_positions_m: number[];
  support_widths_mm: number[];
  span_service_udl_knm: number[];
  span_factored_udl_knm: number[];
  support_reactions_service_kn: number[];
  support_reactions_factored_kn: number[];
  support_moments_service_knm: number[];
  support_moments_factored_knm: number[];
  span_max_sagging_knm: number[];
  span_max_deflection_mm: number[];
  max_hogging_support_index: number;
  max_reaction_kn: number;
  method: string;
}

export interface StructuralAnalysisResult {
  support_condition: SupportCondition;
  left_reaction_service_kn: number;
  right_reaction_service_kn: number;
  left_reaction_factored_kn: number;
  right_reaction_factored_kn: number;
  left_support_moment_service_knm: number;
  right_support_moment_service_knm: number;
  left_support_moment_factored_knm: number;
  right_support_moment_factored_knm: number;
  max_positive_shear_kn: number;
  max_positive_shear_x_m: number;
  max_negative_shear_kn: number;
  max_negative_shear_x_m: number;
  max_abs_shear_kn: number;
  shear_at_d_left_kn: number;
  shear_at_d_right_kn: number;
  design_shear_vu_kn: number;
  max_positive_moment_knm: number;
  max_positive_moment_x_m: number;
  max_negative_moment_knm: number;
  max_negative_moment_x_m: number;
  max_abs_moment_knm: number;
  equilibrium_force_error_kn: number;
  equilibrium_moment_error_knm: number;
  sign_convention: string;
  continuous_summary?: ContinuousBeamSummary;
  points: DiagramPoint[];
  critical_points: CriticalPoint[];
  steps: CalculationStep[];
}

export interface BarArrangement {
  role: 'bottom_tension' | 'top_tension' | 'top_hanger' | 'compression';
  bar_dia_mm: number;
  bar_count: number;
  layers: number;
  bars_per_layer: number[];
  area_provided_mm2: number;
  area_required_mm2: number;
  clear_spacing_mm: number;
  min_required_spacing_mm: number;
  spacing_ok: boolean;
  fits_in_width: boolean;
  utilization_pct: number;
  label: string;
}

export interface FlexuralZoneResult {
  zone: 'sagging' | 'hogging_left' | 'hogging_right';
  label: string;
  mu_knm: number;
  mu_lim_knm: number;
  is_doubly_reinforced: boolean;
  section_behavior: 'rectangular_web' | 'rectangular_flange_na_in_flange' | 'flanged_na_below_flange_uniform' | 'flanged_na_below_flange_variable' | 'rectangular';
  neutral_axis_case: string;
  b_effective_used_mm: number;
  xu_mm: number;
  xu_max_mm: number;
  yf_mm: number;
  flange_compression_kn: number;
  web_compression_kn: number;
  mu_flange_knm: number;
  mu_web_knm: number;
  ast_required_mm2: number;
  asc_required_mm2: number;
  ast_min_mm2: number;
  ast_max_mm2: number;
  asc_max_mm2: number;
  fsc_mpa: number;
  moment_capacity_knm: number;
  classification: 'Under-reinforced' | 'Balanced' | 'Doubly-reinforced' | 'Over-reinforced';
  status: DesignStatus;
  steps: CalculationStep[];
}

export interface FlexuralDesignResult {
  beam_type: BeamType;
  governing_mu_sagging_knm: number;
  governing_mu_hogging_knm: number;
  sagging: FlexuralZoneResult;
  hogging_left?: FlexuralZoneResult;
  hogging_right?: FlexuralZoneResult;
  governing_bottom_ast_req_mm2: number;
  governing_top_ast_req_mm2: number;
  governing_top_asc_req_mm2: number;
  ast_min_mm2: number;
  ast_max_mm2: number;
  mu_lim_knm: number;
  moment_capacity_knm: number;
  status: DesignStatus;
  steps: CalculationStep[];
}

export interface ShearDesignResult {
  vu_critical_kn: number;
  vu_support_face_kn: number;
  web_width_mm: number;
  effective_depth_mm: number;
  tau_v_mpa: number;
  tau_v_face_mpa: number;
  tau_c_max_mpa: number;
  pt_percent: number;
  tau_c_mpa: number;
  concrete_capacity_vuc_kn: number;
  stirrup_shear_vus_kn: number;
  shear_reinforcement_required: boolean;
  stirrup_dia_mm: number;
  stirrup_legs: 2 | 4;
  asv_mm2: number;
  sv_required_mm: number;
  sv_min_reinf_mm: number;
  sv_max_mm: number;
  sv_provided_support_mm: number;
  sv_provided_midspan_mm: number;
  shear_capacity_provided_kn: number;
  utilization_pct: number;
  status: DesignStatus;
  steps: CalculationStep[];
}

export interface DeflectionResult {
  effective_span_mm: number;
  i_gross_mm4: number;
  i_cracked_mm4: number;
  i_effective_mm4: number;
  m_cr_knm: number;
  m_service_max_knm: number;
  cracked_na_mm: number;
  modular_ratio_m: number;
  immediate_total_mm: number;
  immediate_dead_mm: number;
  immediate_live_mm: number;
  creep_deflection_mm: number;
  shrinkage_deflection_mm: number;
  long_term_total_mm: number;
  max_deflection_mm: number;
  max_deflection_x_m: number;
  permissible_total_mm: number;
  permissible_post_partition_mm: number;
  post_partition_deflection_mm: number;
  span_to_depth_actual: number;
  span_to_depth_basic: number;
  kt_factor: number;
  kc_factor: number;
  kf_factor: number;
  span_to_depth_allowable: number;
  span_to_depth_ok: boolean;
  total_deflection_ok: boolean;
  post_partition_ok: boolean;
  utilization_pct: number;
  status: DesignStatus;
  steps: CalculationStep[];
}

export interface DevelopmentLengthCheckItem {
  id: string;
  label: string;
  role: 'bottom_tension' | 'top_tension' | 'compression';
  location: 'left_support' | 'right_support' | 'midspan' | 'cantilever_support';
  bar_dia_mm: number;
  steel_stress_mpa: number;
  tau_bd_mpa: number;
  ld_required_mm: number;
  ld_straight_mm: number;
  m1_over_v_mm: number;
  l0_extension_mm: number;
  hook_bend_allowance_mm: number;
  hook_bend_type: string;
  available_anchorage_mm: number;
  anchorage_provided_mm: number;
  utilization_pct: number;
  clause: string;
  status: DesignStatus;
  note: string;
}

export interface DevelopmentLengthResult {
  tau_bd_basic_mpa: number;
  tau_bd_tension_mpa: number;
  tau_bd_compression_mpa: number;
  bar_type: BarSurfaceType;
  checks: DevelopmentLengthCheckItem[];
  auto_correction_applied: boolean;
  auto_correction_log: string[];
  max_ld_required_mm: number;
  governing_utilization_pct: number;
  status: DesignStatus;
  steps: CalculationStep[];
}

export interface ReinforcementDetailingResult {
  bottom_bars: BarArrangement;
  top_bars: BarArrangement;
  compression_bars?: BarArrangement;
  extra_top_left_support?: BarArrangement;
  extra_top_right_support?: BarArrangement;
  stirrup_dia_mm: number;
  stirrup_legs: 2 | 4;
  stirrup_spacing_support_mm: number;
  stirrup_spacing_midspan_mm: number;
  pt_bottom_pct: number;
  pt_top_pct: number;
  pc_pct: number;
  min_steel_ok: boolean;
  max_steel_ok: boolean;
  spacing_ok: boolean;
  cover_ok: boolean;
  side_face_reinf_required: boolean;
  side_face_reinf_note: string;
  status: DesignStatus;
  steps: CalculationStep[];
}

export interface SafetyCheckRow {
  category: string;
  check: string;
  clause: string;
  demand: string;
  capacity: string;
  utilization_pct: number | null;
  status: DesignStatus;
}

export interface BeamDesignResult {
  input: BeamInput;
  valid: boolean;
  validation_issues: ValidationIssue[];
  section?: SectionPropertiesResult;
  loads?: LoadAnalysisResult;
  analysis?: StructuralAnalysisResult;
  flexure?: FlexuralDesignResult;
  shear?: ShearDesignResult;
  deflection?: DeflectionResult;
  development_length?: DevelopmentLengthResult;
  reinforcement?: ReinforcementDetailingResult;
  safety_checks: SafetyCheckRow[];
  overall_status: DesignStatus;
  auto_sized_dimensions?: { width_mm: number; overall_depth_mm: number; note: string };
  assumptions: string[];
  code_references: string[];
  timestamp: string;
}

export interface SavedDesignRecord {
  id: number;
  project_name: string;
  beam_id: string;
  beam_type: BeamType;
  support_condition: SupportCondition;
  concrete_grade: ConcreteGrade;
  steel_grade: SteelGrade;
  overall_status: DesignStatus;
  effective_span_m: number;
  width_mm: number;
  overall_depth_mm: number;
  max_moment_knm: number;
  max_shear_kn: number;
  max_deflection_mm: number;
  ast_required_mm2: number;
  ast_provided_mm2: number;
  ld_required_mm: number;
  design_date: string;
  created_at: string;
  updated_at: string;
  input: BeamInput;
  result: BeamDesignResult;
}

export interface DashboardSummary {
  total_designs: number;
  completed_designs: number;
  revision_designs: number;
  unsafe_designs: number;
  saved_projects: number;
  beam_type_distribution: Array<{ type: string; count: number }>;
  status_distribution: Array<{ status: string; count: number }>;
  recent_designs: Array<Omit<SavedDesignRecord, 'input' | 'result'>>;
}

export interface AppSettings {
  default_concrete_grade: ConcreteGrade;
  default_steel_grade: SteelGrade;
  default_bar_type: BarSurfaceType;
  default_cover_mm: number;
  default_aggregate_size_mm: number;
  default_hook_type: 'none' | '90_bend' | '180_hook';
  engineer_name: string;
  organization_name: string;
  code_standard: string;
}
