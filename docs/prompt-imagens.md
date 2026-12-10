# OurCoin — prompts para gerar as imagens (onboarding + assistente)

## Como usar (lê primeiro)

- **Cada bloco `PROMPT` é uma imagem.** Copia um bloco de cada vez para o gerador de imagens.
- Os prompts estão em inglês porque os geradores seguem melhor o inglês. Os textos que aparecem na app continuam em português e são escritos por mim no código, por isso **nenhuma imagem pode ter texto**.
- **Faz primeiro as duas "folhas de modelo"**: `OB-00` (personagens) e `AI-00` (assistente).
  - Depois, em cada prompt seguinte, **anexa a folha de modelo como imagem de referência**, para as personagens saírem sempre iguais.
- **Fundo:** tem de ser transparente (PNG com alfa).
  - Se o gerador não fizer transparência, o prompt pede um **magenta puro #FF00FF** liso. Eu recorto esse fundo.
  - Não uses verde: as folhas e a moeda são verdes.
- **Animação:** cada animação é uma grelha de quadros.
  - **24 quadros** (grelha 6 × 4) tocados a **12 fps** = 2 segundos em loop.
  - **12 quadros** (grelha 4 × 3) a 12 fps = 1 segundo em loop.
  - A ordem dos quadros é da esquerda para a direita e de cima para baixo.
  - O último quadro tem de ligar ao primeiro sem salto.
- **Tamanhos:**
  - célula de 512 × 512 px;
  - folha de 24 quadros: 3072 × 2048 px;
  - folha de 12 quadros: 2048 × 1536 px;
  - folha de peças 4 × 4: 2048 × 2048 px.
  - Se o gerador não deixar estes tamanhos, usa a mesma proporção. Eu ajusto.
- **Quando me enviares:** dá a cada ficheiro o código do prompt (ex.: `OB-1A.png`, `AI-M2.png`). Eu corto a grelha, tiro o fundo, alinho os quadros e monto a animação no site.

---

## ESTILO GLOBAL (já está repetido dentro de cada prompt; fica aqui só para consulta)

Flat vector illustration, modern fintech onboarding style.
- **Formas:** clean geometric shapes, no outlines (or very thin same-colour outlines), soft rounded forms, subtle flat shading with one darker tone per colour (no gradients, no textures, no noise).
- **Personagens:** friendly Mozambican adults with warm brown skin tones and natural black hair. Slightly stylised proportions: long legs, small hands, simple faces with dot eyes and a small smile.
- **Paleta (usar só estas cores):**
  - índigo #4335D6 e índigo escuro #2B2190 (roupa);
  - rosa #FF8FB1 e amarelo #FFC845;
  - coral #FF6B4A;
  - verde folha #2FAE6A e verde escuro #1F7F4C;
  - lima #C4F06A e lima escuro #A6D64A;
  - verde floresta #12382B (cor da marca);
  - pele #8D5A3B e #6B3F27;
  - cabelo #1D1530;
  - branco #FFFFFF.
- **Proibido:** texto, letras, números, logótipos de marcas reais, marcas de água, molduras, linhas de grelha, sombras projetadas no chão fora da personagem, cenário de fundo.

---

# PARTE 1 — ONBOARDING

O onboarding tem 4 ecrãs com fundos pastel lisos, que eu faço no código: rosa, pêssego, lilás e verde-claro. As imagens são só as personagens e os objetos, recortados.

### OB-00 — Folha de modelo das personagens (estática, faz primeiro)

