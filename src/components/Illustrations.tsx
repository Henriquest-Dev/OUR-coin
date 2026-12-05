import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/*
 * Flat illustrations for the intro: people with bold indigo clothes, plants, coins and floating
 * shapes, gently moving (arms, leaves, coins). Drawn in SVG so they stay sharp and light.
 */

const C = {
  indigo: "#4335d6",
  indigoDark: "#2b2190",
  skin: "#8d5a3b",
  skin2: "#6b3f27",
  hair: "#1d1530",
  pink: "#ff8fb1",
  yellow: "#ffc845",
  coral: "#ff6b4a",
  leaf: "#2fae6a",
  leafDark: "#1f7f4c",
  lime: "#c4f06a",
  limeDark: "#a6d64a",
  forest: "#12382b",
};

/** a group that sways/rotates around a point, forever */
function Sway({ children, ox, oy, deg = 4, dur = 3, delay = 0 }: { children: ReactNode; ox: number; oy: number; deg?: number; dur?: number; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.g style={{ transformOrigin: `${ox}px ${oy}px`, transformBox: "view-box" }} animate={reduce ? undefined : { rotate: [-deg, deg, -deg] }} transition={{ duration: dur, repeat: Infinity, ease: "easeInOut", delay }}>
      {children}
    </motion.g>
  );
}

/** floats up and down */
function Bob({ children, amp = 6, dur = 3, delay = 0 }: { children: ReactNode; amp?: number; dur?: number; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.g animate={reduce ? undefined : { y: [0, -amp, 0] }} transition={{ duration: dur, repeat: Infinity, ease: "easeInOut", delay }}>
      {children}
    </motion.g>
  );
}

function Plant({ x, y, s = 1, pot = C.coral }: { x: number; y: number; s?: number; pot?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <Sway ox={0} oy={0} deg={3} dur={4}>
        <path d="M0 0 C-30 -20 -34 -60 -18 -78 C-10 -50 -4 -30 0 0Z" fill={C.leafDark} />
        <path d="M0 0 C26 -26 40 -58 26 -84 C14 -56 6 -30 0 0Z" fill={C.leaf} />
        <path d="M0 0 C-6 -40 -2 -80 10 -104 C14 -70 10 -36 0 0Z" fill={C.leaf} />
        <path d="M0 0 C-36 -6 -54 -26 -56 -44 C-34 -34 -16 -20 0 0Z" fill={C.leaf} />
      </Sway>
      <path d="M-20 0 H20 L15 36 H-15Z" fill={pot} />
      <rect x="-23" y="-4" width="46" height="9" rx="3" fill={pot} />
    </g>
  );
}

function Deco({ items }: { items: { k: "dot" | "ring" | "half" | "plus" | "coin" | "squiggle"; x: number; y: number; r?: number; c?: string; d?: number }[] }) {
  return (
    <>
      {items.map((it, i) => (
        <Bob key={i} amp={5 + (i % 3) * 2} dur={3 + (i % 4) * 0.6} delay={i * 0.3}>
          {it.k === "dot" && <circle cx={it.x} cy={it.y} r={it.r ?? 4} fill={it.c ?? C.hair} />}
          {it.k === "ring" && <circle cx={it.x} cy={it.y} r={it.r ?? 12} fill="none" stroke={it.c ?? C.coral} strokeWidth="5" />}
          {it.k === "half" && <path d={`M${it.x - (it.r ?? 14)} ${it.y} A${it.r ?? 14} ${it.r ?? 14} 0 0 1 ${it.x + (it.r ?? 14)} ${it.y}Z`} fill={it.c ?? C.yellow} />}
          {it.k === "plus" && <path d={`M${it.x - 7} ${it.y}H${it.x + 7}M${it.x} ${it.y - 7}V${it.y + 7}`} stroke={it.c ?? C.indigo} strokeWidth="4" strokeLinecap="round" />}
          {it.k === "squiggle" && <path d={`M${it.x} ${it.y} q6 -8 12 0 t12 0 t12 0`} fill="none" stroke={it.c ?? C.indigo} strokeWidth="4" strokeLinecap="round" />}
          {it.k === "coin" && (
            <g>
              <circle cx={it.x} cy={it.y} r={it.r ?? 11} fill={C.limeDark} />
              <circle cx={it.x - 1.5} cy={it.y - 1.5} r={(it.r ?? 11) - 1.5} fill={C.lime} />
              <text x={it.x - 1.5} y={it.y + 2} textAnchor="middle" fontSize={(it.r ?? 11) * 0.7} fontWeight="900" fill={C.forest}>
                MT
              </text>
            </g>
          )}
        </Bob>
      ))}
    </>
  );
}

