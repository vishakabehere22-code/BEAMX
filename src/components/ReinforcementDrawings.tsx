import { BeamDesignResult } from '../types/beam.ts';

interface DrawingProps {
  result: BeamDesignResult;
  id?: string;
}

/**
 * Dynamic parametric CAD-style SVG cross-section drawing for
 * Rectangular Beams, T-Beams, and L-Beams (honoring flange direction).
 */
export function CrossSectionSVG({ result, id = 'beamx-cross-section-svg' }: DrawingProps) {
  const sec = result.section;
  const reinf = result.reinforcement;
  if (!sec || !reinf) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-slate-500">
        Enter valid geometry to generate cross-section drawing.
      </div>
    );
  }

  const isT = result.input.beam_type === 't_beam';
  const isL = result.input.beam_type === 'l_beam';
  const isFlanged = isT || isL;
  const bw = sec.web_width_mm;
  const D = sec.overall_depth_mm;
  const bf = isFlanged ? sec.effective_flange_width_mm : bw;
  const Df = isFlanged ? sec.flange_thickness_mm : 0;
  const cover = sec.clear_cover_mm;
  const stirrupDia = reinf.stirrup_dia_mm;
  const xu = result.flexure?.sagging.xu_mm || 0;

  const viewW = 540;
  const viewH = 380;
  const drawW = 300;
  const drawH = 225;
  const scale = Math.min(drawW / Math.max(bf, 100), drawH / Math.max(D, 100));

  const bfPx = bf * scale;
  const bwPx = bw * scale;
  const DPx = D * scale;
  const DfPx = Df * scale;

  const topY = (viewH - DPx) / 2 - 12;
  const centerX = viewW / 2 - 12;

  let flangeX = centerX - bfPx / 2;
  let webX = centerX - bwPx / 2;

  if (isL) {
    if (sec.flange_direction === 'left') {
      flangeX = centerX - bfPx / 2;
      webX = flangeX + bfPx - bwPx;
    } else {
      flangeX = centerX - bfPx / 2;
      webX = flangeX;
    }
  }

  const covPx = Math.max(7, cover * scale);
  const stX = webX + covPx;
  const stY = topY + covPx;
  const stW = Math.max(16, bwPx - 2 * covPx);
  const stH = Math.max(16, DPx - 2 * covPx);

  // Polygon path for concrete section
  const concretePath = isFlanged
    ? `M ${flangeX} ${topY} L ${flangeX + bfPx} ${topY} L ${flangeX + bfPx} ${topY + DfPx} L ${webX + bwPx} ${topY + DfPx} L ${webX + bwPx} ${topY + DPx} L ${webX} ${topY + DPx} L ${webX} ${topY + DfPx} L ${flangeX} ${topY + DfPx} Z`
    : `M ${webX} ${topY} L ${webX + bwPx} ${topY} L ${webX + bwPx} ${topY + DPx} L ${webX} ${topY + DPx} Z`;

  // Bottom bar positions
  const bot = reinf.bottom_bars;
  const botR = Math.max(4, Math.min(9, (bot.bar_dia_mm * scale) / 2 + 1.5));
  const botCoords: Array<{ cx: number; cy: number }> = [];
  const innerL = stX + botR + 3;
  const innerR = stX + stW - botR - 3;
  bot.bars_per_layer.forEach((cnt, layerIdx) => {
    const cy = stY + stH - botR - 3 - layerIdx * (botR * 2 + 6);
    for (let i = 0; i < cnt; i++) {
      const cx = cnt === 1 ? (innerL + innerR) / 2 : innerL + ((innerR - innerL) * i) / (cnt - 1);
      botCoords.push({ cx, cy });
    }
  });

  // Top bar positions
  const top = reinf.top_bars;
  const topR = Math.max(3.5, Math.min(8, (top.bar_dia_mm * scale) / 2 + 1.2));
  const topCoords: Array<{ cx: number; cy: number }> = [];
  const topCnt = top.bars_per_layer[0] || top.bar_count;
  for (let i = 0; i < topCnt; i++) {
    const cx = topCnt === 1 ? (innerL + innerR) / 2 : innerL + ((innerR - innerL) * i) / (topCnt - 1);
    topCoords.push({ cx, cy: stY + topR + 3 });
  }

  const xuY = xu > 0 ? topY + Math.min(DPx - 10, xu * scale) : null;

  return (
    <svg id={id} viewBox={`0 0 ${viewW} ${viewH}`} className="w-full h-auto max-h-[380px] bg-white rounded-lg border border-slate-100">
      <defs>
        <pattern id="concreteHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#CBD5E1" strokeWidth="1" />
        </pattern>
        <marker id="dimArrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 8 4 L 0 7 z" fill="#334155" />
        </marker>
      </defs>

      {/* Subtle grid background */}
      <rect width={viewW} height={viewH} fill="#FAFBFD" />

      {/* Concrete body */}
      <path d={concretePath} fill="#E8EEF6" stroke="#0F172A" strokeWidth="2" />
      <path d={concretePath} fill="url(#concreteHatch)" opacity="0.55" />

      {/* Neutral axis line */}
      {xuY && (
        <g>
          <line
            x1={(isFlanged ? flangeX : webX) - 18}
            y1={xuY}
            x2={(isFlanged ? flangeX + bfPx : webX + bwPx) + 18}
            y2={xuY}
            stroke="#7C3AED"
            strokeWidth="1.2"
            strokeDasharray="6 4"
          />
          <text
            x={(isFlanged ? flangeX : webX) - 22}
            y={xuY + 4}
            textAnchor="end"
            fill="#6D28D9"
            fontSize="10"
            fontFamily="IBM Plex Mono"
            fontWeight="600"
          >
            N.A. ({xu.toFixed(0)})
          </text>
        </g>
      )}

      {/* Stirrup closed loop */}
      <rect x={stX} y={stY} width={stW} height={stH} rx="6" fill="none" stroke="#0891B2" strokeWidth="2.4" />
      {/* 135 deg seismic hook detail at top-right */}
      <line x1={stX + stW - 5} y1={stY + 4} x2={stX + stW - 14} y2={stY + 13} stroke="#0891B2" strokeWidth="2" />
      <line x1={stX + stW - 2} y1={stY + 7} x2={stX + stW - 11} y2={stY + 16} stroke="#0891B2" strokeWidth="2" />

      {/* Top bars */}
      {topCoords.map((b, i) => (
        <circle key={`top-${i}`} cx={b.cx} cy={b.cy} r={topR} fill="#DC2626" stroke="#FFFFFF" strokeWidth="1" />
      ))}

      {/* Bottom bars */}
      {botCoords.map((b, i) => (
        <circle key={`bot-${i}`} cx={b.cx} cy={b.cy} r={botR} fill="#2563EB" stroke="#FFFFFF" strokeWidth="1" />
      ))}

      {/* Dimension: Effective flange width bf (if T/L) */}
      {isFlanged && (
        <g>
          <line x1={flangeX} y1={topY - 20} x2={flangeX + bfPx} y2={topY - 20} stroke="#334155" strokeWidth="1" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
          <line x1={flangeX} y1={topY - 26} x2={flangeX} y2={topY - 4} stroke="#94A3B8" strokeWidth="0.8" />
          <line x1={flangeX + bfPx} y1={topY - 26} x2={flangeX + bfPx} y2={topY - 4} stroke="#94A3B8" strokeWidth="0.8" />
          <text x={flangeX + bfPx / 2} y={topY - 26} textAnchor="middle" fill="#0F172A" fontSize="11" fontFamily="IBM Plex Mono" fontWeight="600">
            bf = {bf.toFixed(0)} mm
          </text>

          {/* Df dimension */}
          <line x1={flangeX + bfPx + 14} y1={topY} x2={flangeX + bfPx + 14} y2={topY + DfPx} stroke="#334155" strokeWidth="1" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
          <text x={flangeX + bfPx + 20} y={topY + DfPx / 2 + 4} fill="#334155" fontSize="10" fontFamily="IBM Plex Mono">
            Df = {Df}
          </text>
        </g>
      )}

      {/* Dimension: Web width bw */}
      <line x1={webX} y1={topY + DPx + 22} x2={webX + bwPx} y2={topY + DPx + 22} stroke="#334155" strokeWidth="1" markerStart="url(#dimArrow)" markerEnd="url(#dimArrow)" />
      <line x1={webX} y1={topY + DPx + 4} x2={webX} y2={topY + DPx + 28} stroke="#94A3B8" strokeWidth="0.8" />
      <line x1={webX + bwPx} y1={topY + DPx + 4} x2={webX + bwPx} y2={topY + DPx + 28} stroke="#94A3B8" strokeWidth="0.8" />
      <text x={webX + bwPx / 2} y={topY + DPx + 36} textAnchor="middle" fill="#0F172A" fontSize="11" fontFamily="IBM Plex Mono" fontWeight="600">
        bw = {bw} mm
      </text>

      {/* Dimension: Overall depth D */}
      <line
        x1={Math.max(webX + bwPx, isFlanged ? flangeX + bfPx : 0) + 52}
        y1={topY}
        x2={Math.max(webX + bwPx, isFlanged ? flangeX + bfPx : 0) + 52}
        y2={topY + DPx}
        stroke="#334155"
        strokeWidth="1"
        markerStart="url(#dimArrow)"
        markerEnd="url(#dimArrow)"
      />
      <text
        x={Math.max(webX + bwPx, isFlanged ? flangeX + bfPx : 0) + 59}
        y={topY + DPx / 2 + 4}
        fill="#0F172A"
        fontSize="11"
        fontFamily="IBM Plex Mono"
        fontWeight="600"
      >
        D = {D}
      </text>

      {/* Leader Legend at bottom */}
      <g fontSize="10.5" fontFamily="IBM Plex Mono">
        <circle cx={42} cy={viewH - 22} r={4.5} fill="#2563EB" />
        <text x={52} y={viewH - 18} fill="#1E293B">
          Bot: {bot.label}
        </text>

        <circle cx={200} cy={viewH - 22} r={4.5} fill="#DC2626" />
        <text x={210} y={viewH - 18} fill="#1E293B">
          Top: {top.label}
        </text>

        <rect x={346} y={viewH - 27} width={10} height={10} rx="2" fill="none" stroke="#0891B2" strokeWidth="2" />
        <text x={362} y={viewH - 18} fill="#1E293B">
          {reinf.stirrup_legs}L-φ{stirrupDia} @ {reinf.stirrup_spacing_support_mm} c/c
        </text>
      </g>

      {/* Cover note */}
      <text x={16} y={24} fill="#475569" fontSize="10" fontFamily="IBM Plex Mono">
        Cover: {cover} mm · d = {sec.effective_depth_mm.toFixed(1)} mm · {result.input.concrete_grade}/{result.input.steel_grade}
      </text>
    </svg>
  );
}

