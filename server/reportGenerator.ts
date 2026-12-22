import PDFDocument from 'pdfkit';
import type { BeamDesignResult } from '../src/types/beam.ts';

function statusColor(status: string): string {
  if (status === 'SAFE') return '#15803D';
  if (status === 'UNSAFE') return '#B91C1C';
  if (status === 'REQUIRES REVISION') return '#B45309';
  return '#475569';
}

function beamTypeLabel(t: string): string {
  const map: Record<string, string> = {
    rectangular: 'Rectangular Beam',
    t_beam: 'T-Beam (Flanged)',
    l_beam: 'L-Beam (Edge Flanged)',
    cantilever: 'Cantilever Beam',
    fixed_ended: 'Fixed-Ended Beam',
    continuous: 'Continuous Beam (Multi-Span)',
  };
  return map[t] || t;
}

function supportLabel(s: string): string {
  const map: Record<string, string> = {
    simply_supported: 'Simply Supported',
    cantilever: 'Cantilever (Fixed-Free)',
    fixed_ended: 'Fixed-Ended',
    continuous: 'Continuous (Multi-Span)',
  };
  return map[s] || s;
}

function drawDiagramBox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  unit: string,
  data: Array<{ px: number; py: number }>,
  color: string,
  invertY = false
) {
  doc.save();
  doc.rect(x, y, w, h).strokeColor('#CBD5E1').lineWidth(0.75).stroke();
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9).text(`${title} (${unit})`, x + 8, y + 6);

  const plotX = x + 42;
  const plotY = y + 24;
  const plotW = w - 54;
  const plotH = h - 38;

  if (data.length < 2) {
    doc.restore();
    return;
  }

  const maxX = Math.max(...data.map((d) => d.px), 0.01);
  const rawYs = data.map((d) => d.py);
  let minY = Math.min(0, ...rawYs);
  let maxY = Math.max(0, ...rawYs);
  if (Math.abs(maxY - minY) < 1e-4) {
    maxY = 1;
    minY = -1;
  }
  const rangeY = maxY - minY;
  const mapX = (vx: number) => plotX + (vx / maxX) * plotW;
  const mapY = (vy: number) =>
    invertY
      ? plotY + ((vy - minY) / rangeY) * plotH
      : plotY + ((maxY - vy) / rangeY) * plotH;

  const yZero = mapY(0);

  // Zero axis
  doc.moveTo(plotX, yZero).lineTo(plotX + plotW, yZero).strokeColor('#64748B').lineWidth(0.7).stroke();

  // Fill polygon
  doc.moveTo(mapX(data[0].px), yZero);
  for (const pt of data) {
    doc.lineTo(mapX(pt.px), mapY(pt.py));
  }
  doc.lineTo(mapX(data[data.length - 1].px), yZero).closePath();
  doc.fillOpacity(0.14).fill(color).fillOpacity(1);

  // Stroke line
  doc.moveTo(mapX(data[0].px), mapY(data[0].py));
  for (let i = 1; i < data.length; i++) {
    doc.lineTo(mapX(data[i].px), mapY(data[i].py));
  }
  doc.strokeColor(color).lineWidth(1.4).stroke();

  // Min / max labels
  const peakPos = Math.max(...rawYs);
  const peakNeg = Math.min(...rawYs);
  doc.font('Helvetica').fontSize(7.5).fillColor('#334155');
  doc.text(peakPos.toFixed(1), x + 4, plotY, { width: 34, align: 'right' });
  doc.text(peakNeg.toFixed(1), x + 4, plotY + plotH - 8, { width: 34, align: 'right' });
  doc.text('0.0 m', plotX, plotY + plotH + 3);
  doc.text(`${maxX.toFixed(2)} m`, plotX + plotW - 36, plotY + plotH + 3, { width: 36, align: 'right' });
  doc.restore();
}

