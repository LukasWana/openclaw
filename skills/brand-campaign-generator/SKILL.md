---
name: brand-campaign-generator
description: Generate banner campaigns for Meta/Sklik/Google. Use when user asks: "vytvoř kampaň", "udělej bannery", "generuj reklamy", "vyrob reklamní bannery", "make campaign", "create banners". Specify brand name and variants. Outputs 40+ formats with HTML gallery.
version: 1.0.0
author: OpenClaw
homepage: https://github.com/anthropics/claude-code
metadata:
  {
    "openclaw":
      {
        "emoji": "🎨",
        "requires": {
          "bins": ["node"],
          "npm": ["sharp", "satori", "@resvg/resvg-js"]
        },
        "install": [
          {
            "id": "npm-install",
            "kind": "shell",
            "command": "cd skills/brand-campaign-generator && npm install",
            "label": "Install dependencies",
          },
          {
            "id": "fonts",
            "kind": "shell",
            "command": "cd skills/brand-campaign-generator && npm run fonts:cdn",
            "label": "Download fonts (CDN fallback)",
          },
        ],
      },
  }
---

# Brand Campaign Generator 🎨

Automatizovaný pipeline pro generování kompletních reklamních kampaní z jednoho briefu.

## 💬 Jak to použít v Telegramu (OpenClaw)

**Jako uživatel stačí napsat:**
- "vytvoř kampaň pro emailmachine"
- "udělej bannery pro emailmachine"
- "generuj reklamní bannery"
- "vyrob meta a sklik reklamy"
- "make campaign for brand"

**OpenClaw automaticky:**
- Rozpozná brand z kontextu
- Zeptá se na varianty (pokud nejsou zadané)
- Vygeneruje všechny formáty
- Vrátí odkaz na HTML galerii

## 🎯 Co můžeš požadovat

## ✨ Funkce

### Core Workflow (MVP)
1. **Layout Solver** - Linear programming solver pro optimal placement
2. **Intelligent Transformations** - Text shortening, logo substitution
3. **Satori Renderer** - JSX → SVG conversion
4. **Sharp Pipeline** - SVG → PNG/WebP s optimalizací
5. **Batch Generator** - 40+ formats najednou
6. **QA Automation** - File size, dimensions, contrast checks

## 🚀 Použití

### Telegram trigger
```
/campaign <brand> [--brief=<path>] [--format=<key>] [--preview]
```

**Příklady:**
```
/campaign mybrand
/campaign mybrand --brief=./campaigns/sale.json
/campaign mybrand --format=meta_story --preview
/campaign mybrand --brief=./test.json --preview
```

**CLI:**
```bash
cd skills/brand-campaign-generator

# Všechny formáty
npm run dev -- campaigns/my-campaign.json

# Preview jednoho
npm run dev -- campaigns/my-campaign.json --preview meta_feed

# Custom output
npm run dev -- campaigns/my-campaign.json --output ./dist
```

## 📋 Dostupné formáty

### Meta
- `meta_feed` (1200×628) - klasický banner
- `meta_story` (1080×1920) - vertikální
- `meta_reels` (1080×1920) - krátké video
- `meta_square` (1200×1200) - čtverec

### Sklik
- `sklik_banner` (728×90) - horizontální
- `sklik_wide_skyscraper` (160×600) - vysoký vertikální
- `sklik_medium_rectangle` (300×250) - střední
- `sklik_leaderboard` (970×90) - široký

### Google
- `google_square` (250×250)
- `google_vertical` (120×600)
- `google_mobile_banner` (320×50)

## 📝 JSON Brief struktura

### JSON Brief struktura
```json
{
  "campaign_id": "spring-2026",
  "brand": "brandboost",
  "campaign_goal": "performance | awareness | retargeting | promo | launch",
  "visual_prompt": "modern office, soft daylight, productive atmosphere",
  "visual_style": {
    "colors": [{"color": "#FF6B35", "weight": 0.7}],
    "mood": "professional | energetic | playful | premium"
  },
  "copy": {
    "headline": "Tvůj brand. Náš boost.",
    "subheadline": "Zvyšeme prodeje o 50 % během 3 měsíců",
    "value_prop": "50 % sleva na první kampaň",
    "cta": {
      "text": "Domluvit schůzku",
      "style": "filled | outlined | ghost"
    }
  },
  "variants": [
    {"id": "v1", "palette_override": "dark"},
    {"id": "v2", "headline": "Alternativní text"},
    {"id": "v3", "cta": {"text": "Zjistit více"}}
  ],
  "formats": [
    "meta_1080x1080",
    "meta_1080x1350",
    "meta_1080x1920",
    "sklik_300x250",
    "sklik_300x600",
    "sklik_728x90"
  ],
  "platform": "meta | sklik | google | all"
}
```

