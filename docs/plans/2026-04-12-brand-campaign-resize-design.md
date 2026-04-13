# Brand Campaign Resize Engine Design

**Datum:** 2026-04-12  
**Autor:** Claude Sonnet (brainstorming session)  
**Status:** Design Complete - Ready for Implementation

## Overview

Automatizovaný systém pro rozformátování master designu do 40+ reklamních formátů s využitím linear programming solveru, satori render engine a inteligentních transformací.

## Architecture

### Hlavní komponenty

1. **Linear Programming Solver (Optimization Engine)**
   - Knihovna: `glpk` (Python) nebo `javascript-lp-solver` (Node)
   - Matematický model pro hledání optimálního layoutu
   - Cílová funkce: minimalizace odchylky od ideálního layoutu s vážením podle priority

2. **Layout Engine**
   - Přijímá master design (4K PNG + JSON metadata)
   - Volá linear solver s constraints z campaign briefu
   - Generuje render-ready SVG přes satori

3. **Inteligentní Transformace Module**
   - Heuristiky před solverem: text zkracování, logo substituce, orientace změna
   - Vizuální saliency detekce (OpenCV)

4. **Format Generator**
   - Iteruje přes 40+ formátů z `formats/presets.json`
   - Batch processing s paralelizací

5. **Fallback System**
   - Agresivní redukce dle priority pole
   - Error logging bez zastavení pipeline

### Data Flow

```
Master Design (4K) 
  → Element Detection (OpenCV)
  → Saliency Analysis 
  → Format Loop (40×)
    → Transformace Heuristik
    → Linear Solver
    → Satori SVG Generation
    → Sharp PNG/WebP Export
  → QA Checks
  → Output Directory
```

## Linear Solver Detail

### Matematický Model

**Proměnné** pro každý element `i`:
- `x_i, y_i` - pozice
- `w_i, h_i` - velikost
- `s_i` - scale factor

**Cílová funkce:**
```
min Σ (priority_i × odchylka_i × scale_penalty_i)
```

### Klíčové Constraints

1. **WCAG kontrast:** luminance_ratio ≥ 4.5:1
2. **Minimální velikosti:** headline ≥ 24px, body ≥ 14px, CTA ≥ 18px
3. **Safe zones:** žádné elementy v zakázaných oblastech (Stories: 250px top/bottom)
4. **Padding:** CTA min 16px padding
5. **Max řádky:** headline 40 znaků, body 50 znaků
6. **Bounds:** elementy uvnitř formátu
7. **Collision:** žádné překryvy elementů

### Inteligentní Transformace

**Text zkrácení:**
- "Domluvit schůzku" → "Domluvit..." (budget-aware)
- "Zjistit více" → "Více" (krátká alternativa)

**Logo substituce:**
- Full → Mark-only pokud width < 100px
- Mark-only → Minimální 24px mark (if exists)

**Orientace změna:**
- Vodorovný → Svislý u úzkých bannerů (160×600, 300×600)

## Layout Engine

### Satori + Sharp Pipeline

1. **Parse master design metadata**
   - Extrakce element positions (OpenCV contour detection)
   - Výpočet ideálních relativních pozic
   - Detekce barev a fontů

2. **Transformace copy**
   - Aplikace heuristik pro zkrácení
   - Line-height a word-breaking výpočet

3. **Solve layout**
   - Sestavení LP modelu
   - Volba solveru → optimální layout
   - Fallback: agresivní redukce

4. **Generování Satori JSX**
   ```jsx
   <div style={{ width, height, position: 'relative' }}>
     <img src={processedMaster} style={{ position: 'absolute' }} />
     <Logo style={{ position: 'absolute', left, top }} />
     <Headline style={{ fontSize, ...typography }} />
     <CTA style={{ position: 'absolute', ...button }} />
   </div>
   ```

5. **Sharp export**
   - Satori JSX → SVG
   - SVG → PNG/WebP (libvips)
   - Format-specific compression

## Error Handling

### Fallback Strategie

**Fáze 1: Inteligentní transformace**
- Text zkrácení na 2 slova + "..."
- CTA zkrácení ("Koupit" → "Kup")
- Logo mark-only