```
PROMPT OB-00
Character model sheet, flat vector illustration, modern fintech onboarding style, clean geometric shapes, no outlines, flat shading with one darker tone per colour, no gradients. Four friendly Mozambican adult characters, each shown in three views (front, three-quarter, side) standing in a neutral pose, arranged in a 4 rows × 3 columns grid, every character fully inside its cell with generous margin, all at the same scale, feet on the same baseline in each row.
Character 1 "Ana": young woman, warm brown skin #8D5A3B, black hair in a high round bun #1D1530, pink top #FF8FB1, indigo wide trousers #4335D6, dark sneakers #1D1530.
Character 2 "Tomás": young man, deeper brown skin #6B3F27, short black hair, yellow t-shirt #FFC845, indigo trousers #4335D6, dark shoes.
Character 3 "Lúcia": woman, warm brown skin #8D5A3B, shoulder-length black curly hair, coral top #FF6B4A, dark indigo trousers #2B2190.
Character 4 "Hélder": man, brown skin #6B3F27, short hair with small beard, pink shirt #FF8FB1, indigo trousers #4335D6.
Simple faces: dot eyes, small smile, no nose or a tiny nose curve. Small hands. Slightly elongated legs.
Palette only: #4335D6 #2B2190 #FF8FB1 #FFC845 #FF6B4A #2FAE6A #1F7F4C #C4F06A #A6D64A #12382B #8D5A3B #6B3F27 #1D1530 #FFFFFF.
Transparent background (PNG with alpha). If transparency is not possible, use a perfectly flat pure magenta #FF00FF background with no gradient. No text, no labels, no numbers, no grid lines, no borders, no shadows on the ground, no scenery.
Size 1536 × 2048 px.
```

---

## Ecrã 1 — "O teu dinheiro, todo num só lugar"

### OB-1A — Ana sentada numa pilha de moedas, a levantar o telemóvel (24 quadros)

```
PROMPT OB-1A
Sprite sheet animation, 24 frames in a 6 columns × 4 rows grid, each cell exactly 512 × 512 px, total 3072 × 2048 px. Frames read left to right, top to bottom. Seamless loop: frame 24 flows into frame 1.
Flat vector illustration, modern fintech onboarding style, clean geometric shapes, no outlines, flat shading with one darker tone per colour, no gradients. Use the attached character model sheet: character "Ana" (warm brown skin #8D5A3B, black hair bun, pink top #FF8FB1, indigo trousers #4335D6).
Scene: Ana sits relaxed on top of a short stack of 4 big lime-green coins (#C4F06A top face, #A6D64A sides, embossed ring on top, no symbols), legs crossed and hanging to the right. One hand rests on her knee, the other holds a dark smartphone up near her face, looking at it and smiling.
Animation:
- frames 1–6: she slowly raises the phone a little higher and tilts her head towards it;
- frames 7–12: she looks at the screen, a small happy nod, and her free foot swings forward;
- frames 13–18: she lowers the phone slightly and turns her face to the viewer with a bigger smile, blink on frame 15;
- frames 19–24: she settles back to the starting pose, the foot swings back.
Gentle breathing (torso rises 2–3 px) throughout.
The coin stack does not move. Same camera, same scale, same position in every cell. The bottom of the coin stack sits at the same pixel row (88% of cell height) in every frame, horizontally centred, with at least 8% empty margin on all sides.
Phone screen is plain white with one lime rectangle and two grey lines, no text, no logos.
Palette only: #4335D6 #2B2190 #FF8FB1 #FFC845 #FF6B4A #2FAE6A #1F7F4C #C4F06A #A6D64A #12382B #8D5A3B #6B3F27 #1D1530 #FFFFFF.
Transparent background (PNG with alpha); if impossible, perfectly flat pure magenta #FF00FF background. No text, no numbers, no grid lines, no borders, no ground shadow, no scenery.
```

### OB-1B — Moeda a girar (12 quadros)

```
PROMPT OB-1B
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px, left to right, top to bottom, seamless loop.
Flat vector illustration, no outlines, no gradients. A single lime-green coin (#C4F06A face, #A6D64A edge, a slightly darker inner ring, small white shine highlight, no symbols or letters) spinning 360° around its vertical axis: frame 1 facing front (full circle), frame 4 seen edge-on (thin vertical ellipse), frame 7 back face (full circle), frame 10 edge-on again, back to front. The coin also floats up and down by 10 px over the loop. Coin centred in every cell, same size (60% of cell width), same centre point.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no borders, no shadow.
```

### OB-1C — Cartões de carteiras (4 peças estáticas)

