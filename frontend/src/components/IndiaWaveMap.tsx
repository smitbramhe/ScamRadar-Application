"use client";

interface RegionPoint {
  state: string;
  lat: number;
  lon: number;
  count: number;
}

// Per-state label offsets (dx, dy, textAnchor) so labels never collide on the India map
const LABEL_OFFSETS: Record<string, [number, number, "start" | "middle" | "end"]> = {
  Delhi: [10, -8, "start"],
  Rajasthan: [-10, -4, "end"],
  Gujarat: [-10, 4, "end"],
  "Madhya Pradesh": [10, -4, "start"],
  "Uttar Pradesh": [10, -6, "start"],
  "West Bengal": [8, -10, "start"],
  Maharashtra: [-10, 12, "end"],
  Telangana: [10, 2, "start"],
  Karnataka: [-10, 12, "end"],
  "Tamil Nadu": [10, 14, "start"],
  "All India": [10, 4, "start"],
};

function projectIndia(lat: number, lon: number) {
  const x = ((lon - 67) / 31) * 260 + 20;
  const y = ((37 - lat) / 31) * 280 + 16;
  return { x: Math.max(22, Math.min(278, x)), y: Math.max(20, Math.min(290, y)) };
}

export default function IndiaWaveMap({ regions }: { regions: RegionPoint[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#071022]">
        <svg viewBox="0 0 340 315" className="mx-auto h-64 w-full max-w-[340px]">
          <g transform="translate(20,0)">
            {/* Clean India outline */}
            <path
              d="M115,24 L145,28 L160,55 L178,76 L195,88 L228,108 L260,115 L252,140 L234,148 L220,175 L196,196 L170,224 L154,258 L138,284 L122,256 L108,218 L86,184 L60,152 L48,132 L72,118 L88,92 L98,64 Z"
              fill="#132645"
              stroke="#2c4e7f"
              strokeWidth="1.5"
            />

            {regions.map((r) => {
              const { x, y } = projectIndia(r.lat, r.lon);
              const radius = Math.min(22, 6 + r.count * 2.5);
              const [dx, dy, anchor] = LABEL_OFFSETS[r.state] || [8, -8, "start"];
              const shortName =
                r.state === "Madhya Pradesh"
                  ? "MP"
                  : r.state === "Uttar Pradesh"
                  ? "UP"
                  : r.state === "West Bengal"
                  ? "WB"
                  : r.state === "Tamil Nadu"
                  ? "TN"
                  : r.state === "Maharashtra"
                  ? "MH"
                  : r.state.split(" ")[0];
              return (
                <g key={r.state}>
                  <circle cx={x} cy={y} r={radius} fill="#ef4444" opacity="0.22" />
                  <circle cx={x} cy={y} r={4.2} fill="#ef4444" stroke="#fff" strokeWidth="1.2" />
                  <text
                    x={x + dx}
                    y={y + dy}
                    fill="#f8fafc"
                    fontSize="9.5"
                    fontWeight="600"
                    textAnchor={anchor}
                  >
                    {shortName} ({r.count})
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        Approximate state/city clusters only — individual locations are never stored.
      </p>
    </div>
  );
}