function drawCrossSectionPDF(
  doc: PDFKit.PDFDocument,
  cx: number,
  topY: number,
  maxW: number,
  maxH: number,
  result: BeamDesignResult
) {
  const sec = result.section;
  const reinf = result.reinforcement;
  if (!sec || !reinf) return;

  const isT = result.input.beam_type === 't_beam';
  const isL = result.input.beam_type === 'l_beam';
  const bw = sec.web_width_mm;
  const D = sec.overall_depth_mm;
  const bf = isT || isL ? sec.effective_flange_width_mm : bw;
  const Df = isT || isL ? sec.flange_thickness_mm : 0;
  const cover = sec.clear_cover_mm;

  const scale = Math.min((maxW - 40) / bf, (maxH - 40) / D);
  const bwPx = bw * scale;
  const DPx = D * scale;
  const bfPx = bf * scale;
  const DfPx = Df * scale;

  let webLeftX = cx - bwPx / 2;
  let flangeLeftX = cx - bfPx / 2;
  if (isL) {
    if (sec.flange_direction === 'left') {
      flangeLeftX = cx - bfPx / 2;
      webLeftX = flangeLeftX + bfPx - bwPx;
    } else {
      flangeLeftX = cx - bfPx / 2;
      webLeftX = flangeLeftX;
    }
  }

  doc.save();
  // Draw concrete outline
  doc.fillColor('#E2E8F0').strokeColor('#0F172A').lineWidth(1.2);
  if (isT || isL) {
    doc.moveTo(flangeLeftX, topY)
      .lineTo(flangeLeftX + bfPx, topY)
      .lineTo(flangeLeftX + bfPx, topY + DfPx)
      .lineTo(webLeftX + bwPx, topY + DfPx)
      .lineTo(webLeftX + bwPx, topY + DPx)
      .lineTo(webLeftX, topY + DPx)
      .lineTo(webLeftX, topY + DfPx)
      .lineTo(flangeLeftX, topY + DfPx)
      .closePath()
      .fillAndStroke();
  } else {
    doc.rect(webLeftX, topY, bwPx, DPx).fillAndStroke();
  }

  // Stirrup outline
  const covPx = Math.max(4, cover * scale);
  doc.rect(webLeftX + covPx, topY + covPx, bwPx - 2 * covPx, DPx - 2 * covPx)
    .strokeColor('#0891B2')
    .lineWidth(1.0)
    .stroke();

  // Bottom reinforcement bars
  const bot = reinf.bottom_bars;
  const botDiaPx = Math.max(2.6, (bot.bar_dia_mm * scale) / 2);
  const innerL = webLeftX + covPx + botDiaPx + 2;
  const innerR = webLeftX + bwPx - covPx - botDiaPx - 2;
  const botY = topY + DPx - covPx - botDiaPx - 2;

  let rem = bot.bar_count;
  bot.bars_per_layer.forEach((cnt, layerIdx) => {
    const ly = botY - layerIdx * Math.max(8, bot.bar_dia_mm * scale * 1.4);
    for (let i = 0; i < cnt && rem > 0; i++) {
      const bx = cnt === 1 ? (innerL + innerR) / 2 : innerL + ((innerR - innerL) * i) / (cnt - 1);
      doc.circle(bx, ly, botDiaPx).fill('#2563EB');
      rem--;
    }
  });

  // Top reinforcement bars
  const top = reinf.top_bars;
  const topDiaPx = Math.max(2.4, (top.bar_dia_mm * scale) / 2);
  const topYBar = topY + covPx + topDiaPx + 2;
  const topCnt = top.bars_per_layer[0] || top.bar_count;
  for (let i = 0; i < topCnt; i++) {
    const bx = topCnt === 1 ? (innerL + innerR) / 2 : innerL + ((innerR - innerL) * i) / (topCnt - 1);
    doc.circle(bx, topYBar, topDiaPx).fill('#DC2626');
  }

  // Labels
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8);
  doc.text(`bw = ${bw} mm`, webLeftX - 10, topY + DPx + 6, { width: bwPx + 20, align: 'center' });
  doc.text(`D = ${D} mm`, webLeftX + bwPx + 8, topY + DPx / 2 - 4);
  if (isT || isL) {
    doc.text(`bf = ${bf.toFixed(0)} mm`, flangeLeftX, topY - 12, { width: bfPx, align: 'center' });
  }
  doc.font('Helvetica').fontSize(7.5).fillColor('#2563EB').text(`Bot: ${bot.label}`, cx - 80, topY + DPx + 20, { width: 160, align: 'center' });
  doc.fillColor('#DC2626').text(`Top: ${top.label}`, cx - 80, topY + DPx + 31, { width: 160, align: 'center' });
  doc.fillColor('#0891B2').text(`Stirrups: ${reinf.stirrup_legs}L-φ${reinf.stirrup_dia_mm} @ ${reinf.stirrup_spacing_support_mm} c/c`, cx - 100, topY + DPx + 42, { width: 200, align: 'center' });
  doc.restore();
}