```
PROMPT OB-1C
Asset sheet, 4 separate items in a 2 columns × 2 rows grid, each cell 768 × 512 px, total 1536 × 1024 px.
Flat vector illustration, no outlines, no gradients, very soft rounded corners. Four horizontal wallet cards, white (#FFFFFF), each 80% of its cell width, with a subtle darker-tone bottom edge for depth. On the left of each card an EMPTY rounded square placeholder (where a logo will be added later) in a different colour per card:
1) forest green #12382B,
2) red #E60000,
3) orange #F7941D,
4) indigo #4335D6.
To the right of the placeholder, two rounded bars instead of text: a short light grey bar on top and a longer dark #1D1530 bar below.
Cards centred in their cells, same size, straight (not rotated).
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no numbers, no real logos, no grid lines.
```

### OB-1D — Planta a balançar (12 quadros, usada nos 4 ecrãs)

```
PROMPT OB-1D
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px, left to right, top to bottom, seamless loop.
Flat vector illustration, no outlines, no gradients. A potted plant: simple coral pot #FF6B4A with a rim, 5 long pointed leaves in two greens #2FAE6A and #1F7F4C, like a small snake plant/palm. The leaves sway gently in a breeze: leaning left on frames 1–3, centred on 4–6, leaning right on 7–9, back to centre on 10–12; each leaf moves slightly out of sync. The pot never moves: its base sits at the same pixel row (90% of cell height), centred.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no shadow.
```

---

## Ecrã 2 — "Regista em segundos, à tua maneira"

### OB-2A — Tomás a escrever num recibo gigante (24 quadros)

```
PROMPT OB-2A
Sprite sheet animation, 24 frames in a 6 columns × 4 rows grid, each cell 512 × 512 px, total 3072 × 2048 px, left to right, top to bottom, seamless loop.
Flat vector illustration, modern fintech onboarding style, no outlines, flat shading with one darker tone per colour, no gradients. Use the attached model sheet: character "Tomás" (deep brown skin #6B3F27, short black hair, yellow t-shirt #FFC845, indigo trousers #4335D6).
Scene: Tomás stands on the left, three-quarter view facing right, holding a giant pencil (coral body #FF6B4A, pink eraser #FF8FB1, light wood tip, dark graphite point) and writing on a tall white paper receipt standing on the right (zig-zag bottom edge, 3 rows each with a small rounded square checkbox and a grey bar, a bold dark bar at the top instead of a price — NO real text or numbers).
Animation:
- frames 1–8: he writes on the top bar with small quick pencil strokes (hand moves left-right a little);
- frames 9–12: he moves the pencil down and ticks the first checkbox, which becomes lime #C4F06A with a dark check mark;
- frames 13–16: he ticks the second checkbox;
- frames 17–20: he steps back slightly, looks at the viewer and smiles, blink on frame 18;
- frames 21–24: he returns to the writing pose and the checkboxes reset to empty (so it loops).
Feet stay planted at the same pixel row (88% of cell height). Same camera and scale in every frame, at least 8% margin.
Palette only: #4335D6 #2B2190 #FF8FB1 #FFC845 #FF6B4A #2FAE6A #1F7F4C #C4F06A #A6D64A #12382B #8D5A3B #6B3F27 #1D1530 #FFFFFF.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no numbers, no grid lines, no borders, no ground shadow, no scenery.
```

### OB-2B — Balão de voz com microfone a pulsar (12 quadros)

