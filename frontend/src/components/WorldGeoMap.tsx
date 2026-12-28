"use client";

interface WorldGeoMapProps {
  country: string;
  region: string;
  city: string;
  latitude: number;
  longitude: number;
  isHighRisk?: boolean;
}

function project(lat: number, lon: number) {
  const x = ((lon + 180) / 360) * 600;
  const y = ((90 - lat) / 180) * 300;
  return { x: Math.max(16, Math.min(584, x)), y: Math.max(16, Math.min(284, y)) };
}

export default function WorldGeoMap({
  country,
  region,
  city,
  latitude,
  longitude,
  isHighRisk = true,
}: WorldGeoMapProps) {
  const { x, y } = project(latitude, longitude);
  const pinColor = isHighRisk ? "#ef4444" : "#10b981";

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#071022]">
        <svg viewBox="0 0 600 300" className="h-52 w-full">
          {/* Subtle lat/lon grid */}
          {[60, 120, 180, 240].map((ly) => (
            <line
              key={ly}
              x1="0"
              y1={ly}
              x2="600"
              y2={ly}
              stroke="rgba(56,189,248,0.08)"
              strokeDasharray="4 4"
            />
          ))}
          {[100, 200, 300, 400, 500].map((lx) => (
            <line
              key={lx}
              x1={lx}
              y1="0"
              x2={lx}
              y2="300"
              stroke="rgba(56,189,248,0.08)"
              strokeDasharray="4 4"
            />
          ))}

          {/* Stylized continent silhouettes */}
          <g fill="#162844" stroke="#25426e" strokeWidth="1">
            {/* North America */}
            <path d="M55,58 L135,45 L178,72 L162,122 L130,145 L108,162 L92,135 L68,108 Z" />
            {/* South America */}
            <path d="M138,168 L182,175 L202,212 L176,262 L152,250 L142,202 Z" />
            {/* Europe */}
            <path d="M270,58 L338,48 L352,88 L318,105 L278,102 Z" />
            {/* Africa */}
            <path d="M272,115 L335,112 L366,158 L342,226 L302,232 L282,178 L266,146 Z" />
            {/* Asia */}
            <path d="M342,46 L488,48 L528,94 L506,136 L448,146 L422,172 L386,156 L354,122 L338,88 Z" />
            {/* India highlight shape */}
            <path d="M402,128 L424,130 L432,156 L416,178 L402,155 Z" fill="#1d3557" />
            {/* Australia */}
            <path d="M472,196 L532,192 L546,232 L498,246 L470,224 Z" />
          </g>

          {/* Pulsing server radar rings */}
          <circle
            cx={x}
            cy={y}
            r="26"
            fill={pinColor}
            opacity="0.16"
          >
            <animate
              attributeName="r"
              values="10;32;10"
              dur="2.4s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="0.32;0.04;0.32"
              dur="2.4s"
              repeatCount="indefinite"
            />
          </circle>
          <circle cx={x} cy={y} r="10" fill={pinColor} opacity="0.32" />
          <circle cx={x} cy={y} r="4.5" fill={pinColor} stroke="#fff" strokeWidth="1.5" />

          {/* Coordinate tag */}
          <g transform={`translate(${Math.min(x + 14, 465)}, ${Math.max(y - 24, 18)})`}>
            <rect
              width="120"
              height="24"
              rx="6"
              fill="rgba(15,23,42,0.9)"
              stroke={pinColor}
              strokeOpacity="0.5"
            />
            <text
              x="60"
              y="15.5"
              fill="#f8fafc"
              fontSize="10"
              fontWeight="600"
              textAnchor="middle"
            >
              {city}, {country}
            </text>
          </g>
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-2">
          <div className="text-[10px] uppercase text-slate-400">Country</div>
          <div className="mt-0.5 font-semibold text-white">{country}</div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-2">
          <div className="text-[10px] uppercase text-slate-400">Region</div>
          <div className="mt-0.5 font-semibold text-white">{region}</div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-2">
          <div className="text-[10px] uppercase text-slate-400">City</div>
          <div className="mt-0.5 font-semibold text-white">{city}</div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-2">
          <div className="text-[10px] uppercase text-slate-400">Latitude</div>
          <div className="mt-0.5 font-mono font-semibold text-cyan-300">
            {latitude.toFixed(4)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-2">
          <div className="text-[10px] uppercase text-slate-400">Longitude</div>
          <div className="mt-0.5 font-mono font-semibold text-cyan-300">
            {longitude.toFixed(4)}
          </div>
        </div>
      </div>
    </div>
  );
}
