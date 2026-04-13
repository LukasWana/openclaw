# Brand Campaign Generator

Automatický generátor bannerových kampaní pro 40+ formátů (Meta, Sklik, Google) z jednoho master designu.

## Funkce

- **Intelligent Layout Solver**: Automatické přizpůsobení layoutu pro různé formáty
- **Smart Transformations**: Text shortening, logo substitution, orientation changes
- **Multi-Format Support**: Meta (Feed, Story, Reels), Sklik, Google Ads
- **Linear Programming**: Optimalizace layoutu pomocí constraint-solving
- **Safe Zones**: Automatické respektování safe zones pro Stories/Reels
- **QA Automation**: Automatické kontroly kvality (file size, dimensions, contrast)

## Instalace

```bash
# 1. Nainstaluj závislosti
npm install

# 2. Stáhni fonty (doporučeno)
npm run fonts

# NEBO použij CDN fallback (rychlejší)
npm run fonts:cdn
```

### Fonty

Projekt používá Google Fonts (Inter a Roboto). Můžete:
- Stáhnout lokálně: `npm run fonts`
- Použít CDN: `npm run fonts:cdn`
- Přidat vlastní fonty (viz [docs/FONTS.md](docs/FONTS.md))

## Použití

### CLI

```bash
# Generování všech formátů
npm run generate -- --brief ./examples/sample-campaign.json

# Generování jednoho preview
npm run generate -- --brief ./examples/sample-campaign.json --preview meta_story

# Vlastní output directory
npm run generate -- --brief ./examples/sample-campaign.json --output ./dist
```

### Programmatic API

```typescript
import { generateCampaign, validateBrief, generateReport } from 'brand-campaign-generator';
import fs from 'fs/promises';

// 1. Načti brief
const brief = await validateBrief('./campaign.json');

// 2. Načti brand
const brand = JSON.parse(await fs.readFile('./brands/mybrand/brand.json'));

// 3. Generuj kampaň
const results = await generateCampaign(brief, brand, './output');

// 4. Report
const report = generateReport(results);
console.log(`Generated ${report.successful}/${report.total} banners`);
```

## Struktura

```
brand-campaign-generator/
├── solver/          # Layout solver (LP engine)
├── transform/       # Intelligent transformations
├── layout/          # Satori JSX renderer
├── render/          # Sharp image pipeline
├── batch/           # Batch format generator
├── schemas/         # Validation schemas
├── qa/              # QA automation checks
├── formats/         # Format presets (40+)
└── examples/        # Sample campaigns
```

## Formáty

### Meta
- `meta_feed` (1200x628)
- `meta_story` (1080x1920)
- `meta_reels` (1080x1920)
- `meta_square` (1200x1200)

### Sklik
- `sklik_banner` (728x90)
- `sklik_wide_skyscraper` (160x600)
- `sklik_medium_rectangle` (300x250)
- `sklik_leaderboard` (970x90)

### Google
- `google_square` (250x250)
- `google_small_square` (200x200)
- `google_vertical` (120x600)
- `google_mobile_banner` (320x50)

## Brief Schema

```json
{
  "campaign_id": "unique-id",
  "brand": "brand-name",
  "campaign_goal": "performance|awareness|retargeting|promo|launch",
  "visual_prompt": "Visual description",
  "copy": {
    "headline": "Main headline",
    "subheadline": "Optional subheadline",
    "cta": {
      "text": "Button text",
      "style": "filled|outlined|ghost"
    }
  },
  "formats": ["meta_feed", "sklik_banner"],
  "platform": "meta|sklik|google|all"
}
```

## Brand Schema

```json
{
  "name": "Brand Name",
  "palette": {
    "primary": "#3B82F6",
    "secondary": "#1E40AF",
    "accent": "#F59E0B",
    "neutral": ["#FFFFFF", "#F3F4F6", ...]
  },
  "typography": {
    "headline": { "family": "Inter", "weights": [400, 700] },
    "body": { "family": "Roboto", "weights": [400, 500] }
  },
  "logo": {
    "full": "/path/to/logo.png",
    "mark": "/path/to/mark.png",
    "min_size_px": 24
  }
}
```

## QA Checks

Automatické kontroly:
- ✅ File existence
- ✅ File size limits
- ✅ Dimension matching
- ✅ Format validity
- ⚠️  Contrast ratio (WCAG AA)
- ⚠️  Safe zones (Stories/Reels)

## License

MIT
