# OpenClaw Development - Práce s obrázky

## 🎯 Účel

Development image pro vývoj nových funkcí OpenClaw, zejména pro práci s obrázky a computer vision.

## 📦 Obsah

### Vývojové nástroje
- **Node.js + Bun** - JavaScript runtime
- **pnpm** - Package manager
- **Build tools** - gcc, python3, pkg-config

### Image processing knihovny
- **libvips** - Rychlé zpracování obrázků
- **ImageMagick** - Manipulace s obrázky
- **FFmpeg** - Video/animated GIF processing
- **Python packages**:
  - Pillow (PIL)
  - OpenCV (headless)
  - NumPy
  - Matplotlib

### Optimalizační nástroje
- **jpegoptim** - JPEG optimalizace
- **pngquant** - PNG komprese
- **optipng** - PNG optimalizace
- **gifsicle** - GIF optimalizace
- **webp** - WebP konverze

### Ladící nástroje
- **vim/nano** - Text editory
- **htop** - System monitoring
- **strace/gdb** - Debugging
- **tmux** - Terminal multiplexer

## 🚀 Použití

### Rychlý start (docker-compose)

```bash
# Build a spuštění development containeru
docker-compose -f docker-compose.dev.yml up --build

# Interaktivní shell
docker-compose -f docker-compose.dev.yml run --rm openclaw-dev bash

# Spuštění OpenClaw v development režimu
docker-compose -f docker-compose.dev.yml run --rm openclaw-dev pnpm dev
```

### Manuální build

```bash
# Build development image
docker build -f Dockerfile.dev -t openclaw:dev .

# Spuštění interaktivně
docker run -it --rm \
  -p 18800:18800 \
  -p 9229:9229 \
  -v $(pwd):/app \
  openclaw:dev bash

# Spuštění s Node.js debuggerem
docker run -it --rm \
  -p 18800:18800 \
  -p 9229:9229 \
  -v $(pwd):/app \
  openclaw:dev \
  node --inspect-brk=0.0.0.0:9229 openclaw.mjs gateway
```

## 🔧 Vývoj nových funkcí pro obrázky

### Příklad: Vytvoření image processing funkce

```typescript
// Váš nový skill nebo tool
import sharp from 'sharp'; // libvips bindings
import cv from 'opencv-python'; // OpenCV

export async function processImage(imageBuffer: Buffer) {
  // Resize pomocí libvips (sharp)
  const resized = await sharp(imageBuffer)
    .resize(800, 600, { fit: 'inside' })
    .toBuffer();

  // Detekce objektů pomocí OpenCV
  const objects = await detectObjects(resized);

  return {
    processed: resized,
    detected: objects
  };
}
```

### Testování v development containeru

```bash
# Spuštění v kontejneru
docker-compose -f docker-compose.dev.yml run --rm openclaw-dev bash

# Testování funkce
cd /app
node test-image-function.js
```

## 📊 Ladění

### Vizuální ladění obrázků

```bash
# V kontejneru
docker-compose -f docker-compose.dev.yml run --rm openclaw-dev bash

# Převod obrázku pro kontrolu
convert input.jpg -resize 200x200 preview.png
# Export z kontejneru
docker cp <container_id>:/app/preview.png ./preview.png
```

### Profilování

```bash
# CPU profilování
node --prof openclaw.mjs gateway

# Vizuální kontrola výkonu
htop
```

## 🎨 Workflows

### 1. Vývoj nového image toolu

```bash
# 1. Spuštění dev prostředí
docker-compose -f docker-compose.dev.yml run --rm openclaw-dev bash

# 2. Vytvoření nového souboru
vim src/tools/my-image-tool.ts

# 3. Testování
pnpm test src/tools/my-image-tool.test.ts

# 4. Build
pnpm build

# 5. Lokální testování gateway
pnpm dev
```

### 2. Optimalizace obrázků

```bash
# V kontejneru
# JPEG optimalizace
jpegoptim --max=80 --strip-all image.jpg

# PNG komprese
pngquant --quality=65-80 image.png

# WebP konverze
cwebp -q 80 image.jpg -o image.webp

# Batch processing
for img in *.jpg; do
  jpegoptim --max=80 "$img"
done
```

### 3. Computer vision experimenty

```python
# V kontejneru s Pythonem
import cv2
import numpy as np

# Načtení obrázku
img = cv2.imread('/app/test-image.jpg')

# Detekce hran
edges = cv2.Canny(img, 100, 200)

# Uložení výsledku
cv2.imwrite('/app/edges.jpg', edges)
```

## 🔌 Integrace s OpenClaw

### Přidání image skillu

```typescript
// skills/image-processor/SKILL.md
---
name: image-processor
description: Pokročilé zpracování obrázků pomocí libvips a OpenCV
---

Tento skill poskytuje nástroje pro:
- Resize a crop obrázků
- Detekci objektů
- Filtry a efekty
- Optimalizaci velikosti
```

## 📝 Poznámky

- **Velikost image**: ~2-3 GB (včetně všech knihoven)
- **Build time**: ~5-10 minut (při prvním buildu)
- **RAM doporučení**: 4GB+ pro komfortní development
- **Live reload**: Source kód je mountován jako volume

## 🆚 Rozdíly oproti produkci

| Vlastnost | Development | Production |
|-----------|-------------|------------|
| Velikost | ~2-3 GB | ~500 MB |
| Nástroje | Úplné | Minimální |
| Debugging | Ano | Ne |
| Source kód | Mountován | Zkopírován |
| Hot reload | Ano | Ne |

## 🐛 Troubleshooting

### Port konflikt
```bash
# Změna portů v docker-compose.dev.yml
ports:
  - "18900:18800"  # Místo 18800
```

### Nedostatek RAM
```bash
# Zvýšení limitu v docker-compose.dev.yml
deploy:
  resources:
    limits:
      memory: 8G
```

### Čistý restart
```bash
# Odstranění volumes a rebuild
docker-compose -f docker-compose.dev.yml down -v
docker-compose -f docker-compose.dev.yml build --no-cache
```

## 📚 Další zdroje

- [libvips documentation](https://www.libvips.org/)
- [Sharp (Node.js)](https://sharp.pixelplumbing.com/)
- [OpenCV Python](https://docs.opencv.org/4.x/)
- [ImageMagick](https://imagemagick.org/)
