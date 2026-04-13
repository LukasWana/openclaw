# Quick Start Guide

Rychlý start pro Brand Campaign Generator.

## 1. Instalace

```bash
cd skills/brand-campaign-generator

# Nainstaluj závislosti
npm install

# Stáhni fonty (volitelné, můžete použít CDN)
npm run fonts
# NEBO
npm run fonts:cdn
```

## 2. Připrav data

### Vytvoř brand config

Vytvoř soubor `brands/mybrand/brand.json`:

```json
{
  "name": "My Brand",
  "palette": {
    "primary": "#3B82F6",
    "secondary": "#1E40AF",
    "accent": "#F59E0B",
    "neutral": ["#FFFFFF", "#F3F4F6", "#9CA3AF", "#6B7280"]
  },
  "typography": {
    "headline": { "family": "Inter", "weights": [400, 700] },
    "body": { "family": "Roboto", "weights": [400, 500] }
  },
  "logo": {
    "full": "/path/to/logo.png",
    "mark": "/path/to/logo-mark.png",
    "min_size_px": 24
  }
}
```

### Vytvoř campaign brief

Vytvoř soubor `campaigns/my-campaign.json`:

```json
{
  "campaign_id": "summer-2024",
  "brand": "mybrand",
  "campaign_goal": "performance",
  "visual_prompt": "Product photography on white background",
  "copy": {
    "headline": "Summer Sale - 50% Off",
    "subheadline": "Limited time only",
    "cta": {
      "text": "Shop Now",
      "style": "filled"
    }
  },
  "formats": ["meta_feed", "meta_story", "sklik_banner"],
  "platform": "all"
}
```

## 3. Generování

### Jednoduché preview

```bash
npm run dev -- campaigns/my-campaign.json --preview meta_feed
```

### Všechny formáty

```bash
npm run dev -- campaigns/my-campaign.json
```

### S vlastním output

```bash
npm run dev -- campaigns/my-campaign.json --output ./dist
```

## 4. Výstup

Vygenerované bannery najdeš v:

```
output/
├── meta/
│   ├── summer-2024_meta_feed.png
│   └── summer-2024_meta_story.png
├── sklik/
│   └── summer-2024_sklik_banner.png
└── report.json
```

## 5. Výsledek

```
🎉 Kampaň summer-2024 úspěšně vygenerována!

📁 Výstup: ./output/summer-2024
🖼️  Master: ./output/summer-2024/master.png
📊 Varianty: 3
📐 Formátů: 3
🔍 QA: ./output/summer-2024/qa-report.json
```

## Příklady

### Pouze Stories formáty

```json
{
  "formats": ["meta_story", "meta_reels"],
  "platform": "meta"
}
```

### Všechny dostupné formáty

```json
{
  "formats": [
    "meta_feed",
    "meta_story",
    "meta_square",
    "sklik_banner",
    "sklik_wide_skyscraper",
    "google_square",
    "google_mobile_banner"
  ],
  "platform": "all"
}
```

### Multi-variant kampaň

```json
{
  "campaign_id": "test-2024",
  "variants": [
    {
      "id": "variant-a",
      "headline": "Variant A Headline"
    },
    {
      "id": "variant-b",
      "headline": "Variant B Headline"
    }
  ]
}
```

## Řešení problémů

### Fonty se nenašly

Pokud dostaneš chybu "Font not found":

```bash
# Přestaň fonty znovu
npm run fonts

# NEBO použij CDN
npm run fonts:cdn
```

### File size příliš velký

Pokud banner přesáhne 150KB:

1. Systém automaticky zkusí optimalizovat
2. Pokud selže, zkus jiný formát nebo méně textu
3. Zmenši rozměry produktového obrázku

### Safe zone varování

Pro Stories/Reels:

- Horní a dolní 250px musí být prázdné
- CTA by mělo být ve spodní třetině
- Logo může být v horní třetině, ale mimo střed

## Další kroky

- [Dokumentace](../README.md)
- [Fonty](./FONTS.md)
- [Examples](../examples/)
