# Fonty pro Brand Campaign Generator

Tento projekt používá Google Fonts pro vykreslování bannerů.

## Instalace fontů

### Možnost 1: Stažení lokálních fontů (doporučeno)

```bash
npm run fonts
```

Tím se stáhnou fonty do `assets/fonts/`:
- Inter (Regular, Bold)
- Roboto (Regular, Bold)

### Možnost 2: CDN fallback (rychlejší)

```bash
npm run fonts:cdn
```

Vytvoří konfiguraci pro použití Google Fonts CDN. Fonty se stahují dynamicky při prvním použití.

## Dostupné fonty

### Inter
- **Regular (400)**: Pro body text a UI
- **Bold (700)**: Pro nadpisy

### Roboto
- **Regular (400)**: Alternativní body text
- **Bold (700)**: Alternativní nadpisy

## Přidání vlastních fontů

1. Stáhněte font jako `.ttf` nebo `.woff2`
2. Uložte do `assets/fonts/`
3. Aktualizujte `assets/fonts/manifest.json`

```json
{
  "fonts": [
    {
      "file": "MyFont-Regular.ttf",
      "family": "MyFont",
      "weight": 400,
      "style": "normal"
    }
  ]
}
```

4. Použijte v brand.json:

```json
{
  "typography": {
    "headline": {
      "family": "MyFont",
      "weights": [400, 700]
    }
  }
}
```

## Google Fonts URL

Pro přidání dalších fontů z Google Fonts:

1. Navštivte https://fonts.google.com/
2. Vyberte font
3. Zkopírujte WOFF2 URL (např. z Network tab v DevTools)
4. Přidejte do `scripts/download-fonts.ts`

## Licencování

Všechny fonty z Google Fonts mají open-source licence (Apache 2.0 nebo SIL OFL).
Můžete je volně používat v komerčních projektech.
