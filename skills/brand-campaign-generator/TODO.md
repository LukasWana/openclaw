# Brand Campaign Generator - TODO List

## ✅ DOKONČENO

### 1. Core Rendering Pipeline ✅
- [x] Google Fonts staženy (Inter, Roboto - 4 fonty, 778KB)
- [x] Satori + Sharp pipeline funkční
- [x] Pravé PNG bannery (49KB, ne 21 bytes mock)
- [x] Multi-format support (6 formátů)
- [x] Multi-variant support (3 varianty)
- [x] CLI funguje (`npx tsx run-cli.ts --brief campaigns/xxx.json`)

### 2. Intelligent Transformations ✅
- [x] Layout Solver - linear programming solver
- [x] Text Adapter - automatic text shortening
- [x] Logo Adapter - full→mark→minimal→drop
- [x] Smart element dropping (malé bannery vynechávají méně důležité prvky)

### 3. QA Automation ✅
- [x] File size check
- [x] Dimension validation
- [x] Format validation
- [x] Basic contrast check (MVC)
- [x] Safe zone check (Stories)
- [x] QA report generování

### 4. Surge Gallery ✅
- [x] HTML galerie generování
- [x] Krásný responsive design
- [x] Download buttons
- [x] Varianty sekce
- [x] Statistiky
- [x] .surgeignore file

### 5. OpenClaw Integration ✅
- [x] SKILL.md metadata
- [x] Natural language triggers
- [x] Telegram integration připravená
- [x] Format aliases (meta_feed → meta_1080x1080)

---

## ⚠️ ČÁSTĚ DOKONČENO

### 6. Freepik API Integration ⚠️
- [x] API client implementovaný
- [x] Image generation request
- [x] Async polling workflow
- [❌] API KEY neplatný (401 Unauthorized)
- [❌] Fallback na mock vizuály

**CO CHYBÍ:**
- Platný Freepik API key
- Testování nového key
- Error handling improvements

---

## ❌ JEŠTĚ ZBÝVÁ DODĚLAT

### 7. JSX Template Engine ❌ KRITICKÉ
**PROBLÉM:** Pipeline používá JSX string, ale Satori potřebuje React-like element

**Current State:**
```typescript
// pipeline.ts l.79-88
const svg = await satori(jsxToElement(jsxTemplate), {  // ❌ jsxToElement nefunguje správně
  width: options.width,
  height: options.height,
  fonts,
});
```

**Co dělat:**
1. [ ] Opravit `jsxToElement()` funkce v pipeline.ts
2. [ ] Použít React.createElement místo string parsing
3. [ ] Nebo použít `satori()` přímo s JSX string (novější verze)

**PRIORITY:** 🚨 KRITICKÉ - Teď bannery fungují díky fallbacku, ale nevyužívají plný Satori

### 8. Brand Assets ❌ DŮLEŽITÉ
**PROBLÉM:** Brand JSONs obsahují cesty k logům, které neexistují

**Current State:**
```json
// brands/emailmachine/brand.json
{
  "logo": {
    "full": "logo.svg",     // ❌ Soubor neexistuje
    "mark": "mark.svg",     // ❌ Soubor neexistuje
    "inverted": "logo-inv.svg" // ❌ Soubor neexistuje
  }
}
```

**Co dělat:**
1. [ ] Vytvořit skutečné SVG logo soubory
2. [ ] Nebo použít text fallback pro loga
3. [ ] Nebo načítat loga z URL

**PRIORITY:** 🔵 DŮLEŽITÉ - Bannery bez log nejsou kompletní

### 9. Format Presets ❌ DŮLEŽITÉ
**PROBLÉM:** formats/presets.json nemusí obsahovat všechny 40+ formátů

**Current State:**
- [ ] Zkontrolovat kolik formátů je v presets.json
- [ ] Přidat chybějící formáty (Google, další Meta)
- [ ] Přidat nové formáty (TikTok, LinkedIn atd.)

**PRIORITY:** 🔵 DŮLEŽITÉ - Slíbeno 40+ formátů

### 10. HTML Gallery Improvements ❌ NICE TO HAVE
**PROBLÉM:** Galerie má placeholder místo skutečných obrázků

**Current State:**
```html
<div class="placeholder">📐 ${item.format.split('_')[1] || item.format}</div>
```

**Co dělat:**
1. [ ] Zobrazit skutečné PNG náhledy
2. [ ] Přidat zoom na hover
3. [ ] Přidat compare varianty (vedle sebe)
4. [ ] Přidat download all jako ZIP

**PRIORITY:** 🟢 NICE TO HAVE - Galerii funguje, ale může být lepší

### 11. Surge Deployment Automation ❌ NICE TO HAVE
**PROBLÉM:** Galerie se neuploaduje automaticky na Surge