const svgProps = { viewBox: "0 0 320 320", className: "h-full w-full overflow-visible", "aria-hidden": true } as const;
const limb = (d: string, color: string, w: number) => <path d={d} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />;

/* 1 — sitting on a stack of coins, phone up: "all your money in one place" */
export function ArtWallets() {
  return (
    <svg {...svgProps}>
      <circle cx="172" cy="150" r="118" fill="#fff" opacity=".35" />
      <Deco
        items={[
          { k: "ring", x: 62, y: 70, c: C.coral },
          { k: "dot", x: 270, y: 60 },
          { k: "dot", x: 40, y: 170, r: 3 },
          { k: "half", x: 282, y: 190, c: C.yellow },
          { k: "coin", x: 96, y: 128, r: 13 },
          { k: "coin", x: 250, y: 112, r: 9 },
          { k: "plus", x: 236, y: 40, c: C.indigo },
          { k: "squiggle", x: 30, y: 230, c: C.indigo },
        ]}
      />
      <Plant x={62} y={262} s={0.9} />
      {/* coin stack */}
      <rect x="112" y="224" width="124" height="38" fill={C.limeDark} />
      <ellipse cx="174" cy="262" rx="62" ry="14" fill={C.limeDark} />
      <path d="M112 238 Q174 254 236 238 M112 250 Q174 266 236 250" stroke="#8fc23a" strokeWidth="3" fill="none" />
      <ellipse cx="174" cy="224" rx="62" ry="14" fill={C.lime} />
      <ellipse cx="174" cy="224" rx="44" ry="9" fill="none" stroke={C.limeDark} strokeWidth="3" />
      {/* back leg */}
      {limb("M150 214 L194 216 L196 258", C.indigoDark, 18)}
      <ellipse cx="205" cy="262" rx="13" ry="6" fill={C.hair} />
      {/* front leg */}
      {limb("M146 208 L200 202 L214 248", C.indigo, 21)}
      <ellipse cx="223" cy="254" rx="14" ry="7" fill={C.hair} />
      {/* body */}
      <path d="M130 214 C124 182 128 158 146 146 L172 146 C180 166 178 192 170 214Z" fill={C.pink} />
      {/* resting arm */}
      {limb("M140 158 L134 188 L158 198", C.skin, 10)}
      <path d="M134 150 L142 150 L138 172 L130 170Z" fill={C.pink} />
      <rect x="151" y="132" width="11" height="17" rx="4" fill={C.skin} />
      {/* head */}
      <circle cx="157" cy="117" r="17" fill={C.skin} />
      <path d="M140 120 C136 98 156 88 172 100 C166 100 156 104 151 112 C148 120 147 126 142 129Z" fill={C.hair} />
      <circle cx="142" cy="100" r="10" fill={C.hair} />
      <circle cx="166" cy="116" r="1.8" fill={C.hair} />
      <path d="M163 124 q4 3 7 -1" stroke={C.hair} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* raised arm with phone */}
      <Sway ox={168} oy={154} deg={5} dur={2.6}>
        {limb("M168 154 L190 134 L198 106", C.skin, 10)}
        <path d="M166 150 L176 146 L180 156 L170 162Z" fill={C.pink} />
        <g transform="rotate(10 202 86)">
          <rect x="186" y="60" width="34" height="54" rx="7" fill={C.hair} />
          <rect x="189" y="66" width="28" height="42" rx="4" fill="#fff" />
          <rect x="192" y="70" width="22" height="10" rx="3" fill={C.lime} />
          <rect x="192" y="84" width="16" height="3" rx="1.5" fill={C.indigo} />
          <rect x="192" y="90" width="20" height="3" rx="1.5" fill="#ddd" />
          <rect x="192" y="96" width="12" height="3" rx="1.5" fill="#ddd" />
        </g>
      </Sway>
    </svg>
  );
}

