# Brand Campaign Generator - OpenClaw Integration

Kompletní průvodce integrací Brand Campaign Generator do OpenClaw s Telegram botem.

## 📋 Instalace

### 1. Nainstaluj závislosti

```bash
cd skills/brand-campaign-generator
npm install
npm run fonts:cdn
```

### 2. Ověř instalaci

```bash
npm run test:all
```

Všechny testy by měly projít.

## 🚀 Použití přes Telegram

### Základní příkazy

**Generování kampaně s automatickým briefem:**
```
/campaign testbrand
```

**Generování s vlastním briefem:**
```
/campaign testbrand --brief=./campaigns/test-campaign.json
```

**Preview jednoho formátu:**
```
/campaign testbrand --format=meta_feed --preview
```

**Všechny dostupné formáty:**
- `meta_feed` (1200×628)
- `meta_story` (1080×1920)
- `meta_square` (1200×1200)
- `sklik_banner` (728×90)
- `sklik_wide_skyscraper` (160×600)
- `google_square` (250×250)
- `google_vertical` (120×600)

### Výstup

Generované bannery najdeš v:
```
output/<campaign-id>/
├── meta/
│   ├── <campaign-id>_meta_feed.png
│   └── <campaign-id>_meta_story.png
├── sklik/
│   └── <campaign-id>_sklik_banner.png
└── report.json
```

## 🧪 Testování

### Unit testy
```bash
npm run test:unit
```

### Integrační testy
```bash
npm run test:integration
```

### Manuální test Telegram triggeru

```bash
# Z kořenového adresáře projektu
node skills/brand-campaign-generator/telegram.ts testbrand --brief=./skills/brand-campaign-generator/campaigns/test-campaign.json

# S preview
node skills/brand-campaign-generator/telegram.ts testbrand --format=meta_feed --preview

# Auto-generated brief
node skills/brand-campaign-generator/telegram.ts testbrand
```

## 📝 Struktura brandů

Každý brand musí mít svůj adresář s `brand.json`:

```
brands/
├── testbrand/
│   └── brand.json
├── client1/
│   └── brand.json
└── client2/
│   └── brand.json
```

## 🔧 Konfigurace nového brandu

1. Vytvoř adresář: `brands/mybrand/`
2. Vytvoř `brand.json`:

```json
{
  "name": "Moje Značka",
  "palette": {
    "primary": "#FF0000",
    "secondary": "#00FF00",
    "accent": "#0000FF",
    "neutral": ["#FFFFFF", "#CCCCCC", "#999999"]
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

3. Použij v Telegramu:
```
/campaign mybrand
```

## 🎯 Příklady použití

### Performance kampaň
```json
{
  "campaign_goal": "performance",
  "copy": {
    "headline": "50% sleva jen dnes",
    "cta": {"text": "Koupit nyní", "style": "filled"}
  },
  "formats": ["meta_feed", "sklik_banner"]
}
```

### Brand awareness
```json
{
  "campaign_goal": "awareness",
  "copy": {
    "headline": "Nová éra designu",
    "subheadline": "Poznej naši značku",
    "cta": {"text": "Zjistit více", "style": "outlined"}
  },
  "formats": ["meta_story", "meta_square"]
}
```

### Promo akce
```json
{
  "campaign_goal": "promo",
  "copy": {
    "headline": "Black Friday - 70% sleva",
    "value_prop": "Platí do půlnoci",
    "cta": {"text": "Nakoupit", "style": "filled"}
  },
  "formats": ["sklik_leaderboard", "google_leaderboard"]
}
```

## ⚠️ Známé limity MVP

1. **Bez AI image generace** - Vizuály se generují bez produktových obrázků
2. **Jednoduché logo** - Používá placeholder loga
3. **Základní QA** - File size a dimensions, bez OCR
4. **Single-thread** - Formáty se generují sekvenčně

## 🚧 Budoucí vylepšení

- [ ] Freepik/Midjourney integrace pro vizuály
- [ ] Multi-threading pro rychlejší generování
- [ ] Pokročilé QA s OpenCV
- [ ] Varianta A/B testing
- [ ] Export do PDF prezentace

## 📞 Podpora

Pro problémy s OpenClaw integrací:
1. Spusť `npm run test:all` pro ověření instalace
2. Zkontroluj strukturu `brands/` adresáře
3. Ověř že brief.json má správný formát
4. Viz `docs/QUICKSTART.md` pro detailní návod

## 🎉 Hotovo!

Brand Campaign Generator je nyní plně integrován do OpenClaw a připraven k použití přes Telegram bot.

Jednoduše napiš:
```
/campaign testbrand
```

A sleduj jak se generují bannery! 🚀
