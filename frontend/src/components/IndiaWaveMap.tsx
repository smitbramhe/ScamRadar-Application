"use client";

interface RegionPoint {
  state: string;
  lat: number;
  lon: number;
  count: number;
}

function projectIndia(lat: number, lon: number) {
  // India bounding box: lat 6..37, lon 67..98
  const x = ((lon - 67) / 31) * 260 + 20;
  const y = ((37 - lat) / 31) * 280 + 16;
  return { x: Math.max(22, Math.min(278, x)), y: Math.max(20, Math.min(290, y)) };
}

export default function IndiaWaveMap({ regions }: { regions: RegionPoint[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#071022]">
        <svg viewBox="0 0 300 310" className="mx-auto h-64 w-full max-w-[300px]">
          {/* Simplified India silhouette */}
          <path
            d="M115,24 L145,28 L160,55 L178,76 L195,88 L228,108 L260,115 L252,140 L234,148 L220,175 L196,196 L170,224 L154,258 L138,284 L122,256 L108,218 L86,184 L60,152 L48,132 L72,118 L88,92 L98,64 Z"
            fill="#132645"
            stroke="#2c4e7f"
            strokeWidth="1.5"
          />

          {regions.map((r) => {
            const { x, y } = projectIndia(r.lat, r.lon);
            const radius = Math.min(24, 7 + r.count * 3);
            return (
              <g key={r.state}>
                <circle cx={x} cy={y} r={radius} fill="#ef4444" opacity="0.22" />
                <circle cx={x} cy={y} r={4.5} fill="#ef4444" stroke="#fff" strokeWidth="1.2" />
                <text
                  x={x}
                  y={y - radius * 0.45 - 6}
                  fill="#f8fafc"
                  fontSize="9"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {r.state.split(" ")[0]} ({r.count})
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        Shows approximate state/city clusters only — individual user locations are never stored or displayed.
      </p>
    </div>
  );
}