export function generateBeamPdfBuffer(result: BeamDesignResult): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width - 84;
    const sec = result.section!;
    const loads = result.loads!;
    const an = result.analysis!;
    const flex = result.flexure!;
    const sh = result.shear!;
    const defl = result.deflection!;
    const dev = result.development_length!;
    const reinf = result.reinforcement!;

    // Header band
    doc.rect(0, 0, doc.page.width, 76).fill('#0B1528');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text('BEAMX', 42, 20);
    doc.fillColor('#93C5FD').font('Helvetica').fontSize(9.5).text('RCC Beam Structural Analysis & IS 456:2000 Design Report', 42, 42);
    doc.fillColor(statusColor(result.overall_status)).rect(doc.page.width - 170, 24, 128, 28).fill();
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10).text(result.overall_status, doc.page.width - 170, 33, {
      width: 128,
      align: 'center',
    });

    // Project Info Table
    let y = 94;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('1. Project & Beam Summary', 42, y);
    y += 18;
    const infoRows: Array<[string, string, string, string]> = [
      ['Project Name', result.input.project_name || 'Untitled Project', 'Beam ID', result.input.beam_id || 'B1'],
      ['Beam Type', beamTypeLabel(result.input.beam_type), 'Support Condition', supportLabel(result.input.support_condition)],
      ['Location', result.input.location || '—', 'Design Date', result.input.design_date || new Date().toISOString().slice(0, 10)],
      ['Concrete Grade', `${result.input.concrete_grade} (fck = ${sec.fck_mpa} MPa)`, 'Steel Grade', `${result.input.steel_grade} (fy = ${sec.fy_mpa} MPa)`],
      ['Effective Span', `${sec.effective_span_m.toFixed(3)} m`, 'Section (bw × D)', `${sec.web_width_mm} × ${sec.overall_depth_mm} mm`],
      ['Effective Depth (d)', `${sec.effective_depth_mm.toFixed(1)} mm`, 'Clear Cover', `${sec.clear_cover_mm} mm`],
    ];
    if (result.input.beam_type === 't_beam' || result.input.beam_type === 'l_beam') {
      infoRows.push([
        'Effective Flange (bf)',
        `${sec.effective_flange_width_mm.toFixed(1)} mm`,
        'Flange Thickness (Df)',
        `${sec.flange_thickness_mm} mm`,
      ]);
    }

    for (const [k1, v1, k2, v2] of infoRows) {
      doc.rect(42, y, pageW, 18).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8).text(k1, 48, y + 5, { width: 95 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5).text(v1, 146, y + 5, { width: 145 });
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8).text(k2, 300, y + 5, { width: 95 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5).text(v2, 398, y + 5, { width: 150 });
      y += 18;
    }

    // Load Analysis Summary
    y += 14;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('2. Loading & Structural Analysis', 42, y);
    y += 18;
    const loadRows: Array<[string, string, string, string]> = [
      ['Self-Weight (UDL)', `${loads.self_weight_knm.toFixed(2)} kN/m`, 'Dead Load (Total)', `${loads.total_dead_udl_knm.toFixed(2)} kN/m`],
      ['Live Load (UDL)', `${loads.total_live_udl_knm.toFixed(2)} kN/m`, 'Service UDL', `${loads.service_udl_knm.toFixed(2)} kN/m`],
      ['Factored UDL (wu)', `${loads.factored_udl_knm.toFixed(2)} kN/m`, 'Total Factored Load', `${loads.total_factored_load_kn.toFixed(2)} kN`],
      ['Left Reaction (RA)', `${an.left_reaction_factored_kn.toFixed(2)} kN`, 'Right Reaction (RB)', `${an.right_reaction_factored_kn.toFixed(2)} kN`],
      ['Max Sagging (+Mu)', `${an.max_positive_moment_knm.toFixed(2)} kNm`, 'Max Hogging (-Mu)', `${an.max_negative_moment_knm.toFixed(2)} kNm`],
      ['Support Shear (max)', `${an.max_abs_shear_kn.toFixed(2)} kN`, 'Critical Shear (Vu,d)', `${an.design_shear_vu_kn.toFixed(2)} kN`],
    ];
    for (const [k1, v1, k2, v2] of loadRows) {
      doc.rect(42, y, pageW, 18).fillAndStroke('#FFFFFF', '#E2E8F0');
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8).text(k1, 48, y + 5, { width: 100 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5).text(v1, 150, y + 5, { width: 140 });
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8).text(k2, 300, y + 5, { width: 100 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5).text(v2, 402, y + 5, { width: 145 });
      y += 18;
    }

    // Continuous beam support summary table (if multi-span)
    if (an.continuous_summary) {
      const cs = an.continuous_summary;
      y += 10;
      doc.rect(42, y, pageW, 16).fill('#0B1528');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.4);
      doc.text('Support', 48, y + 4.5, { width: 70 });
      doc.text('Position (m)', 120, y + 4.5, { width: 75 });
      doc.text('R Service (kN)', 200, y + 4.5, { width: 85 });
      doc.text('R Factored (kN)', 290, y + 4.5, { width: 85 });
      doc.text('M Service (kNm)', 380, y + 4.5, { width: 82 });
      doc.text('M Factored (kNm)', 465, y + 4.5, { width: 82 });
      y += 16;
      for (let i = 0; i <= cs.num_spans; i++) {
        doc.rect(42, y, pageW, 15).fillAndStroke(i % 2 === 0 ? '#F8FAFC' : '#FFFFFF', '#E2E8F0');
        doc.fillColor('#0F172A').font('Helvetica').fontSize(7.4);
        doc.text(`S${i + 1} (${i === 0 ? 'End' : i === cs.num_spans ? 'End' : 'Int.'})`, 48, y + 4, { width: 70 });
        doc.text(`${cs.support_positions_m[i].toFixed(3)}`, 120, y + 4, { width: 75 });
        doc.text(`${cs.support_reactions_service_kn[i].toFixed(2)}`, 200, y + 4, { width: 85 });
        doc.text(`${cs.support_reactions_factored_kn[i].toFixed(2)}`, 290, y + 4, { width: 85 });
        doc.text(`${cs.support_moments_service_knm[i].toFixed(2)}`, 380, y + 4, { width: 82 });
        doc.text(`${cs.support_moments_factored_knm[i].toFixed(2)}`, 465, y + 4, { width: 82 });
        y += 15;
      }
    }

    // Embedded Engineering Diagrams (SFD & BMD)
    y += 12;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('3. Shear Force & Bending Moment Diagrams (Factored)', 42, y);
    y += 18;
    const samplePts = an.points.filter((_, i) => i % 2 === 0 || i === an.points.length - 1);
    const diagH = an.continuous_summary ? 98 : 118;
    drawDiagramBox(
      doc,
      42,
      y,
      pageW,
      diagH,
      'Shear Force Diagram (SFD)',
      'kN',
      samplePts.map((p) => ({ px: p.x, py: p.shear_factored_kn })),
      '#0891B2'
    );
    y += diagH + 8;
    drawDiagramBox(
      doc,
      42,
      y,
      pageW,
      diagH,
      'Bending Moment Diagram (BMD — Positive Sagging)',
      'kNm',
      samplePts.map((p) => ({ px: p.x, py: p.moment_factored_knm })),
      '#2563EB',
      true
    );

    // Page 2: Deflection, Design, Development Length & Cross-Section Drawing
    doc.addPage();
    y = 42;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('4. Deflection Analysis (IS 456 Cl. 23.2 & Annex C)', 42, y);
    y += 18;
    drawDiagramBox(
      doc,
      42,
      y,
      pageW,
      112,
      'Long-Term Deflection Profile',
      'mm',
      samplePts.map((p) => ({ px: p.x, py: p.deflection_long_term_mm })),
      '#4F46E5',
      true
    );
    y += 122;
    const deflText = `Immediate: ${defl.immediate_total_mm} mm  |  Creep: ${defl.creep_deflection_mm} mm  |  Shrinkage: ${defl.shrinkage_deflection_mm} mm  |  Total Long-Term: ${defl.long_term_total_mm} mm (Permissible L/250 = ${defl.permissible_total_mm} mm)  |  L/d = ${defl.span_to_depth_actual} ≤ ${defl.span_to_depth_allowable}`;
    doc.font('Helvetica').fontSize(8.2).fillColor('#334155').text(deflText, 42, y, { width: pageW });
    y += 28;

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('5. RCC Flexural, Shear & Detailing Summary', 42, y);
    y += 18;
    const desRows: Array<[string, string, string, string]> = [
      ['Neutral Axis (xu / xu,max)', `${flex.sagging.xu_mm} / ${flex.sagging.xu_max_mm} mm`, 'Mu,lim / Mu,cap', `${flex.mu_lim_knm} / ${flex.moment_capacity_knm} kNm`],
      ['Section Classification', flex.sagging.classification, 'Behavior', flex.sagging.neutral_axis_case.slice(0, 32)],
      ['Bottom Steel Req / Prov', `${flex.governing_bottom_ast_req_mm2} / ${reinf.bottom_bars.area_provided_mm2} mm²`, 'Bottom Bars', reinf.bottom_bars.label],
      ['Top Steel Req / Prov', `${Math.max(flex.governing_top_ast_req_mm2, flex.governing_top_asc_req_mm2)} / ${reinf.top_bars.area_provided_mm2} mm²`, 'Top Bars', reinf.top_bars.label],
      ['Shear Stress τv / τc / τc,max', `${sh.tau_v_mpa} / ${sh.tau_c_mpa} / ${sh.tau_c_max_mpa} MPa`, 'Shear Stirrups', `${sh.stirrup_legs}L-φ${sh.stirrup_dia_mm} @ ${sh.sv_provided_support_mm} mm c/c`],
      ['Steel % (pt, bottom)', `${reinf.pt_bottom_pct}%`, 'Clear Bar Spacing', `${reinf.bottom_bars.clear_spacing_mm} mm (min ${reinf.bottom_bars.min_required_spacing_mm} mm)`],
    ];
    for (const [k1, v1, k2, v2] of desRows) {
      doc.rect(42, y, pageW, 19).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7.8).text(k1, 48, y + 6, { width: 108 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.2).text(v1, 158, y + 6, { width: 132 });
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7.8).text(k2, 298, y + 6, { width: 96 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8.2).text(v2, 396, y + 6, { width: 152 });
      y += 19;
    }

    // Development length table
    y += 14;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('6. Development Length & Anchorage Verification (Cl. 26.2)', 42, y);
    y += 18;
    doc.rect(42, y, pageW, 17).fill('#0B1528');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5);
    doc.text('Check Location', 48, y + 5, { width: 170 });
    doc.text('Bar / σs', 220, y + 5, { width: 65 });
    doc.text('τbd', 288, y + 5, { width: 42 });
    doc.text('Ld Req', 332, y + 5, { width: 52 });
    doc.text('Provided', 388, y + 5, { width: 55 });
    doc.text('Util', 446, y + 5, { width: 38 });
    doc.text('Status', 486, y + 5, { width: 62 });
    y += 17;

    for (const c of dev.checks) {
      doc.rect(42, y, pageW, 18).fillAndStroke('#FFFFFF', '#E2E8F0');
      doc.fillColor('#0F172A').font('Helvetica').fontSize(7.5).text(c.label, 48, y + 5, { width: 168 });
      doc.text(`φ${c.bar_dia_mm} / ${c.steel_stress_mpa}`, 220, y + 5, { width: 65 });
      doc.text(`${c.tau_bd_mpa}`, 288, y + 5, { width: 42 });
      doc.text(`${c.ld_required_mm} mm`, 332, y + 5, { width: 52 });
      doc.text(`${c.anchorage_provided_mm} mm`, 388, y + 5, { width: 55 });
      doc.text(`${c.utilization_pct}%`, 446, y + 5, { width: 38 });
      doc.fillColor(statusColor(c.status)).font('Helvetica-Bold').text(c.status, 486, y + 5, { width: 62 });
      y += 18;
    }

    // Cross section drawing
    y += 18;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('7. Cross-Section & Reinforcement Drawing', 42, y);
    drawCrossSectionPDF(doc, 42 + pageW / 2, y + 32, pageW * 0.75, 170, result);

    // Page 3: Safety Verification Matrix & Code References
    doc.addPage();
    y = 42;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('8. Final Safety Verification Matrix', 42, y);
    y += 18;
    doc.rect(42, y, pageW, 18).fill('#0B1528');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5);
    doc.text('Category', 48, y + 5, { width: 65 });
    doc.text('Design Check', 116, y + 5, { width: 150 });
    doc.text('Demand', 270, y + 5, { width: 85 });
    doc.text('Capacity', 358, y + 5, { width: 85 });
    doc.text('Util.', 446, y + 5, { width: 38 });
    doc.text('Result', 486, y + 5, { width: 62 });
    y += 18;
    for (const s of result.safety_checks) {
      doc.rect(42, y, pageW, 20).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.fillColor('#334155').font('Helvetica-Bold').fontSize(7.5).text(s.category, 48, y + 6, { width: 65 });
      doc.fillColor('#0F172A').font('Helvetica').fontSize(7.5).text(s.check, 116, y + 6, { width: 150 });
      doc.text(s.demand, 270, y + 6, { width: 85 });
      doc.text(s.capacity, 358, y + 6, { width: 85 });
      doc.text(s.utilization_pct !== null ? `${s.utilization_pct}%` : '—', 446, y + 6, { width: 38 });
      doc.fillColor(statusColor(s.status)).font('Helvetica-Bold').text(s.status, 486, y + 6, { width: 62 });
      y += 20;
    }

    y += 20;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12).text('9. IS 456:2000 References & Engineering Notes', 42, y);
    y += 16;
    doc.font('Helvetica').fontSize(8.2).fillColor('#334155');
    for (const ref of result.code_references) {
      doc.text(`• ${ref}`, 48, y, { width: pageW - 10 });
      y += 13;
    }
    y += 8;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5).text('Assumptions & Disclaimer', 42, y);
    y += 14;
    doc.font('Helvetica').fontSize(8).fillColor('#475569');
    for (const a of result.assumptions) {
      doc.text(`• ${a}`, 48, y, { width: pageW - 10 });
      y += 13;
    }

    // Add page footers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748B').text(
        `BEAMX – Smart RCC Beam Designer | IS 456:2000 Limit State Report | Page ${i + 1} of ${range.count}`,
        42,
        doc.page.height - 28,
        { width: pageW, align: 'center' }
      );
    }

    doc.end();
  });
}
