"use client";

interface RiskGaugeProps {
  score: number;
  label?: string;
}

export default function RiskGauge({ score, label }: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 84;
  const circumference = Math.PI * radius;
  const progress = (clamped / 100) * circumference;

  const isHigh = clamped >= 70;
  const isMedium = clamped >= 35 && clamped < 70;
  const color = isHigh ? "#ef4444" : isMedium ? "#f59e0b" : "#10b981";
  const statusText =
    label || (isHigh ? "High Risk" : isMedium ? "Suspicious" : "Low Risk");

  // Needle angle: -90deg (0) to +90deg (100)
  const angle = -90 + (clamped / 100) * 180;

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative h-36 w-56">
        <svg viewBox="0 0 220 130" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="riskGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>

          {/* Background track */}
          <path
            d="M 26 110 A 84 84 0 0 1 194 110"
            fill="none"
            stroke="rgba(51,65,85,0.65)"
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* Active arc */}
          <path
            d="M 26 110 A 84 84 0 0 1 194 110"
            fill="none"
            stroke="url(#riskGrad)"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={`${progress} ${circumference}`}
            style={{
              transition: "stroke-dasharray 0.7s ease-out",
              filter: `drop-shadow(0 0 8px ${color}66)`,
            }}
          />

          {/* Pointer tick */}
          <g
            transform={`translate(110, 110) rotate(${angle})`}
            style={{ transition: "transform 0.7s ease-out" }}
          >
            <line
              x1="0"
              y1="-68"
              x2="0"
              y2="-92"
              stroke="#ffffff"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>

          <text
            x="22"
            y="128"
            fill="#64748b"
            fontSize="11"
            textAnchor="middle"
          >
            0
          </text>
          <text
            x="110"
            y="14"
            fill="#64748b"
            fontSize="11"
            textAnchor="middle"
          >
            50
          </text>
          <text
            x="198"
            y="128"
            fill="#64748b"
            fontSize="11"
            textAnchor="middle"
          >
            100
          </text>
        </svg>

        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <span
            className="text-4xl font-extrabold leading-none tracking-tight"
            style={{ color }}
          >
            {clamped}
          </span>
          <span className="mt-1 text-sm font-semibold" style={{ color }}>
            {statusText}
          </span>
          <span className="text-[11px] text-slate-400">Risk Score</span>
        </div>
      </div>
    </div>
  );
}
