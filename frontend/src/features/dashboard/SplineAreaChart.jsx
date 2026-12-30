import { useId, useMemo, useState } from 'react';

/**
 * Menghasilkan string kurva monotone cubic Hermite spline (Fritsch-Carlson)
 * sehingga grafik halus tanpa overshoot/undershoot di bawah nol atau di atas puncak.
 */
function getSplinePath(points, minY = -Infinity, maxY = Infinity) {
  if (!points || points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const n = points.length;
  const dx = [];
  const dy = [];
  const m = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = points[i + 1].x - points[i].x;
    dy[i] = points[i + 1].y - points[i].y;
    m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }

  const tangents = new Array(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }

  // Fritsch-Carlson monotonicity limiter
  for (let i = 0; i < n - 1; i += 1) {
    if (m[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / m[i];
      const beta = tangents[i + 1] / m[i];
      const sumSq = alpha * alpha + beta * beta;
      if (sumSq > 9) {
        const tau = 3 / Math.sqrt(sumSq);
        tangents[i] = tau * alpha * m[i];
        tangents[i + 1] = tau * beta * m[i];
      }
    }
  }

  const clampY = (y) => Math.max(minY, Math.min(maxY, y));
  let d = `M ${points[0].x.toFixed(1)} ${clampY(points[0].y).toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const thirdDx = dx[i] / 3;
    const cp1x = p1.x + thirdDx;
    const cp1y = clampY(p1.y + tangents[i] * thirdDx);
    const cp2x = p2.x - thirdDx;
    const cp2y = clampY(p2.y - tangents[i + 1] * thirdDx);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${clampY(p2.y).toFixed(1)}`;
  }
  return d;
}