/**
 * Dynamic parametric longitudinal beam elevation SVG drawing showing:
 * - Actual support widths and support type (SS / Cantilever / Fixed)
 * - Applied UDL and point load arrows
 * - Top & bottom longitudinal bars with 90° bend / 180° hook anchorage
 * - Support vs midspan stirrup density lines
 * - Development length (Ld) callout
 */
export function LongitudinalElevationSVG({ result, id = 'beamx-elevation-svg' }: DrawingProps) {
  const sec = result.section;
  const reinf = result.reinforcement;
  const loads = result.loads;
  const dev = result.development_length;
  if (!sec || !reinf || !loads || !dev) {
    return null;
  }

  const L = sec.effective_span_m;
  const support = result.input.support_condition;
  const cont = result.analysis?.continuous_summary;
  const isCantilever = support === 'cantilever';
  const isFixed = support === 'fixed_ended';
  const isContinuous = support === 'continuous' && Boolean(cont && cont.num_spans >= 2);
  const hookType = result.input.anchorage_hook_type || '90_bend';

  const viewW = 780;
  const viewH = isContinuous ? 286 : 265;
  const supLeftW = isCantilever ? 52 : isContinuous ? 28 : 38;
  const supRightW = isCantilever ? 0 : isContinuous ? 28 : 38;
  const spanLeftX = (isContinuous ? 62 : 90) + supLeftW;
  const spanRightX = viewW - (isContinuous ? 62 : 90) - supRightW;
  const beamW = spanRightX - spanLeftX;
  const beamTopY = 98;
  const beamH = 72;

  // Map station x (m) -> svg px
  const xPx = (xm: number) => spanLeftX + (xm / Math.max(L, 0.1)) * beamW;

  // Stirrup tick positions (denser in end quarter zones of each span)
  const stirrupXs: number[] = [];
  if (isContinuous && cont) {
    for (let s = 0; s < cont.num_spans; s++) {
      const sx0 = xPx(cont.support_positions_m[s]);
      const sx1 = xPx(cont.support_positions_m[s + 1]);
      const q = (sx1 - sx0) * 0.25;
      for (let x = sx0 + 10; x < sx1 - 8; ) {
        stirrupXs.push(x);
        const inEndZone = x < sx0 + q || x > sx1 - q;
        x += inEndZone ? 14 : 24;
      }
    }
  } else {
    const quarter = beamW * 0.25;
    for (let x = spanLeftX + 10; x < spanRightX - 8; ) {
      stirrupXs.push(x);
      const inEndZone = x < spanLeftX + quarter || (!isCantilever && x > spanRightX - quarter);
      x += inEndZone ? 14 : 24;
    }
  }

  const barStartX = spanLeftX - Math.max(12, supLeftW - 12);
  const barEndX = isCantilever ? spanRightX - 10 : spanRightX + Math.max(12, supRightW - 12);
  const topBarY = beamTopY + 14;
  const botBarY = beamTopY + beamH - 14;

  // Scale for UVL trapezoid/triangle heights
  const uvlList = loads.uvl_loads_factored || [];
  const maxUvlW = uvlList.reduce((m, u) => Math.max(m, u.w_start_factored_knm, u.w_end_factored_knm), 0);

  return (
    <svg id={id} viewBox={`0 0 ${viewW} ${viewH}`} className="w-full h-auto bg-white rounded-lg border border-slate-100">
      <defs>
        <marker id="loadArrow" viewBox="0 0 8 8" refX="4" refY="7" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 1 0 L 4 8 L 7 0 z" fill="#475569" />
        </marker>
        <marker id="uvlArrow" viewBox="0 0 8 8" refX="4" refY="7" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 1 0 L 4 8 L 7 0 z" fill="#7C3AED" />
        </marker>
        <marker id="ptLoadArrow" viewBox="0 0 8 8" refX="4" refY="7" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M 0.5 0 L 4 8 L 7.5 0 z" fill="#DC2626" />
        </marker>
        <marker id="elevDim" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 8 4 L 0 7 z" fill="#334155" />
        </marker>
        <pattern id="wallHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#94A3B8" strokeWidth="1" />
        </pattern>
      </defs>

      <rect width={viewW} height={viewH} fill="#FAFBFD" />

      {/* UDL arrows */}
      {loads.service_udl_knm > 0 && (
        <g>
          <line x1={spanLeftX} y1={56} x2={spanRightX} y2={56} stroke="#64748B" strokeWidth="1.2" />
          {Array.from({ length: isContinuous ? 17 : 13 }).map((_, i, arr) => {
            const ax = spanLeftX + (beamW * i) / (arr.length - 1);
            return (
              <line
                key={`udl-${i}`}
                x1={ax}
                y1={56}
                x2={ax}
                y2={beamTopY - 6}
                stroke="#64748B"
                strokeWidth="1"
                markerEnd="url(#loadArrow)"
              />
            );
          })}
          <text x={(spanLeftX + spanRightX) / 2} y={47} textAnchor="middle" fill="#334155" fontSize="10" fontFamily="IBM Plex Mono" fontWeight="600">
            UDL: {loads.factored_udl_knm.toFixed(1)} kN/m (factored) · {loads.service_udl_knm.toFixed(1)} kN/m (service)
          </text>
        </g>
      )}

      {/* UVL (Triangular / Trapezoidal) shaded load shapes */}
      {uvlList.map((u, idx) => {
        const x1 = xPx(u.start_m);
        const x2 = xPx(u.end_m);
        const baseY = beamTopY - 5;
        const maxH = 44;
        const h1 = maxUvlW > 0 ? Math.max(2, (u.w_start_factored_knm / maxUvlW) * maxH) : 0;
        const h2 = maxUvlW > 0 ? Math.max(2, (u.w_end_factored_knm / maxUvlW) * maxH) : 0;
        const arrowCount = Math.max(3, Math.min(9, Math.round((x2 - x1) / 36)));
        return (
          <g key={`uvl-${u.id}-${idx}`}>
            <polygon
              points={`${x1},${baseY} ${x1},${baseY - h1} ${x2},${baseY - h2} ${x2},${baseY}`}
              fill="#7C3AED"
              fillOpacity="0.16"
              stroke="#7C3AED"
              strokeWidth="1.4"
            />
            {Array.from({ length: arrowCount }).map((_, k) => {
              const t = arrowCount === 1 ? 0.5 : k / (arrowCount - 1);
              const ax = x1 + (x2 - x1) * t;
              const ah = h1 + (h2 - h1) * t;
              if (ah < 8) return null;
              return (
                <line
                  key={`uvla-${idx}-${k}`}
                  x1={ax}
                  y1={baseY - ah}
                  x2={ax}
                  y2={baseY - 1}
                  stroke="#7C3AED"
                  strokeWidth="1"
                  markerEnd="url(#uvlArrow)"
                />
              );
            })}
            <text
              x={(x1 + x2) / 2}
              y={baseY - Math.max(h1, h2) - 6}
              textAnchor="middle"
              fill="#6D28D9"
              fontSize="9.5"
              fontFamily="IBM Plex Mono"
              fontWeight="600"
            >
              UVL: {u.w_start_factored_knm.toFixed(1)}→{u.w_end_factored_knm.toFixed(1)} kN/m (fac.)
            </text>
          </g>
        );
      })}

      {/* Point loads */}
      {loads.point_loads_factored.map((pl, idx) => {
        const px = xPx(pl.position_m);
        return (
          <g key={`pl-${pl.id}-${idx}`}>
            <line x1={px} y1={42} x2={px} y2={beamTopY - 4} stroke="#DC2626" strokeWidth="2.2" markerEnd="url(#ptLoadArrow)" />
            <text x={px} y={28} textAnchor="middle" fill="#B91C1C" fontSize="10" fontFamily="IBM Plex Mono" fontWeight="600">
              P={pl.factored_kn} kN
            </text>
          </g>
        );
      })}

      {/* Supports (Columns / Walls) */}
      {isContinuous && cont ? (
        cont.support_positions_m.map((pos, idx) => {
          const sx = xPx(pos);
          const sw = idx === 0 || idx === cont.num_spans ? 28 : 26;
          return (
            <g key={`csup-${idx}`}>
              <rect
                x={sx - sw / 2}
                y={beamTopY + beamH}
                width={sw}
                height={32}
                fill="url(#wallHatch)"
                stroke="#475569"
                strokeWidth="1.2"
              />
              <text
                x={sx}
                y={beamTopY + beamH + 46}
                textAnchor="middle"
                fill="#475569"
                fontSize="9"
                fontFamily="IBM Plex Mono"
              >
                S{idx + 1} ({cont.support_widths_mm[idx] ?? 300})
              </text>
            </g>
          );
        })
      ) : (
        <>
          {(isCantilever || isFixed) ? (
            <rect x={spanLeftX - supLeftW} y={beamTopY - 22} width={supLeftW} height={beamH + 56} fill="url(#wallHatch)" stroke="#475569" strokeWidth="1.4" />
          ) : (
            <rect x={spanLeftX - supLeftW} y={beamTopY + beamH} width={supLeftW + 10} height={34} fill="url(#wallHatch)" stroke="#475569" strokeWidth="1.2" />
          )}
          {!isCantilever && (isFixed ? (
            <rect x={spanRightX} y={beamTopY - 22} width={supRightW} height={beamH + 56} fill="url(#wallHatch)" stroke="#475569" strokeWidth="1.4" />
          ) : (
            <rect x={spanRightX - 10} y={beamTopY + beamH} width={supRightW + 10} height={34} fill="url(#wallHatch)" stroke="#475569" strokeWidth="1.2" />
          ))}
        </>
      )}

      {/* Concrete Beam Elevation */}
      <rect
        x={spanLeftX - (isCantilever || isFixed ? 0 : isContinuous ? 14 : supLeftW)}
        y={beamTopY}
        width={beamW + (isCantilever || isFixed ? 0 : isContinuous ? 28 : supLeftW + supRightW)}
        height={beamH}
        fill="#E8EEF6"
        stroke="#0F172A"
        strokeWidth="1.8"
      />

      {/* Stirrups */}
      {stirrupXs.map((sx, i) => (
        <line key={`st-${i}`} x1={sx} y1={topBarY} x2={sx} y2={botBarY} stroke="#0891B2" strokeWidth="1.3" opacity="0.85" />
      ))}

      {/* Top main/hanger reinforcement bar with anchorage bend */}
      <polyline
        points={`${barStartX},${hookType !== 'none' ? topBarY + 18 : topBarY} ${barStartX},${topBarY} ${barEndX},${topBarY} ${barEndX},${!isCantilever && hookType !== 'none' ? topBarY + 18 : topBarY}`}
        fill="none"
        stroke="#DC2626"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Extra interior hogging bar indicators for continuous beams */}
      {isContinuous && cont &&
        cont.support_positions_m.slice(1, -1).map((pos, idx) => {
          const sx = xPx(pos);
          const halfExt = Math.min(cont.span_lengths_m[idx], cont.span_lengths_m[idx + 1]) * 0.3 * (beamW / L);
          return (
            <line
              key={`hogbar-${idx}`}
              x1={sx - halfExt}
              y1={topBarY + 4.5}
              x2={sx + halfExt}
              y2={topBarY + 4.5}
              stroke="#B91C1C"
              strokeWidth="2.4"
              strokeDasharray="6 2"
            />
          );
        })}

      {/* Bottom main reinforcement bar with anchorage bend/hook */}
      <polyline
        points={`${barStartX},${hookType !== 'none' ? botBarY - 18 : botBarY} ${barStartX},${botBarY} ${barEndX},${botBarY} ${barEndX},${!isCantilever && hookType !== 'none' ? botBarY - 18 : botBarY}`}
        fill="none"
        stroke="#2563EB"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Bar callouts */}
      <g fontSize="10" fontFamily="IBM Plex Mono">
        <text x={spanLeftX + 12} y={beamTopY + 10} fill="#991B1B" fontWeight="600">
          Top: {reinf.top_bars.label}{isContinuous ? ' (Hogging cont.)' : ''}
        </text>
        <text x={spanLeftX + 12} y={beamTopY + beamH - 3} fill="#1D4ED8" fontWeight="600">
          Bot: {reinf.bottom_bars.label}
        </text>
        <text x={spanRightX - 10} y={beamTopY + beamH / 2 + 3} textAnchor="end" fill="#0E7490" fontWeight="600">
          {reinf.stirrup_legs}L-φ{reinf.stirrup_dia_mm} @ {reinf.stirrup_spacing_support_mm} ends / {reinf.stirrup_spacing_midspan_mm} mid
        </text>
      </g>

      {/* Per-span or total effective span dimension lines */}
      {isContinuous && cont ? (
        <>
          {cont.span_lengths_m.map((sl, idx) => {
            const x0 = xPx(cont.support_positions_m[idx]);
            const x1 = xPx(cont.support_positions_m[idx + 1]);
            return (
              <g key={`spdim-${idx}`}>
                <line x1={x0 + 4} y1={beamTopY + beamH + 62} x2={x1 - 4} y2={beamTopY + beamH + 62} stroke="#334155" strokeWidth="1" markerStart="url(#elevDim)" markerEnd="url(#elevDim)" />
                <text x={(x0 + x1) / 2} y={beamTopY + beamH + 76} textAnchor="middle" fill="#0F172A" fontSize="10" fontFamily="IBM Plex Mono" fontWeight="600">
                  L{idx + 1}={sl.toFixed(2)} m
                </text>
              </g>
            );
          })}
          <text x={viewW / 2} y={viewH - 12} textAnchor="middle" fill="#475569" fontSize="10" fontFamily="IBM Plex Mono">
            Total Leff = {L.toFixed(2)} m ({cont.num_spans} spans) · Max Ld = {dev.max_ld_required_mm} mm
          </text>
        </>
      ) : (
        <>
          <line x1={spanLeftX} y1={beamTopY + beamH + 46} x2={spanRightX} y2={beamTopY + beamH + 46} stroke="#334155" strokeWidth="1.1" markerStart="url(#elevDim)" markerEnd="url(#elevDim)" />
          <text x={(spanLeftX + spanRightX) / 2} y={beamTopY + beamH + 62} textAnchor="middle" fill="#0F172A" fontSize="11" fontFamily="IBM Plex Mono" fontWeight="600">
            Leff = {L.toFixed(3)} m (Clear: {result.input.clear_span_m.toFixed(2)} m)
          </text>
          <text x={spanLeftX - supLeftW / 2} y={beamTopY + beamH + 62} textAnchor="middle" fill="#475569" fontSize="9.5" fontFamily="IBM Plex Mono">
            b1={result.input.left_support_width_mm}
          </text>
          {!isCantilever && (
            <text x={spanRightX + supRightW / 2} y={beamTopY + beamH + 62} textAnchor="middle" fill="#475569" fontSize="9.5" fontFamily="IBM Plex Mono">
              b2={result.input.right_support_width_mm}
            </text>
          )}
          <text x={viewW / 2} y={viewH - 8} textAnchor="middle" fill="#475569" fontSize="10" fontFamily="IBM Plex Mono">
            Max Ld Required = {dev.max_ld_required_mm} mm · Hook/Bend: {hookType === '180_hook' ? '180° Hook (16φ)' : hookType === '90_bend' ? '90° Bend (8φ)' : 'Straight'}
          </text>
        </>
      )}
    </svg>
  );
}
