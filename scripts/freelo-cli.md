# Freelo CLI - Jednoduchý Freelo API klient

Standalone TypeScript script pro přístup k Freelo API bez OpenClaw extension systému.

## Instalace

```bash
cd C:/work/projects/openclaw-kolodej-pc/scripts
npm install commander ts-node
```

## Nastavení

Nastav prostřední proměnné:

```bash
export FREELO_EMAIL="tvuj@email.cz"
export FREELO_API_KEY="tvuj_api_key_z_freelo"
```

Nebo v Windows PowerShell:

```powershell
$env:FREELO_EMAIL="tvuj@email.cz"
$env:FREELO_API_KEY="tvuj_api_key_z_freelo"
```

## Použití

### Zobrazit mé projekty (které vlastním)

```bash
./freelo-cli.ts my-projects
./freelo-cli.ts my-projects --limit 20
```

### Zobrazit všechny projekty (stránkované)

```bash
./freelo-cli.ts all-projects
./freelo-cli.ts all-projects --page 2 --limit 50
```

### Zobrazit projekty, kde jsem worker

```bash
./freelo-cli.ts invited
```

### Zobrazit detail projektu s tasklisty a úkoly

```bash
./freelo-cli.ts project 12345
```

### Zobrazit mé uživatelské info

```bash
./freelo-cli.ts my-info
```

## Příklady

```bash
# Moje projekty (prvních 5)
./freelo-cli.ts my-projects --limit 5

# Všechny projekty, druhá strana
./freelo-cli.ts all-projects --page 2

# Detail konkrétního projektu
./freelo-cli.ts project 67890

# Projekty jako worker
./freelo-cli.ts invited
```

## Dostupné příkazy

- `my-projects` - Projekty, které vlastním (owner)
- `all-projects` - Všechny projekty (stránkované)
- `invited` - Projekty, kde jsem worker
- `project <id>` - Detail projektu s tasklisty
- `my-info` - Informace o uživateli

## Poznámky

- Script vyžaduje Node.js s podporou ES modules
- API credentials se berou z prostředních proměnných
- Všechny požadavky jsou přes Basic Auth (email:API_key)
- Freelo API endpointy: https://app.freelo.io/api/v1