/* 2 — writing a big receipt with a giant pencil: "record in seconds" */
export function ArtRecord() {
  return (
    <svg {...svgProps}>
      <circle cx="160" cy="150" r="118" fill="#fff" opacity=".35" />
      <Deco
        items={[
          { k: "dot", x: 54, y: 60 },
          { k: "ring", x: 280, y: 80, c: C.indigo, r: 10 },
          { k: "half", x: 40, y: 150, c: C.pink },
          { k: "plus", x: 290, y: 200, c: C.coral },
          { k: "coin", x: 70, y: 106, r: 10 },
          { k: "squiggle", x: 230, y: 30, c: C.coral },
        ]}
      />
      {/* receipt */}
      <Bob amp={4} dur={4}>
        <path d="M160 46 H262 V236 l-10 -8 l-10 8 l-10 -8 l-10 8 l-10 -8 l-10 8 l-10 -8 l-10 8 l-10 -8 l-12 8Z" fill="#fff" />
        <text x="174" y="78" fontSize="11" fontWeight="700" fill="#888">
          NOVA DESPESA
        </text>
        <text x="174" y="108" fontSize="26" fontWeight="900" fill={C.hair}>
          150 MT
        </text>
        {[130, 154, 178].map((y, i) => (
          <g key={y}>
            <rect x="174" y={y} width="16" height="16" rx="5" fill={i < 2 ? C.lime : "#eee"} />
            {i < 2 && <path d={`M178 ${y + 8} l3 3 l6 -6`} stroke={C.forest} strokeWidth="2.4" fill="none" strokeLinecap="round" />}
            <rect x="198" y={y + 5} width={[44, 36, 50][i]} height="6" rx="3" fill="#e5e5e5" />
          </g>
        ))}
      </Bob>
      <Plant x={278} y={262} s={0.75} pot={C.indigo} />
      {/* man */}
      {limb("M96 198 L90 262", C.indigoDark, 18)}
      {limb("M112 198 L124 262", C.indigo, 18)}
      <ellipse cx="84" cy="266" rx="14" ry="6" fill={C.hair} />
      <ellipse cx="132" cy="266" rx="14" ry="6" fill={C.hair} />
      <path d="M80 204 C74 168 80 138 98 128 L120 128 C130 150 128 182 124 204Z" fill={C.yellow} />
      {limb("M86 142 L78 192", C.skin2, 10)}
      <rect x="100" y="114" width="11" height="16" rx="4" fill={C.skin2} />
      <circle cx="106" cy="100" r="17" fill={C.skin2} />
      <path d="M89 98 C88 82 104 76 118 84 C122 88 123 94 122 98 C114 92 100 92 89 98Z" fill={C.hair} />
      <circle cx="114" cy="101" r="1.8" fill={C.hair} />
      <path d="M111 108 q4 3 7 -1" stroke={C.hair} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* writing arm + pencil */}
      <motion.g animate={{ x: [0, 4, -2, 3, 0], y: [0, -2, 1, -1, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}>
        {limb("M120 142 L148 152 L166 132", C.skin2, 10)}
        <g transform="rotate(-38 168 128)">
          <rect x="150" y="122" width="74" height="12" rx="3" fill={C.coral} />
          <rect x="216" y="122" width="10" height="12" fill={C.pink} />
          <path d="M150 122 L136 128 L150 134Z" fill="#f2c9a0" />
          <path d="M140 126.5 L136 128 L140 129.5Z" fill={C.hair} />
        </g>
      </motion.g>
    </svg>
  );
}

/* 3 — waving to the assistant: "an assistant that does the maths with you" (the face is drawn on top in HTML) */
export function ArtAssistant() {
  return (
    <svg {...svgProps}>
      <Deco
        items={[
          { k: "dot", x: 40, y: 90 },
          { k: "ring", x: 50, y: 200, c: C.yellow, r: 10 },
          { k: "plus", x: 290, y: 250, c: C.indigo },
          { k: "half", x: 286, y: 40, c: C.pink },
          { k: "squiggle", x: 150, y: 290, c: C.coral },
        ]}
      />
      {/* cushion */}
      <ellipse cx="104" cy="272" rx="62" ry="14" fill={C.yellow} />
      {/* crossed legs */}
      <path d="M58 262 C62 236 104 232 128 248 C140 256 146 266 138 270 C112 262 84 266 58 262Z" fill={C.indigoDark} />
      <path d="M150 262 C146 236 104 232 80 248 C68 256 62 266 70 270 C96 262 124 266 150 262Z" fill={C.indigo} />
      <ellipse cx="62" cy="268" rx="11" ry="6" fill={C.hair} />
      <ellipse cx="148" cy="268" rx="11" ry="6" fill={C.hair} />
      {/* body */}
      <path d="M80 252 C74 214 82 186 98 176 L120 176 C134 196 132 228 128 252Z" fill={C.coral} />
      {limb("M88 192 L82 230 L104 244", C.skin, 10)}
      <rect x="103" y="162" width="11" height="16" rx="4" fill={C.skin} />
      <circle cx="109" cy="146" r="17" fill={C.skin} />
      <path d="M91 150 C86 124 112 116 128 130 C130 140 128 146 126 148 C120 136 104 134 96 146 C95 152 95 158 92 160Z" fill={C.hair} />
      <circle cx="118" cy="146" r="1.8" fill={C.hair} />
      <path d="M115 154 q4 3 7 -1" stroke={C.hair} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* waving arm */}
      <Sway ox={124} oy={186} deg={12} dur={1.2}>
        {limb("M124 186 L150 168 L158 136", C.skin, 10)}
        <circle cx="159" cy="130" r="7" fill={C.skin} />
      </Sway>
      <Plant x={250} y={272} s={0.7} pot={C.indigo} />
    </svg>
  );
}