```
PROMPT OB-2B
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px, seamless loop.
Flat vector illustration, no outlines, no gradients. A white rounded speech bubble (pill shape with a small tail at bottom-left), 80% of cell width. Inside, on the left: a coral #FF6B4A microphone icon in a light coral circle. To the right: 5 vertical rounded sound-wave bars in #1D1530 that grow and shrink like someone speaking (different heights each frame, smooth). On frames 1–3 the bubble pops in slightly (scale 0.95 → 1.0), then stays still while the bars animate.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

---

## Ecrã 3 — "Um assistente que faz as contas contigo"

### OB-3A — Lúcia sentada a conversar com o assistente (24 quadros)

```
PROMPT OB-3A
Sprite sheet animation, 24 frames in a 6 columns × 4 rows grid, each cell 512 × 512 px, total 3072 × 2048 px, left to right, top to bottom, seamless loop.
Flat vector illustration, modern fintech onboarding style, no outlines, flat shading, no gradients. Use the attached model sheet: character "Lúcia" (warm brown skin #8D5A3B, curly shoulder-length black hair, coral top #FF6B4A, dark indigo trousers #2B2190).
Scene: Lúcia sits cross-legged on a round yellow floor cushion #FFC845, three-quarter view facing right (towards empty space on the right, where the assistant mascot will be placed separately — leave the right 40% of each cell empty).
Animation:
- frames 1–8: she raises her right hand and waves hello (3 waves), smiling;
- frames 9–14: she lowers the hand and talks, gesturing with an open palm, mouth opening and closing;
- frames 15–20: she listens, nodding twice, eyes half-closed in a happy expression on frame 18;
- frames 21–24: back to the start pose.
The cushion and her legs stay fixed; the cushion bottom sits at the same pixel row (90% of cell height).
Palette only: #4335D6 #2B2190 #FF8FB1 #FFC845 #FF6B4A #2FAE6A #1F7F4C #C4F06A #A6D64A #12382B #8D5A3B #6B3F27 #1D1530 #FFFFFF.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no ground shadow, no scenery.
```

### OB-3B — Balões de conversa a aparecer (12 quadros)

```
PROMPT OB-3B
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px.
Flat vector illustration, no outlines, no gradients. Two chat bubbles appearing one after the other (NO text inside, only rounded grey placeholder bars):
1) frames 1–4: a white bubble with a tail at bottom-left pops in at the top-left of the cell (scale 0 → 1.08 → 1);
2) frames 5–8: a forest-green #12382B bubble with a tail at bottom-right and lime #C4F06A placeholder bars pops in below it, on the right;
3) frames 9–12: both bubbles hold still with a tiny float.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

---

## Ecrã 4 — "Lembretes que chegam ao WhatsApp"

### OB-4A — Hélder a saltar de alegria com o telemóvel (24 quadros)

```
PROMPT OB-4A
Sprite sheet animation, 24 frames in a 6 columns × 4 rows grid, each cell 512 × 512 px, total 3072 × 2048 px, left to right, top to bottom, seamless loop.
Flat vector illustration, modern fintech onboarding style, no outlines, flat shading, no gradients. Use the attached model sheet: character "Hélder" (brown skin #6B3F27, short hair, small beard, pink shirt #FF8FB1, indigo trousers #4335D6).
Scene: Hélder does a happy jump holding a smartphone up in one hand; the phone screen shows a plain green #25D366 rounded notification bar and two grey lines (no logo, no text).
Animation:
- frames 1–4: anticipation, knees bend;
- frames 5–10: he jumps up, legs split in a joyful pose, both arms up, big smile;
- frames 11–14: at the top of the jump he looks at the phone, eyes wide and happy;
- frames 15–20: he comes down and lands softly, knees bend;
- frames 21–24: he stands back up to the start pose.
The landing spot is the same pixel row (90% of cell height) in all frames where he touches the ground. Same scale, centred, at least 8% margin (the highest point of the jump must still fit).
Palette only: #4335D6 #2B2190 #FF8FB1 #FFC845 #FF6B4A #2FAE6A #1F7F4C #C4F06A #A6D64A #12382B #8D5A3B #6B3F27 #1D1530 #FFFFFF #25D366.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no ground shadow, no scenery.
```

### OB-4B — Sino a tocar (12 quadros)

