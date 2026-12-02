/**
 * "Cofrinho" — the app's piggy-bank mascot (the Duolingo-owl role): it reacts to how
 * the day is going. Pure SVG so it stays crisp and weighs nothing.
 */
export type Mood = "feliz" | "festa" | "preocupado" | "pensativo" | "dormir";

export function Mascot({ mood = "feliz", size = 96, className = "" }: { mood?: Mood; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} aria-hidden>
      {/* shadow */}
      <ellipse cx="60" cy="108" rx="34" ry="5" fill="#1f2a44" opacity="0.1" />
      {/* legs */}
      {[34, 48, 70, 84].map((x) => (
        <rect key={x} x={x - 6} y="88" width="12" height="16" rx="5" fill="#e86a92" />
      ))}
      {/* tail */}
      <path d="M20 66 q-10 -6 -4 -14 q6 -6 8 3" fill="none" stroke="#e86a92" strokeWidth="4" strokeLinecap="round" />
      {/* body */}
      <ellipse cx="60" cy="66" rx="42" ry="33" fill="#ff8fb1" />
      <ellipse cx="60" cy="78" rx="34" ry="18" fill="#e86a92" opacity="0.35" />
      {/* belly shine */}
      <ellipse cx="44" cy="52" rx="12" ry="7" fill="#fff" opacity="0.35" transform="rotate(-20 44 52)" />
      {/* ear */}
      <path d="M70 38 L80 20 L88 42 Z" fill="#e86a92" />
      <path d="M74 38 L80 27 L84 40 Z" fill="#ffc2d4" />
      {/* coin slot */}
      <rect x="46" y="35" width="20" height="5" rx="2.5" fill="#1f2a44" opacity="0.75" />
      {/* snout */}
      <ellipse cx="96" cy="66" rx="12" ry="10" fill="#ffb3c9" stroke="#e86a92" strokeWidth="2.5" />
      <ellipse cx="92.5" cy="66" rx="2" ry="3" fill="#c2456f" />
      <ellipse cx="99.5" cy="66" rx="2" ry="3" fill="#c2456f" />
      {/* cheek */}
      <ellipse cx="80" cy="76" rx="6" ry="3.5" fill="#ff5f8f" opacity="0.45" />

      {/* eye + brows per mood */}
      {mood === "dormir" ? (
        <path d="M70 55 q5 4 10 0" fill="none" stroke="#1f2a44" strokeWidth="3" strokeLinecap="round" />
      ) : mood === "festa" ? (
        <path d="M69 57 q5.5 -7 11 0" fill="none" stroke="#1f2a44" strokeWidth="3.5" strokeLinecap="round" />
      ) : (
        <g>
          <circle cx="75" cy="55" r="7.5" fill="#fff" />
          <circle cx={mood === "pensativo" ? 77 : 76.5} cy={mood === "pensativo" ? 51.5 : 56} r="4" fill="#1f2a44" />
          <circle cx={mood === "pensativo" ? 78.5 : 78} cy={mood === "pensativo" ? 50 : 54.5} r="1.4" fill="#fff" />
        </g>
      )}
      {mood === "preocupado" && <path d="M68 44 l13 3" stroke="#1f2a44" strokeWidth="3" strokeLinecap="round" />}

      {/* mouth */}
      {mood === "preocupado" ? (
        <path d="M80 84 q5 -4 10 0" fill="none" stroke="#1f2a44" strokeWidth="3" strokeLinecap="round" />
      ) : mood === "festa" ? (
        <path d="M78 80 q7 9 14 0 z" fill="#1f2a44" />
      ) : mood !== "dormir" ? (
        <path d="M79 81 q6 5 11 0" fill="none" stroke="#1f2a44" strokeWidth="3" strokeLinecap="round" />
      ) : null}

      {/* extras */}
      {mood === "festa" && (
        <g>
          <circle cx="56" cy="14" r="10" fill="#ffc824" stroke="#d98e00" strokeWidth="2.5" />
          <text x="56" y="18.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#b26b00">
            $
          </text>
          <path d="M30 20 l3 7 M24 30 l7 2 M88 10 l-2 7 M96 18 l-7 3" stroke="#ffb020" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {mood === "preocupado" && <path d="M95 40 q-4 7 0 9 q4 -2 0 -9 z" fill="#7cc4ff" />}
      {mood === "pensativo" && (
        <g fill="#1f2a44" opacity="0.6">
          <circle cx="96" cy="30" r="2.5" />
          <circle cx="104" cy="24" r="3" />
          <circle cx="113" cy="16" r="3.5" />
        </g>
      )}
      {mood === "dormir" && (
        <text x="92" y="36" fontSize="14" fontWeight="900" fill="#3b6fe0">
          z<tspan fontSize="10" dy="-6">z</tspan>
        </text>
      )}
    </svg>
  );
}