function getNiceStep(rawStep) {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
  const power = Math.floor(Math.log10(rawStep));
  const magnitude = 10 ** power;
  const normalized = rawStep / magnitude;
  if (normalized <= 1) return 1 * magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

export function SplineAreaChart({ monthlyTrend = [], period = '30D' }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const uid = useId().replace(/:/g, '');
  const orderGradId = `urdOrderGrad-${uid}`;
  const compGradId = `urdCompGrad-${uid}`;

  // Gunakan data aktual dari backend (tanpa angka fiktif / multiplier sintetis)
  const chartData = useMemo(() => {
    if (!Array.isArray(monthlyTrend) || monthlyTrend.length === 0) {
      return [{ label: 'Saat Ini', orders: 0, completed: 0 }];
    }

    const mapped = monthlyTrend.map((m) => ({
      label: m.month_label || m.label || m.month_key || '-',
      orders: Number(m.order_count ?? m.orders ?? 0),
      completed: Number(m.completed_count ?? m.completedUnits ?? m.completed ?? 0)
    }));

    if (period === '90D' && mapped.length > 3) {
      return mapped.slice(-3);
    }

    return mapped;
  }, [monthlyTrend, period]);

  // Dimensi canvas SVG
  const width = 760;
  const height = 280;
  const paddingLeft = 45;
  const paddingRight = 30;
  const paddingTop = 30;
  const paddingBottom = 40;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;
  const bottomY = height - paddingBottom;

  // Tentukan skala sumbu Y yang genap dan rapi (4 interval rata)
  const { maxVal, yTicks } = useMemo(() => {
    const highest = Math.max(
      ...chartData.map((d) => Math.max(Number(d.orders) || 0, Number(d.completed) || 0)),
      4
    );
    const step = getNiceStep(highest / 4);
    const computedMax = step * 4;
    return {
      maxVal: computedMax,
      yTicks: [0, step, step * 2, step * 3, computedMax]
    };
  }, [chartData]);

  // Key animasi agar animasi masuk diputar ulang halus saat periode atau data berubah
  const dataSignature = useMemo(
    () => `${period}|${chartData.map((d) => `${d.label}:${d.orders}:${d.completed}`).join(',')}`,
    [period, chartData]
  );

  // Kalkulasi koordinat titik (points) — stabil tanpa re-render per frame
  const { orderPoints, completedPoints } = useMemo(() => {
    const len = chartData.length;
    const stepX = len > 1 ? chartWidth / (len - 1) : chartWidth / 2;

    const ordPts = chartData.map((d, i) => {
      const x = paddingLeft + (len > 1 ? i * stepX : chartWidth / 2);
      const y = bottomY - (d.orders / maxVal) * chartHeight;
      return { x, y, data: d };
    });

    const compPts = chartData.map((d, i) => {
      const x = paddingLeft + (len > 1 ? i * stepX : chartWidth / 2);
      const y = bottomY - (d.completed / maxVal) * chartHeight;
      return { x, y, data: d };
    });

    return { orderPoints: ordPts, completedPoints: compPts };
  }, [chartData, chartWidth, chartHeight, bottomY, maxVal, paddingLeft]);

  // Path SVG kurva monotone spline (terkunci dalam batas [paddingTop, bottomY])
  const orderSpline = useMemo(
    () => getSplinePath(orderPoints, paddingTop, bottomY),
    [orderPoints, paddingTop, bottomY]
  );
  const completedSpline = useMemo(
    () => getSplinePath(completedPoints, paddingTop, bottomY),
    [completedPoints, paddingTop, bottomY]
  );

  // Path area fill di bawah kurva spline
  const orderArea = useMemo(() => {
    if (!orderPoints.length) return '';
    const first = orderPoints[0];
    const last = orderPoints[orderPoints.length - 1];
    return `${orderSpline} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;
  }, [orderSpline, orderPoints, bottomY]);

  const completedArea = useMemo(() => {
    if (!completedPoints.length) return '';
    const first = completedPoints[0];
    const last = completedPoints[completedPoints.length - 1];
    return `${completedSpline} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;
  }, [completedSpline, completedPoints, bottomY]);

  // Titik aktif yang di-hover (terakhir sebagai fallback transform awal agar tidak melompat dari 0,0)
  const isHovering = hoverIndex !== null && Boolean(orderPoints[hoverIndex]);
  const activeOrderPoint = isHovering ? orderPoints[hoverIndex] : orderPoints[0] || { x: paddingLeft, y: bottomY };
  const activeCompletedPoint = isHovering
    ? completedPoints[hoverIndex]
    : completedPoints[0] || { x: paddingLeft, y: bottomY };

  const tooltipLeftPct = Math.min(86, Math.max(14, (activeOrderPoint.x / width) * 100));
  const tooltipTopPct = Math.max(15, (Math.min(activeOrderPoint.y, activeCompletedPoint.y) / height) * 100 - 30);

  return (
    <div className="relative w-full select-none urd-spline-root">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        onMouseLeave={() => setHoverIndex(null)}
      >
        <defs>
          {/* Gradient untuk kurva order (Merah Marun URD) */}
          <linearGradient id={orderGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C81E1E" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#C81E1E" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#C81E1E" stopOpacity="0.00" />
          </linearGradient>

          {/* Gradient untuk kurva selesai (Hijau Emerald) */}
          <linearGradient id={compGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
            <stop offset="60%" stopColor="#10B981" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.00" />
          </linearGradient>
        </defs>

        {/* 1. Grid Horizontal & Label Sumbu Y */}
        {yTicks.map((tickVal, tIdx) => {
          const y = bottomY - (tickVal / maxVal) * chartHeight;
          return (
            <g key={`ytick-${tIdx}-${tickVal}`} className="text-slate-400 dark:text-slate-600">
              <line
                x1={paddingLeft}
                y1={y}
                x2={width - paddingRight}
                y2={y}
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="4 4"
                className="opacity-40 dark:opacity-25"
              />
              <text
                x={paddingLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="text-[11px] font-mono fill-slate-400 dark:fill-slate-500 font-semibold"
              >
                {tickVal}
              </text>
            </g>
          );
        })}

        {/* Layer animasi GPU CSS — di-remount halus hanya saat data/periode berubah */}
        <g key={dataSignature}>
          {/* 2. Area Fill Kurva Spline */}
          <path d={orderArea} fill={`url(#${orderGradId})`} className="urd-spline-area" />
          <path
            d={completedArea}
            fill={`url(#${compGradId})`}
            className="urd-spline-area urd-spline-area-delay"
          />

          {/* 3. Soft glow underlay ringan (pengganti feDropShadow berat) */}
          <path
            d={completedSpline}
            pathLength="1"
            fill="none"
            stroke="#10B981"
            strokeWidth="7"
            strokeOpacity="0.12"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="urd-spline-line urd-spline-line-comp"
          />
          <path
            d={orderSpline}
            pathLength="1"
            fill="none"
            stroke="#C81E1E"
            strokeWidth="8"
            strokeOpacity="0.14"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="urd-spline-line"
          />

          {/* 4. Garis Kurva Spline Utama (pathLength draw-in mulus 60/120fps) */}
          <path
            d={completedSpline}
            pathLength="1"
            fill="none"
            stroke="#10B981"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="urd-spline-line urd-spline-line-comp"
          />
          <path
            d={orderSpline}
            pathLength="1"
            fill="none"
            stroke="#C81E1E"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="urd-spline-line"
          />

          {/* 5. Indikator Garis & Halo Meluncur Halus (Selalu Mounted, Tidak Teleport) */}
          <g style={{ opacity: isHovering ? 1 : 0, transition: 'opacity 180ms ease' }}>
            <line
              x1={0}
              y1={paddingTop}
              x2={0}
              y2={bottomY}
              stroke="#94A3B8"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              className="urd-spline-guide"
              style={{ transform: `translateX(${activeOrderPoint.x}px)` }}
            />
            <g
              className="urd-spline-halo"
              style={{ transform: `translate(${activeCompletedPoint.x}px, ${activeCompletedPoint.y}px)` }}
            >
              <circle cx={0} cy={0} r={10} fill="#10B981" fillOpacity="0.22" className={isHovering ? 'urd-spline-ring' : ''} />
            </g>
            <g
              className="urd-spline-halo"
              style={{ transform: `translate(${activeOrderPoint.x}px, ${activeOrderPoint.y}px)` }}
            >
              <circle cx={0} cy={0} r={11} fill="#C81E1E" fillOpacity="0.22" className={isHovering ? 'urd-spline-ring' : ''} />
            </g>
          </g>

          {/* 6. Titik Data dengan Staggered Spring Entrance & Smooth Hover Scale */}
          {orderPoints.map((pt, i) => {
            const ratio = orderPoints.length > 1 ? i / (orderPoints.length - 1) : 0;
            const delayMs = Math.round(180 + ratio * 500);
            const active = hoverIndex === i;
            const dimmed = isHovering && !active;

            return (
              <g key={`dots-${i}`}>
                {/* Titik Selesai */}
                <g
                  className="urd-spline-dot-enter"
                  style={{ animationDelay: `${delayMs + 50}ms` }}
                >
                  <circle
                    cx={completedPoints[i].x}
                    cy={completedPoints[i].y}
                    r={3.6}
                    fill="#10B981"
                    stroke="#ffffff"
                    strokeWidth="2"
                    className={`urd-spline-dot ${active ? 'urd-spline-dot-active' : ''} ${dimmed ? 'urd-spline-dot-dim' : ''}`}
                  />
                </g>

                {/* Titik Order */}
                <g
                  className="urd-spline-dot-enter"
                  style={{ animationDelay: `${delayMs}ms` }}
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={4.2}
                    fill="#C81E1E"
                    stroke="#ffffff"
                    strokeWidth="2.2"
                    className={`urd-spline-dot ${active ? 'urd-spline-dot-active' : ''} ${dimmed ? 'urd-spline-dot-dim' : ''}`}
                  />
                </g>
              </g>
            );
          })}
        </g>

        {/* 7. Label Sumbu X */}
        {chartData.map((d, i) => {
          const x = orderPoints[i].x;
          const isSelected = hoverIndex === i;
          return (
            <text
              key={`${d.label}-${i}`}
              x={x}
              y={height - 12}
              textAnchor="middle"
              className={`text-[11px] font-semibold transition-colors duration-200 ${
                isSelected
                  ? 'fill-[#C81E1E] dark:fill-rose-400 font-bold'
                  : 'fill-slate-500 dark:fill-slate-400'
              }`}
            >
              {d.label}
            </text>
          );
        })}

        {/* 8. Zona Transparan Pendeteksi Gerakan Mouse (Interactive Hitbox) */}
        {chartData.map((d, i) => {
          const stepX = chartData.length > 1 ? chartWidth / (chartData.length - 1) : chartWidth;
          const leftBound = i === 0 ? paddingLeft : orderPoints[i].x - stepX / 2;
          const hitWidth = i === 0 || i === chartData.length - 1 ? stepX / 2 + 10 : stepX;

          return (
            <rect
              key={`hit-${i}`}
              x={leftBound}
              y={paddingTop}
              width={hitWidth}
              height={chartHeight + 15}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIndex(i)}
              onTouchStart={() => setHoverIndex(i)}
              onClick={() => setHoverIndex(hoverIndex === i ? null : i)}
            />
          );
        })}
      </svg>

      {/* Floating Tooltip HTML Meluncur Halus Saat Hover */}
      {isHovering && chartData[hoverIndex] && (
        <div
          style={{
            left: `${tooltipLeftPct}%`,
            top: `${tooltipTopPct}%`,
            transition:
              'left 240ms cubic-bezier(0.22, 1, 0.36, 1), top 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
          }}
          className="absolute pointer-events-none -translate-x-1/2 -translate-y-full z-20"
        >
          <div className="bg-slate-900/95 dark:bg-slate-800/95 text-white text-xs rounded-xl py-2 px-3.5 shadow-xl border border-slate-700/80 backdrop-blur-xs min-w-[170px] space-y-1.5">
            <div className="flex items-center justify-between border-b border-slate-700/70 pb-1">
              <span className="font-bold text-[11px] text-slate-300">
                Periode: {chartData[hoverIndex].label}
              </span>
              <span className="text-[10px] text-emerald-400 font-mono font-bold">
                {Math.round((chartData[hoverIndex].completed / Math.max(1, chartData[hoverIndex].orders)) * 100)}% Selesai
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="h-2 w-2 rounded-full bg-[#C81E1E]" />
                <span>Total Booking:</span>
              </span>
              <span className="font-mono font-bold text-white">
                {chartData[hoverIndex].orders} Booking
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                <span>Riksa Selesai:</span>
              </span>
              <span className="font-mono font-bold text-white">
                {chartData[hoverIndex].completed} Unit
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Animasi GPU CSS halus (tanpa re-render React per frame) */}
      <style>{`
        @keyframes urdSplineDraw {
          from {
            stroke-dashoffset: 1;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
        @keyframes urdSplineAreaIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes urdSplineDotPop {
          0% {
            opacity: 0;
            transform: scale(0);
          }
          65% {
            opacity: 1;
            transform: scale(1.16);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }
        @keyframes urdSplineHaloBreath {
          0%, 100% {
            transform: scale(1);
            opacity: 0.9;
          }
          50% {
            transform: scale(1.24);
            opacity: 0.55;
          }
        }

        .urd-spline-line {
          stroke-dasharray: 1;
          stroke-dashoffset: 1;
          animation: urdSplineDraw 900ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .urd-spline-line-comp {
          animation-delay: 90ms;
        }
        .urd-spline-area {
          opacity: 0;
          transform-origin: bottom center;
          animation: urdSplineAreaIn 750ms cubic-bezier(0.22, 1, 0.36, 1) 120ms forwards;
        }
        .urd-spline-area-delay {
          animation-delay: 190ms;
        }
        .urd-spline-dot-enter {
          opacity: 0;
          transform-box: fill-box;
          transform-origin: center;
          animation: urdSplineDotPop 440ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }
        .urd-spline-dot {
          transform-box: fill-box;
          transform-origin: center;
          transform: scale(1);
          opacity: 1;
          transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 200ms ease;
          will-change: transform;
        }
        .urd-spline-dot-active {
          transform: scale(1.45);
          opacity: 1;
        }
        .urd-spline-dot-dim {
          opacity: 0.52;
        }
        .urd-spline-guide {
          transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
          opacity: 0.72;
        }
        .urd-spline-halo {
          transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .urd-spline-ring {
          transform-box: fill-box;
          transform-origin: center;
          animation: urdSplineHaloBreath 1.8s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .urd-spline-line,
          .urd-spline-area,
          .urd-spline-dot-enter,
          .urd-spline-ring {
            animation: none !important;
            opacity: 1 !important;
            stroke-dashoffset: 0 !important;
            transform: none !important;
          }
          .urd-spline-dot,
          .urd-spline-guide,
          .urd-spline-halo {
            transition: none !important;
          }
        }
      `}</style>
    </div>
  );
}