```
PROMPT OB-4B
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px, seamless loop.
Flat vector illustration, no outlines, no gradients. A yellow notification bell #FFC845 (darker yellow shading), coral clapper #FF6B4A, hanging from a small top knob. The bell rings: it swings left and right around the top knob (−15°, 0, +15°, 0 …) with two coral "ring" motion arcs appearing on each side on the strongest swings. The top knob stays at the same point in every cell.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### OB-4C — Aviso no telemóvel a aparecer (12 quadros)

```
PROMPT OB-4C
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px.
Flat vector illustration, no outlines, no gradients. A white rounded notification card (like a phone alert), 85% of cell width: on the left a forest-green #12382B rounded square (empty, the app logo will be added later), on the right two placeholder bars (dark and grey), and below them a small green #25D366 pill-shaped button with a white chat-bubble icon (generic, NOT the WhatsApp logo).
Frames 1–5: the card slides down from above and bounces into place (overshoot then settle). Frames 6–9: the green pill pulses (scale 1 → 1.06 → 1). Frames 10–12: hold still.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no real logos, no grid lines.
```

---

## Peças comuns (decoração e celebração)

### OB-5A — Formas decorativas (16 peças estáticas)

```
PROMPT OB-5A
Asset sheet, 16 separate small decorative shapes in a 4 × 4 grid, each cell 512 × 512 px, total 2048 × 2048 px, each shape centred in its cell and about 40% of the cell size.
Flat vector illustration, no outlines, no gradients. Shapes:
1) solid dark dot #1D1530;
2) coral ring #FF6B4A (thick stroke, hollow);
3) indigo ring #4335D6;
4) yellow half-circle #FFC845;
5) pink half-circle #FF8FB1;
6) indigo plus sign #4335D6 with rounded ends;
7) coral plus sign;
8) indigo wavy squiggle line;
9) coral wavy squiggle line;
10) lime four-point sparkle star #C4F06A;
11) yellow four-point sparkle;
12) small lime coin #C4F06A (no symbols);
13) green leaf #2FAE6A;
14) pink rounded triangle;
15) indigo quarter-circle;
16) yellow small dot cluster (3 dots).
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### OB-5B — Explosão de confetes para o botão "Começar" (12 quadros)