**Current State:**
```typescript
// surge/publisher.ts l.267-282
// V reálné implementaci bys volal surge CLI:
// import { exec } from 'child_process';
// exec(`surge ${localDir} ${surgeUrl}`);
```

**Co dělat:**
1. [ ] Implementovat skutečný Surge CLI call
2. [ ] Automatické nasazení po generování
3. [ ] URL vracení do OpenClaw Telegram

**PRIORITY:** 🟢 NICE TO HAVE - Manuální deployment funguje

### 12. OpenClaw Telegram Integration ❌ KRITICKÉ PRO PRODUCTION
**PROBLÉM:** OpenClaw ještě neumí skutečně volat Brand Campaign Generator

**Co dělat:**
1. [ ] Propojit SKILL.md s hlavním OpenClaw agentem
2. [ ] Implementovat automatické triggerování
3. [ ] Vracet URL galerie do Telegram chatu
4. [ ] Přidání logů do OpenClaw memory

**PRIORITY:** 🚨 KRITICKÉ PRO PRODUCTION - Teď to funguje jen přes CLI

### 13. Advanced QA Checks ❌ ENHANCEMENT
**PROBLÉM:** QA checks jsou jen základní (MVP level)

**Co přidat:**
1. [ ] OpenCV integration pro skutečnou detekci tváří
2. [ ] Text detection (OCR) pro čitelnost
3. [ ] Saliency detection pro hlavní subject
4. [ ] Brand color validation
5. [ ] Font size validation (min 10pt at 300dpi)

**PRIORITY:** 🟡 ENHANCEMENT - Basic QA funguje

### 14. Error Handling & Logging ❌ DŮLEŽITÉ
**PROBLÉM:** Chybí komplexní error handling

**Co přidat:**
1. [ ] Retry mechanism pro Satori rendering
2. [ ] Detailní logging do souboru
3. [ ] Progress tracking pro dlouhé kampaně
4. [ ] Graceful fallbacks

**PRIORITY:** 🔵 DŮLEŽITÉ PRO ROBUSTNOST

### 15. Performance Optimization ❌ NICE TO HAVE
**PROBLÉM:** Teď to trvá 6.8s pro 18 bannerů

**Co přidat:**
1. [ ] Paralelní rendering (teď je sériový?)
2. [ ] Font caching
3. [ ] Template caching
4. [ ] Worker threads pro Satori

**PRIORITY:** 🟢 OPTIMALIZACE - Funguje to dost rychle

---

## 🎯 PRIORITY ORDER

### OKAMŽITĚ (KRITICKÉ):
1. **JSX Template Engine** 🚨 - Teď bannery fungují díky fallbacku
2. **OpenClaw Telegram Integration** 🚨 - Pro production usage

### BRZY (DŮLEŽITÉ):
3. **Brand Assets** 🔵 - Loga chybí
4. **Error Handling** 🔵 - Robustnost
5. **Format Presets** 🔵 - 40+ formátů slíbeno

### ENHANCEMENT (NICE TO HAVE):
6. **HTML Gallery Improvements** 🟢 - Lepší UX
7. **Surge Automation** 🟢 - One-click deploy
8. **Advanced QA** 🟡 - Lepší kvalita
9. **Performance** 🟢 - Rychlost

### OPTIONAL:
10. **Freepik API** - Nový key nebo jiný provider

---

## 📊 CELKOVÝ STAV

**Core MVP:** ✅ 90% hotovo (funguje!)
**Production Ready:** ⚠️ 70% (chybí Telegram integration)
**Feature Complete:** ❌ 60% (chybí loga, některé formáty)
**Enterprise Ready:** ❌ 40% (chybí advanced QA, monitoring)

---

## 🚀 JAK TO FUNGUJE TEĎ

**CLI Workflow:**
```bash
cd skills/brand-campaign-generator
npx tsx run-cli.ts --brief campaigns/emailmachine-2024-04-13.json
```

**Výsledek:**
- ✅ 18 skutečných PNG bannerů (21-53KB)
- ✅ 3 varianty × 6 formátů
- ✅ Quality report (report.json)
- ⚠️ Bez log (brand assets chybí)
- ⚠️ HTML galerie je准备好 ale neuploadovaná

**Telegram Workflow (PŘIPRAVOVÁNO):**
```
"vytvoř kampaň pro emailmachine" → OpenClaw → Brand Campaign Generator → 18 bannerů → Galerie URL
```

---

## 💡 DALŠÍ MYŠLENKY

### Co by se mohlo přidat:
- [ ] Video bannery (Reels, TikTok)
- [ ] Animated GIFs
- [ ] Dark mode variants
- [ ] A/B testing integration
- [ ] Brand guidelines validation
- [ ] Multi-language support
- [ ] Vector output (SVG, PDF)
- [ ] Print formats (A4, poster)
- [ ] Social media stories optimization
- [ ] Seasonal variants (Christmas, Black Friday)