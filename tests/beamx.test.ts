import assert from 'node:assert/strict';
import { runBeamDesign } from '../server/engine/index.ts';
import { generateBeamPdfBuffer } from '../server/reportGenerator.ts';
import { BeamInput } from '../src/types/beam.ts';

function approxEqual(actual: number, expected: number, tol: number, label: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

const baseInput: BeamInput = {
  project_name: 'Verification Suite',
  beam_id: 'TEST-B1',
  project_description: 'IS 456 textbook verification',
  location: 'Lab',
  design_date: '2026-12-22',
  beam_type: 'rectangular',
  support_condition: 'simply_supported',
  clear_span_m: 6.0,
  left_support_width_mm: 300,
  right_support_width_mm: 300,
  width_mm: 300,
  overall_depth_mm: 600,
  auto_effective_depth: false,
  effective_depth_mm: 550,
  clear_cover_mm: 25,
  aggregate_size_mm: 20,
  flange_thickness_mm: 0,
  actual_flange_width_mm: 300,
  slab_extension_mm: 0,
  flange_direction: 'right',
  dead_load_knm: 15.5, // total DL = 4.5 (sw) + 15.5 = 20 kN/m
  live_load_knm: 10,
  additional_dead_load_knm: 0,
  include_self_weight: true,
  point_loads: [],
  applied_moments: [],
  concrete_grade: 'M25',
  steel_grade: 'Fe415',
  bar_type: 'deformed',
  reinforcement_mode: 'auto',
  sizing_mode: 'manual',
  selection_mode: 'auto',
  anchorage_hook_type: '90_bend',
};

async function runTests() {
  let passed = 0;

  // 1. Rectangular SS beam — Self-weight, loads, reactions, SFD, BMD
  {
    const res = runBeamDesign(baseInput);
    assert.equal(res.valid, true, 'Rectangular beam should be valid');
    // Self-weight = 0.3 * 0.6 * 25 = 4.5 kN/m
    approxEqual(res.loads!.self_weight_knm, 4.5, 0.01, 'Self-weight');
    // Effective span = min(6.0 + 0.3, 6.0 + 0.55) = 6.3 m
    approxEqual(res.section!.effective_span_m, 6.3, 0.001, 'Effective span');
    // Factored UDL = 1.5 * (4.5 + 15.5 + 10) = 45.0 kN/m
    approxEqual(res.loads!.factored_udl_knm, 45.0, 0.01, 'Factored UDL');
    // RA = RB = 45 * 6.3 / 2 = 141.75 kN
    approxEqual(res.analysis!.left_reaction_factored_kn, 141.75, 0.05, 'RA');
    approxEqual(res.analysis!.right_reaction_factored_kn, 141.75, 0.05, 'RB');
    // Mmax = wL^2 / 8 = 45 * 6.3^2 / 8 = 223.256 kNm
    approxEqual(res.analysis!.max_positive_moment_knm, 223.26, 0.25, 'Mmax SS');
    assert.ok(res.analysis!.equilibrium_force_error_kn < 0.01, 'Force equilibrium');
    // Ld for Fe415 M25 deformed: tau_bd = 1.4 * 1.6 = 2.24 MPa; Ld/phi = 0.87*415 / (4*2.24) = 40.296
    const botCheck = res.development_length!.checks.find((c) => c.role === 'bottom_tension')!;
    const ldRatio = botCheck.ld_straight_mm / botCheck.bar_dia_mm;
    approxEqual(ldRatio, 40.3, 0.15, 'Ld/phi ratio M25 Fe415 HYSD');
    passed++;
  }

  // 2. Doubly reinforced rectangular beam (heavy load)
  {
    const heavy = runBeamDesign({
      ...baseInput,
      overall_depth_mm: 450,
      effective_depth_mm: 400,
      dead_load_knm: 35,
      live_load_knm: 25,
    });
    assert.equal(heavy.valid, true);
    assert.equal(heavy.flexure!.sagging.is_doubly_reinforced, true, 'Heavy beam must trigger doubly reinforced');
    assert.ok(heavy.flexure!.sagging.asc_required_mm2 > 0, 'Asc must be positive');
    passed++;
  }

  // 3. Cantilever beam — exact statics & top steel
  {
    const cant = runBeamDesign({
      ...baseInput,
      beam_type: 'cantilever',
      support_condition: 'cantilever',
      clear_span_m: 2.0,
      left_support_width_mm: 400,
      right_support_width_mm: 0,
      dead_load_knm: 10,
      live_load_knm: 5,
      point_loads: [{ id: 'p1', magnitude_kn: 20, position_m: 2.0, load_type: 'live' }],
    });
    assert.equal(cant.valid, true);
    const L = cant.section!.effective_span_m; // 2.0 + 0.275 = 2.275 m
    const wu = cant.loads!.factored_udl_knm;
    const expectedRA = wu * L + 30;
    const expectedHog = (wu * L * L) / 2 + 30 * 2.0;
    approxEqual(cant.analysis!.left_reaction_factored_kn, expectedRA, 0.1, 'Cantilever RA');
    approxEqual(Math.abs(cant.analysis!.left_support_moment_factored_knm), expectedHog, 0.2, 'Cantilever MA');
    assert.ok(cant.flexure!.governing_top_ast_req_mm2 > cant.flexure!.ast_min_mm2, 'Cantilever top tension steel');
    passed++;
  }

  // 4. Fixed-ended beam — exact FEM wL^2/12 and wL^2/24
  {
    const fixed = runBeamDesign({
      ...baseInput,
      beam_type: 'fixed_ended',
      support_condition: 'fixed_ended',
      clear_span_m: 6.0,
      dead_load_knm: 15.5,
      live_load_knm: 10,
    });
    assert.equal(fixed.valid, true);
    const L = fixed.section!.effective_span_m; // 6.3 m
    const wu = 45.0;
    const expectedHog = (wu * L * L) / 12;
    const expectedSag = (wu * L * L) / 24;
    approxEqual(Math.abs(fixed.analysis!.left_support_moment_factored_knm), expectedHog, 0.2, 'Fixed end moment');
    approxEqual(fixed.analysis!.max_positive_moment_knm, expectedSag, 0.2, 'Fixed midspan moment');
    passed++;
  }

  // 5. T-Beam effective flange width & Case 1 / Case 2
  {
    const tBeam = runBeamDesign({
      ...baseInput,
      beam_type: 't_beam',
      support_condition: 'simply_supported',
      clear_span_m: 8.0,
      width_mm: 300,
      overall_depth_mm: 650,
      auto_effective_depth: true,
      flange_thickness_mm: 120,
      actual_flange_width_mm: 2400,
      slab_self_weight_included: true,
      dead_load_knm: 25,
      live_load_knm: 20,
    });
    assert.equal(tBeam.valid, true);
    // l0/6 + bw + 6Df = 8300/6 + 300 + 720 = 2403.3 -> capped by actual 2400 mm
    approxEqual(tBeam.section!.effective_flange_width_mm, 2400, 1, 'T-beam bf');
    // Rib-only self weight = 0.3 * (0.65 - 0.12) * 25 = 3.975 kN/m
    approxEqual(tBeam.loads!.self_weight_knm, 3.98, 0.02, 'T-beam rib-only SW');
    passed++;
  }

  // 6. L-Beam effective flange width (IS 456 Cl. 23.1.2)
  {
    const lBeam = runBeamDesign({
      ...baseInput,
      beam_type: 'l_beam',
      support_condition: 'simply_supported',
      clear_span_m: 6.0,
      width_mm: 250,
      overall_depth_mm: 550,
      auto_effective_depth: true,
      flange_thickness_mm: 120,
      actual_flange_width_mm: 1800,
      slab_extension_mm: 1550,
      flange_direction: 'left',
      slab_self_weight_included: true,
      dead_load_knm: 15,
      live_load_knm: 12,
    });
    assert.equal(lBeam.valid, true);
    // l0/12 + bw + 3Df = 6300/12 + 250 + 360 = 1135 mm
    approxEqual(lBeam.section!.effective_flange_width_mm, 1135, 5, 'L-beam bf');
    passed++;
  }

  // 7. Anchorage failure must prevent SAFE status!
  {
    const badAnchor = runBeamDesign({
      ...baseInput,
      beam_type: 'cantilever',
      support_condition: 'cantilever',
      clear_span_m: 2.5,
      left_support_width_mm: 150,
      right_support_width_mm: 0,
      dead_load_knm: 20,
      live_load_knm: 15,
      selection_mode: 'manual',
      anchorage_hook_type: 'none',
      manual_reinforcement: {
        bottom_bar_dia: 12,
        bottom_bar_count: 2,
        top_bar_dia: 25,
        top_bar_count: 4,
      },
    });
    assert.equal(badAnchor.development_length!.status, 'REQUIRES REVISION', 'Insufficient anchorage must fail');
    assert.notEqual(badAnchor.overall_status, 'SAFE', 'Overall design MUST NOT be SAFE if anchorage fails');
    passed++;
  }

  // 8. Input validation catches point load outside span and negative loads
  {
    const invalid = runBeamDesign({
      ...baseInput,
      dead_load_knm: -5,
      point_loads: [{ id: 'bad', magnitude_kn: 10, position_m: 99, load_type: 'live' }],
    });
    assert.equal(invalid.valid, false);
    assert.equal(invalid.overall_status, 'NOT VERIFIED');
    assert.ok(invalid.validation_issues.length >= 2);
    passed++;
  }

  // 9. PDF report generation produces a valid PDF buffer
  {
    const res = runBeamDesign(baseInput);
    const pdfBuf = await generateBeamPdfBuffer(res);
    assert.ok(pdfBuf.length > 2000, `PDF should be non-trivial size, got ${pdfBuf.length}`);
    assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-', 'PDF header must match %PDF-');
    passed++;
  }

  // 10. 2-span equal continuous beam (exact Clapeyron solution: M1 = -wL^2/8, R0=R2=3wL/8, R1=10wL/8)
  {
    const cont2 = runBeamDesign({
      ...baseInput,
      beam_type: 'continuous',
      support_condition: 'continuous',
      clear_span_m: 10.0,
      left_support_width_mm: 300,
      right_support_width_mm: 300,
      continuous_spans: [
        { id: 's1', clear_span_m: 5.0, right_support_width_mm: 300 },
        { id: 's2', clear_span_m: 5.0, right_support_width_mm: 300 },
      ],
      dead_load_knm: 15.5, // + 4.5 sw = 20
      live_load_knm: 10.0, // total service 30, factored 45 kN/m
      include_self_weight: true,
    });
    assert.equal(cont2.valid, true, '2-span continuous beam should be valid');
    const cs = cont2.analysis!.continuous_summary!;
    const L = cs.span_lengths_m[0]; // 5.3 m
    const wu = 45.0;
    approxEqual(cs.support_moments_factored_knm[1], -(wu * L * L) / 8, 0.25, '2-span M1');
    approxEqual(cs.support_reactions_factored_kn[0], (3 * wu * L) / 8, 0.2, '2-span R0');
    approxEqual(cs.support_reactions_factored_kn[1], (10 * wu * L) / 8, 0.25, '2-span R1');
    approxEqual(cs.support_reactions_factored_kn[2], (3 * wu * L) / 8, 0.2, '2-span R2');
    assert.ok(cont2.analysis!.equilibrium_force_error_kn < 0.05, '2-span equilibrium');
    const pdfBuf = await generateBeamPdfBuffer(cont2);
    assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-', 'Continuous PDF header');
    passed++;
  }

  // 11. 3-span equal continuous beam (M1 = M2 = -wL^2/10, R0 = R3 = 0.4wL, R1 = R2 = 1.1wL)
  {
    const cont3 = runBeamDesign({
      ...baseInput,
      beam_type: 'continuous',
      support_condition: 'continuous',
      clear_span_m: 15.0,
      left_support_width_mm: 300,
      right_support_width_mm: 300,
      continuous_spans: [
        { id: 's1', clear_span_m: 5.0, right_support_width_mm: 300 },
        { id: 's2', clear_span_m: 5.0, right_support_width_mm: 300 },
        { id: 's3', clear_span_m: 5.0, right_support_width_mm: 300 },
      ],
      dead_load_knm: 15.5,
      live_load_knm: 10.0,
      include_self_weight: true,
    });
    assert.equal(cont3.valid, true, '3-span continuous beam should be valid');
    const cs = cont3.analysis!.continuous_summary!;
    const L = cs.span_lengths_m[0];
    const wu = 45.0;
    approxEqual(cs.support_moments_factored_knm[1], -(wu * L * L) / 10, 0.25, '3-span M1');
    approxEqual(cs.support_moments_factored_knm[2], -(wu * L * L) / 10, 0.25, '3-span M2');
    approxEqual(cs.support_reactions_factored_kn[0], 0.4 * wu * L, 0.2, '3-span R0');
    approxEqual(cs.support_reactions_factored_kn[1], 1.1 * wu * L, 0.25, '3-span R1');
    passed++;
  }

  // 12. Triangular UVL (0 -> w) on Simply Supported, Cantilever, and Fixed-Ended beams
  {
    const Lss = 6.3; // 6.0 + 0.3
    const uvlSS = runBeamDesign({
      ...baseInput,
      include_self_weight: false,
      dead_load_knm: 0,
      live_load_knm: 0,
      additional_dead_load_knm: 0,
      uvl_loads: [{ id: 'u1', w_start_knm: 0, w_end_knm: 20, start_m: 0, end_m: Lss, load_type: 'live' }],
    });
    assert.equal(uvlSS.valid, true);
    const wu = 30; // 1.5 * 20
    approxEqual(uvlSS.analysis!.left_reaction_factored_kn, (wu * Lss) / 6, 0.15, 'UVL SS RA');
    approxEqual(uvlSS.analysis!.right_reaction_factored_kn, (wu * Lss) / 3, 0.15, 'UVL SS RB');

    const uvlFix = runBeamDesign({
      ...baseInput,
      beam_type: 'fixed_ended',
      support_condition: 'fixed_ended',
      include_self_weight: false,
      dead_load_knm: 0,
      live_load_knm: 0,
      additional_dead_load_knm: 0,
      uvl_loads: [{ id: 'u2', w_start_knm: 0, w_end_knm: 20, start_m: 0, end_m: Lss, load_type: 'live' }],
    });
    assert.equal(uvlFix.valid, true);
    approxEqual(Math.abs(uvlFix.analysis!.left_support_moment_factored_knm), (wu * Lss * Lss) / 30, 0.25, 'UVL Fixed FEM_L');
    approxEqual(Math.abs(uvlFix.analysis!.right_support_moment_factored_knm), (wu * Lss * Lss) / 20, 0.25, 'UVL Fixed FEM_R');

    const cantLeff = 2.0 + 0.275;
    const uvlCant = runBeamDesign({
      ...baseInput,
      beam_type: 'cantilever',
      support_condition: 'cantilever',
      clear_span_m: 2.0,
      left_support_width_mm: 400,
      right_support_width_mm: 0,
      include_self_weight: false,
      dead_load_knm: 0,
      live_load_knm: 0,
      additional_dead_load_knm: 0,
      uvl_loads: [{ id: 'u3', w_start_knm: 0, w_end_knm: 20, start_m: 0, end_m: cantLeff, load_type: 'live' }],
    });
    assert.equal(uvlCant.valid, true);
    approxEqual(uvlCant.analysis!.left_reaction_factored_kn, (wu * cantLeff) / 2, 0.15, 'UVL Cant RA');
    approxEqual(Math.abs(uvlCant.analysis!.left_support_moment_factored_knm), (wu * cantLeff * cantLeff) / 3, 0.25, 'UVL Cant MA');
    passed++;
  }

  // 13. Continuous beam + UVL spanning across multiple spans satisfies global equilibrium
  {
    const contUvl = runBeamDesign({
      ...baseInput,
      beam_type: 'continuous',
      support_condition: 'continuous',
      clear_span_m: 10.0,
      left_support_width_mm: 300,
      right_support_width_mm: 300,
      continuous_spans: [
        { id: 's1', clear_span_m: 5.0, right_support_width_mm: 300 },
        { id: 's2', clear_span_m: 5.0, right_support_width_mm: 300 },
      ],
      dead_load_knm: 10,
      live_load_knm: 6,
      uvl_loads: [{ id: 'uc', w_start_knm: 5, w_end_knm: 25, start_m: 1.0, end_m: 9.0, load_type: 'live' }],
    });
    assert.equal(contUvl.valid, true);
    assert.ok(contUvl.analysis!.equilibrium_force_error_kn < 0.05, 'Continuous + UVL equilibrium');
    passed++;
  }

  // 14. Validation catches invalid UVL (end_m <= start_m) and continuous beam with < 2 spans
  {
    const badUvl = runBeamDesign({
      ...baseInput,
      uvl_loads: [{ id: 'bad', w_start_knm: 0, w_end_knm: 15, start_m: 4, end_m: 2, load_type: 'live' }],
    });
    assert.equal(badUvl.valid, false, 'Invalid UVL range must fail validation');

    const badCont = runBeamDesign({
      ...baseInput,
      beam_type: 'continuous',
      support_condition: 'continuous',
      continuous_spans: [{ id: 'only1', clear_span_m: 5.0, right_support_width_mm: 300 }],
    });
    assert.equal(badCont.valid, false, 'Continuous beam with <2 spans must fail validation');
    passed++;
  }

  console.log(`ALL ${passed} BEAMX ENGINEERING VERIFICATION TESTS PASSED.`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