```
PROMPT OB-5B
Sprite sheet, 12 frames in a 4 columns × 3 rows grid, each cell 512 × 512 px, total 2048 × 1536 px, NOT a loop (plays once).
Flat vector illustration, no gradients. A confetti burst from the centre of the cell: small rectangles, circles and squiggles in #C4F06A #12382B #FF8FB1 #4335D6 #FFC845 #FF6B4A. Frame 1: tiny cluster at centre; frames 2–6: pieces fly outward and rotate; frames 7–12: pieces fall slowly and fade (become smaller and more transparent), frame 12 almost empty.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

---

# PARTE 2 — ASSISTENTE (ícone e expressões)

O assistente é uma **moeda viva**: um círculo lima #C4F06A com rebordo lima escuro #A6D64A, um anel interior suave e um brilho branco no canto superior esquerdo. Tem cara simples: olhos, boca, bochechas rosadas. Não tem braços nem pernas.

Vai ser montado **como um puzzle**. Eu ponho a moeda base, por cima os olhos, por cima a boca e os extras, e animo cada peça (piscar, falar, olhar). Por isso as peças têm de **encaixar exatamente**.

**Regra de alinhamento das peças (muito importante):**
- todas as células têm 512 × 512 px;
- a moeda ocupa sempre o mesmo círculo: centro em (256, 256) e diâmetro de 440 px;
- os olhos estão sempre centrados na linha y = 220, com o olho esquerdo em x = 196 e o direito em x = 316;
- a boca está sempre centrada em (256, 318);
- as bochechas ficam em (168, 290) e (344, 290).

### AI-00 — Folha de modelo do assistente (estática, faz primeiro)

```
PROMPT AI-00
Character model sheet for a fintech app mascot: a friendly living COIN. Flat vector illustration, modern and premium, clean geometric shapes, no outlines except a slightly darker rim, flat shading with one darker tone, no gradients, no texture.
The coin: perfect circle, face colour lime #C4F06A, rim and side #A6D64A, a subtle thin inner ring a few pixels inside the rim, a small soft white shine arc at the top-left. Face in forest green #12382B: two vertical oval eyes, a small curved smile, two soft pink cheeks #F49B8F at 50% opacity. No arms, no legs, no letters or symbols on the coin.
Show it in a 3 × 2 grid: front neutral, front happy (closed happy eyes, big smile), front thinking (eyes looking up-right, small flat mouth), three-quarter view turned slightly left, the coin seen from the side (thin), and a tiny 64 px version to check readability.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no shadow.
Size 1536 × 1024 px.
```

### AI-M1 — Moeda base sem cara (peças estáticas)

```
PROMPT AI-M1
Asset sheet, 4 cells in a 2 × 2 grid, each cell 512 × 512 px, total 1024 × 1024 px. Use the attached mascot model sheet.
Flat vector, no gradients. In every cell the SAME blank coin with NO face: circle centred exactly at (256,256) with diameter 440 px, face #C4F06A, rim #A6D64A, thin inner ring, white shine arc top-left.
Cell 1: neutral.
Cell 2: shine moved a little to the right (for a light sweep).
Cell 3: coin squashed for a bounce (width 460, height 410, bottom at the same place).
Cell 4: coin stretched (width 420, height 470, bottom at the same place).
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no shadow.
```

### AI-M2 — Olhos (16 estados, peças soltas)

```
PROMPT AI-M2
Asset sheet of EYES ONLY for the coin mascot, 16 cells in a 4 × 4 grid, each cell 512 × 512 px, total 2048 × 2048 px. Use the attached mascot model sheet.
Flat vector, forest green #12382B, no gradients. In every cell draw only the two eyes (no coin, no mouth), left eye centred at (196,220) and right eye at (316,220), same size family (open eye about 34 × 52 px vertical oval).
States, in order:
1) open, looking forward;
2) half closed;
3) almost closed (thin);
4) closed (short curved line);
5) looking left (pupils shifted left);
6) looking right;
7) looking up;
8) looking up-right (thinking);
9) happy closed arcs (∩ shape);
10) wide surprised (bigger round eyes);
11) wink (left open, right closed arc);
12) sleepy / tired (droopy lids);
13) determined (slightly flattened top);
14) sad (eyes with lowered outer corners);
15) love (two small heart-shaped eyes #FF6B4A);
16) sparkling (open eyes with a tiny white shine dot in each).
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M3 — Bocas (16 formas, peças soltas)