**Fáze 2: Agresivní redukce**
- Odstraň prvky dle `element_priority` pole
- Pořadí: subheadline → disclaimer → produkt → headline zkrácení
- Zachovej: value prop + CTA + logo

**Fáze 3: Hard failure**
- Logování chyby
- Partial output bez tohoto formátu
- Continue s dalšími formáty

### Edge Cases

**Extrémní poměry:**
- 9:16 ↔ 16:9: Freepik Image Expand API
- Reorganizace layout (horizontal ↔ vertical-stacked)

**Velmi malé formáty (300×100, 320×100):**
- Minimální safe zones (5px místo 20px)
- Headline-only layout
- 24px logo mark

**Duální cíle:**
- Více layoutů pro stejný formát
- A/B testování v QA

## Testing

### Unit Testy
- Linear solver: known inputs → expected layouts
- WCAG kontrast: testovací barevy → pass/fail
- Transformace heuristik: vstupní text → očekávané zkrácení

### Integration Testy
- Mastovní formáty: meta_1080×1080, sklik_300×250, google_728×90
- Edge cases: 320×100, 160×600, 1080×1920
- Různé cíle kampaní

### Regression Testy
- Pixelmatch s reference (< 1% tolerance)
- Reference bannery v `test/fixtures/`

### QA Automatizace
- OpenCV saliency check (hlavní subjekt v centru 60%)
- Face detection (žádné useknutí tváře)
- WCAG AA check (kontrast ≥ 4.5:1)
- Safe zone ověření (9:16 formáty)
- Text v obrazu (< 20% pro Meta)

## OpenClaw Integration

### Struktura
```
skills/brand-campaign-generator/
├── index.ts                    # OpenClaw skill entry
├── orchestrator.ts             # Hlavní pipeline
├── solver/                     # LP solver
├── transform/                  # Inteligentní transformace
├── layout/                     # Satori engine
├── render/                     # Sharp processing
├── formats/                    # Format generator
│   └── presets.json           # 40+ formátů
├── qa/                         # QA kontroly
└── schemas/                    # JSON Schema
```

### Commands
```bash
/campaign generate --brief ./briefs/spring-2026.json
/campaign validate --brief ./briefs/spring-2026.json
/campaign preview --brief ./briefs/spring-2026.json --format meta_1080x1080
```

### HZL Ledger Tracking
```json
{
  "campaign_id": "spring-2026",
  "status": "generating",
  "stages": {
    "master_visual": "completed",
    "variants": "in_progress",
    "formats": "pending",
    "qa": "pending"
  }
}
```

## Key Design Decisions

### Vybrané přístupy
- **Linear Programming Solver** - reprodukovatelný, debugovatelný, optimální řešení
- **Responsive Resize** - zachování obsahu s proporcionálním scaling a prioritizací
- **Konfigurovatelné priority** - JSON `element_priority` pole pro flexibilitu
- **Dynamic Safe Zones** - parametrizované v `presets.json`, respektované solverem
- **Inteligentní + Agresivní Fallback** - nejprv heuristiky, pak redukce, pak fail

### YAGNI (You Aren't Gonna Need It)
- Žádný machine learning predictor - příliš složité na údržbu
- Žádné manuální schvalování layoutů - automatizovaný systém
- Žádné interaktivní UI - headless, CLI-driven

## Implementation Priority

1. **MVP (týdny 1-2):** Linear solver + základní transformace + 5 formátů
2. **Format Engine (týdny 3-4):** 40 presetů + satori render + sharp export
3. **QA Automation (týden 5):** OpenCV checks + HTML report
4. **OpenClaw Integration (týden 6):** Skill commands + HZL tracking

## Otevřené otázky

- **Performance:** Lineární solver pro 40 formátů může být pomalý → paralelizace?
- **Quality kontrola:** Kdo bude schvalovat QA reporty?
- **Verzování:** Jak řešit re-run s upraveným briefem?
- **Freepik limits:** Rozpočet creditů na kampaň?

## Reference Implementace

- **Linear solvers:** GLPK (Python), javascript-lp-solver (Node)
- **Computer Vision:** OpenCV (Python)
- **Render:** satori (JSX → SVG), sharp (SVG → PNG/WebP)
- **Image processing:** libvips, smartcrop.js
- **QA:** pixelmatch (Node), Playwright (screenshots)