## 🎨 Design Pravidla

### Hierarchie prvků (dle cíle kampaně)

**Performance/Akvizice:**
1. Value proposition (konkrétní číslo/procento)
2. CTA (kontrastní, jasné)
3. Logo (malé, v rohu)

**Brand Awareness:**
1. Logo/brand element (dominantní)
2. Claim/mood copy
3. CTA (volitelné)

**Retargeting:**
1. Produkt (co si prohlížel)
2. Incentiva (sleva/návrat)
3. CTA ("Dokončit nákup")

**Promo/Akce:**
1. Sleva/číslo (–50 %)
2. Časový tlak ("Jen do neděle")
3. CTA

### Typografická pravidla

- **Minimální velikosti:** 300×250 = headline 24px, body 14px, CTA 18px
- **Kontrast:** WCAG AA minimum 4.5:1, doporučeno 5:1+
- **Fonty:** Max 2 na banner, sans-serif preferováno
- **Délka copy:** Max 4 řádky, max 40 znaků na řádek
- **Zákaz:** Skript, kurzíva, celé VERZÁLKY, ultra-tenké řezy

### Platformové limity

**Sklik:**
- Max 250 kB (WebP/AVIF podporován)
- Povinné textové sdělení
- Zakázáno průhledné pozadí

**Meta:**
- 1080×1080 (1:1) univerzální
- 1080×1350 (4:5) feed
- 1080×1920 (9:16) Stories/Reels (safe zone: horních 250px, spodních 340px)
- Max 30 MB, doporučeno < 1 MB
- Text v obrázku < 20 % (nedoporučeno)

## 📦 Výstup

### Složka kampaně
```
campaigns/<campaign-id>/
├── brief.json              # Vstupní brief
├── master.png              # Vygenerovaný vizuál (4K square)
├── master_processed.png    # Po background removal + upscale
├── variants/               # Render variant master grafiky
│   ├── v1_default.png
│   ├── v2_dark.png
│   └── v3_alt_text.png
├── formats/                # Finální bannery (~40 souborů)
│   ├── meta_1080x1080_v1.jpg
│   ├── meta_1080x1350_v1.jpg
│   ├── sklik_300x250_v1.webp
│   └── ...
├── qa-report.html          # QA report s galerií
└── export-ready/           # Optimalizované exporty
```

### QA Report obsahuje
- Saliency detection (hlavní subjekt v kompozici)
- Face detection (useknutí tváře)
- WCAG kontrast kontrola
- Text v safe zone (pro Stories/Reels)
- Vizuální diff proti master layoutu
- HTML galerie pro schválení

## 🔧 Konfigurace

### Brand definition (`brands/<brand>/brand.json`)
```json
{
  "name": "BrandBoost",
  "palette": {
    "primary": "#FF6B35",
    "secondary": "#4ECDC4",
    "accent": "#FFE66D",
    "neutral": ["#F7F7F7", "#292F36"]
  },
  "typography": {
    "headline": {
      "family": "Inter",
      "weights": [700, 900]
    },
    "body": {
      "family": "Inter",
      "weights": [400, 500]
    }
  },
  "logo": {
    "full": "logo.svg",
    "mark": "mark.svg",
    "inverted": "logo-inv.svg",
    "min_size_px": 80,
    "clear_space_ratio": 0.5
  }
}
```

## 📋 Checklist před exportem

- [ ] Value prop je největší prvek (performance)
- [ ] CTA je kontrastní a jednoznačné
- [ ] Logo viditelné, ale ne dominantní
- [ ] Max 4 řádky textu, font ≥ 10pt
- [ ] Rámeček definovaný, bez průhledného pozadí
- [ ] Dodržen limit velikosti (Sklik 250kB / Meta < 1MB)
- [ ] Safe zone u 9:16 dodržena
- [ ] Ladí s landing page (barvy, font, nabídka)
- [ ] Glance test: čitelné do 1 sekundy
- [ ] Povinné textové sdělení přítomno (Sklik)

## 🔄 Integrace

- **HZL ledger:** Tracking stavu kampaně (`generating → variants → formats → qa → ready`)
- **Webhook endpoint:** Freepik async callbacks
- **Notifikace:** Telegram Martině/Lukášovi po dokončení QA
- **Preview galerie:** HTML odkaz na interaktivní náhled

## 🚨 Otevřené otázky

- Freepik credit tracking (odhad spotřeby na kampaň)
- Schvalovací workflow (kdo odsouhlasí varianty)
- Verzování kampaní, re-run s upraveným briefem
- Sdílení brandové knihovny s ostatními klienty