```
PROMPT AI-M3
Asset sheet of MOUTHS ONLY for the coin mascot, 16 cells in a 4 × 4 grid, each cell 512 × 512 px, total 2048 × 2048 px. Use the attached mascot model sheet.
Flat vector, forest green #12382B lines or shapes (open mouths filled #12382B with a small pink tongue #F49B8F), no gradients. In every cell only the mouth, centred exactly at (256,318), width about 90–130 px.
Shapes in order:
1) small gentle smile (curved line);
2) big smile;
3) big open laugh (D shape);
4) flat neutral line;
5) small "o";
6) open "a" (talking, wide);
7) open "e" (talking, wide and short);
8) "u" (small round, pursed);
9) "m/b/p" (lips pressed, slightly wider);
10) "f/v" (top teeth on lip, tiny white teeth);
11) half-open talking;
12) small sad curve;
13) wavy unsure line;
14) smirk to the right;
15) surprised big "O";
16) tongue out playful.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M4 — Extras: sobrancelhas, bochechas e efeitos (16 peças)

```
PROMPT AI-M4
Asset sheet of EXTRAS for the coin mascot, 16 cells in a 4 × 4 grid, each cell 512 × 512 px, total 2048 × 2048 px, positioned for a coin centred at (256,256) with diameter 440 px (draw only the extra, not the coin).
Flat vector, no gradients. Items:
1) pink cheeks #F49B8F at (168,290) and (344,290);
2) brighter blush cheeks for happy;
3) neutral eyebrows (two short forest-green #12382B dashes above the eyes at y=170);
4) raised eyebrows (surprised);
5) one raised eyebrow (thinking);
6) worried eyebrows (inner ends up);
7) three "thinking" dots above the top-right of the coin (lime-dark #A6D64A);
8) small question mark shape made of a curve and a dot, top-right (#4335D6, drawn as a shape, not a font);
9) exclamation shape top-right (#FF6B4A);
10) four-point sparkles around the coin (#FFC845);
11) small heart floating top-right (#FF6B4A);
12) sweat drop on the left side (light blue #8FD3FF);
13) "zzz" made of three zig-zag shapes top-right (#4335D6, shapes not letters);
14) sound waves on the right side (two curved arcs #12382B) for talking;
15) a soft lime glow ring around the whole coin (#C4F06A at 40% opacity, slightly larger than the coin) for listening;
16) motion lines below the coin (three short horizontal dashes) for a jump.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no letters, no grid lines.
```

### AI-M5 — Parado e vivo: respira, pisca, olha à volta (24 quadros)

```
PROMPT AI-M5
Sprite sheet animation, 24 frames in a 6 columns × 4 rows grid, each cell 512 × 512 px, total 3072 × 2048 px, left to right, top to bottom, seamless loop. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot (centred at (256,256), diameter 440 px) idle and alive:
- frames 1–6: gentle float up 6 px and back (breathing), looking forward with a small smile;
- frames 7–8: quick blink (half closed, closed);
- frames 9–14: eyes glance left then right;
- frames 15–18: small happy squint, cheeks a bit brighter;
- frames 19–24: back to neutral, ready to loop.
The coin keeps the same size; only a 6 px vertical float.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines, no shadow.
```

### AI-M6 — A pensar (24 quadros)

```
PROMPT AI-M6
Sprite sheet animation, 24 frames, 6 × 4 grid, 512 × 512 px cells, 3072 × 2048 px, seamless loop. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot is thinking: eyes looking up-right, small flat mouth, one eyebrow raised. The coin tilts slowly −6° and back. Three small lime-dark dots (#A6D64A) appear above the top-right one by one (frames 1–12) and then fade one by one (frames 13–24). A blink on frames 17–18.
Same size and centre in every frame. Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M7 — A falar (24 quadros)

```
PROMPT AI-M7
Sprite sheet animation, 24 frames, 6 × 4 grid, 512 × 512 px cells, 3072 × 2048 px, seamless loop. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot is talking in a warm, friendly way: the mouth changes shape every 2 frames between open "a", "e", "o", closed smile, "m", half-open (natural speech rhythm, not repetitive). Eyes open and friendly, a blink on frames 11–12, a small nod (coin moves 4 px down and up) on frames 13–18. Two small sound-wave arcs on the right side pulse softly.
Same size and centre in every frame. Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M8 — A ouvir (24 quadros)

```
PROMPT AI-M8
Sprite sheet animation, 24 frames, 6 × 4 grid, 512 × 512 px cells, 3072 × 2048 px, seamless loop. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot is listening attentively: eyes open and slightly bigger, small "o" mouth, head tilted 5° to the right. A soft lime glow ring (#C4F06A, 40% opacity) around the coin expands and fades like a pulse twice in the loop (frames 1–12 and 13–24). Small nod on frames 8–10 and 20–22.
Same size and centre. Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M9 — Feliz / tarefa feita (24 quadros)

```
PROMPT AI-M9
Sprite sheet animation, 24 frames, 6 × 4 grid, 512 × 512 px cells, 3072 × 2048 px, plays once then holds the last frame. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot celebrates a completed task:
- frames 1–4: anticipation squash (coin a bit wider and shorter);
- frames 5–10: jump up 40 px with a stretch, happy closed-arc eyes, big open smile;
- frames 11–14: at the top a quick 360° spin around the vertical axis (coin turns thin and back);
- frames 15–18: lands with a small squash;
- frames 19–24: settles with a big smile, bright cheeks, yellow sparkles #FFC845 appear around and fade.
Bottom landing point and size identical in all frames where it rests. Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M10 — Olá: salto e piscar de olho (24 quadros)

```
PROMPT AI-M10
Sprite sheet animation, 24 frames, 6 × 4 grid, 512 × 512 px cells, 3072 × 2048 px, plays once. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot greets the user: pops in from small (frames 1–5, scale 0.3 → 1.1 → 1), a little bounce (frames 6–10), a wink with a big smile (frames 11–16), tilts head to the side happily (frames 17–20), back to neutral smile (frames 21–24).
Centre point fixed. Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M11 — Ups / erro (12 quadros)

```
PROMPT AI-M11
Sprite sheet animation, 12 frames, 4 × 3 grid, 512 × 512 px cells, 2048 × 1536 px, plays once. Use the attached mascot model sheet.
Flat vector, no gradients. The coin mascot is a little embarrassed (something went wrong, friendly not dramatic): worried eyebrows, small wavy mouth, a light-blue sweat drop slides down the left side (frames 3–10), a small side-to-side shake on frames 1–4, then a shy smile on frames 10–12.
Same size and centre. Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M12 — Ícone pequeno para o menu (12 quadros)

```
PROMPT AI-M12
Sprite sheet, 12 frames, 4 × 3 grid, 512 × 512 px cells, 2048 × 1536 px, seamless loop.
Minimal icon version of the coin mascot for a navigation bar (it must still read clearly at 24 × 24 px): a single thick-stroke circle (stroke width 40 px at this size, rounded), two solid oval eyes and a simple curved smile, all in ONE colour pure black #000000 (I will recolour it in code). No shine, no cheeks, no rim detail.
Animation: frames 1–8 still with a tiny float, frames 9–10 blink (eyes become short lines), frames 11–12 eyes open again.
Transparent background (PNG with alpha); if impossible, flat pure magenta #FF00FF. No text, no grid lines.
```

### AI-M13 — Ícone da app / avatar grande (estático)

```
PROMPT AI-M13
Single illustration, 1024 × 1024 px. Use the attached mascot model sheet.
The coin mascot, front view, happy friendly expression (open oval eyes with tiny shine dots, warm smile, pink cheeks), centred on a forest-green #12382B rounded-square background (corner radius 22%), the coin filling 70% of the square. Flat vector, premium, no gradients, no text, no letters, no border.
Also provide the same mascot WITHOUT the green square on a transparent background (second image).
```

---

## Lista para me enviares

| Código | O que é | Quadros |
|---|---|---|
| OB-00 | Folha de modelo das 4 personagens | estática |
| OB-1A | Ana na pilha de moedas | 24 |
| OB-1B | Moeda a girar | 12 |
| OB-1C | Cartões de carteiras | 4 peças |
| OB-1D | Planta a balançar | 12 |
| OB-2A | Tomás a escrever no recibo | 24 |
| OB-2B | Balão de voz | 12 |
| OB-3A | Lúcia a conversar | 24 |
| OB-3B | Balões de conversa | 12 |
| OB-4A | Hélder a saltar | 24 |
| OB-4B | Sino a tocar | 12 |
| OB-4C | Aviso no telemóvel | 12 |
| OB-5A | Formas decorativas | 16 peças |
| OB-5B | Confetes | 12 |
| AI-00 | Folha de modelo do assistente | estática |
| AI-M1 | Moeda base sem cara | 4 peças |
| AI-M2 | Olhos | 16 peças |
| AI-M3 | Bocas | 16 peças |
| AI-M4 | Extras | 16 peças |
| AI-M5 | Parado e vivo | 24 |
| AI-M6 | A pensar | 24 |
| AI-M7 | A falar | 24 |
| AI-M8 | A ouvir | 24 |
| AI-M9 | Feliz / feito | 24 |
| AI-M10 | Olá | 24 |
| AI-M11 | Ups / erro | 12 |
| AI-M12 | Ícone do menu | 12 |
| AI-M13 | Ícone da app / avatar | estática |

**Dica:** se uma grelha sair com quadros desalinhados ou a personagem diferente de um quadro para o outro, gera outra vez só essa. Também podes pedir metade dos quadros (12 em vez de 24): eu repito-os a 12 fps.