/* 4 — jumping with the phone, a bell ringing: "reminders that reach WhatsApp" */
export function ArtReminders() {
  return (
    <svg {...svgProps}>
      <circle cx="160" cy="150" r="118" fill="#fff" opacity=".35" />
      <Deco
        items={[
          { k: "dot", x: 280, y: 70 },
          { k: "ring", x: 46, y: 70, c: C.indigo, r: 11 },
          { k: "half", x: 40, y: 220, c: C.yellow },
          { k: "plus", x: 286, y: 230, c: C.coral },
          { k: "squiggle", x: 220, y: 286, c: C.indigo },
        ]}
      />
      {/* bell */}
      <g transform="translate(70 120)">
        <Sway ox={0} oy={-30} deg={14} dur={0.9}>
          <path d="M-24 14 C-24 -14 -16 -28 0 -28 C16 -28 24 -14 24 14 L30 22 H-30Z" fill={C.yellow} />
          <circle cx="0" cy="28" r="6" fill={C.coral} />
          <circle cx="0" cy="-30" r="4" fill={C.yellow} />
        </Sway>
        <path d="M-38 -20 q-8 10 0 20 M38 -20 q8 10 0 20" stroke={C.coral} strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
      <Bob amp={10} dur={1.6}>
        {/* legs in a jump */}
        {limb("M160 214 L134 238 L146 266", C.indigoDark, 17)}
        {limb("M174 214 L206 232 L214 206", C.indigo, 18)}
        <ellipse cx="150" cy="270" rx="13" ry="6" fill={C.hair} />
        <ellipse cx="220" cy="202" rx="13" ry="6" fill={C.hair} transform="rotate(-60 220 202)" />
        {/* body */}
        <path d="M148 220 C142 186 150 160 164 150 L186 150 C196 170 194 198 188 220Z" fill={C.pink} />
        <rect x="168" y="136" width="11" height="16" rx="4" fill={C.skin} />
        <circle cx="174" cy="120" r="17" fill={C.skin} />
        <path d="M157 124 C152 98 178 90 192 104 C186 104 176 106 170 114 C166 120 165 128 160 132Z" fill={C.hair} />
        <path d="M178 98 C190 86 204 92 206 104" stroke={C.hair} strokeWidth="7" fill="none" strokeLinecap="round" />
        <circle cx="183" cy="119" r="1.8" fill={C.hair} />
        <path d="M179 127 q4 4 8 0" stroke={C.hair} strokeWidth="1.8" fill="none" strokeLinecap="round" />
        {/* arms up, phone */}
        {limb("M156 164 L136 140 L140 108", C.skin, 10)}
        {limb("M188 162 L214 140 L222 108", C.skin, 10)}
        <g transform="rotate(8 230 80)">
          <rect x="212" y="52" width="36" height="58" rx="8" fill={C.hair} />
          <rect x="215" y="58" width="30" height="46" rx="5" fill="#fff" />
          <rect x="218" y="64" width="22" height="12" rx="6" fill="#25d366" />
          <rect x="218" y="80" width="18" height="4" rx="2" fill="#ddd" />
          <rect x="218" y="88" width="22" height="4" rx="2" fill="#ddd" />
        </g>
      </Bob>
      {/* shadow */}
      <motion.ellipse cx="176" cy="282" rx="40" ry="6" fill={C.hair} opacity=".12" animate={{ rx: [40, 32, 40] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
      <Plant x={272} y={272} s={0.65} />
    </svg>
  );
}
