# Figma Integration

Quick setup for generating banners from Figma templates.

## Setup

1. **Get Figma Token**
   - Figma → Settings → Personal Access Tokens
   - Create token (free tier works)
   - `export FIGMA_TOKEN=figma_xxxxx`

2. **Create Figma File**
   - Make frames for each format (e.g., "300x250-standard")
   - Add named layers: `headline`, `cta`, `logo`, `product`
   - Use absolute positioning

3. **Configure Brand**
   - Create `brands/{brand}/figma-templates.json`:
   ```json
   {
     "fileKey": "abc123",
     "templates": {
       "sklik_300x250": {
         "frameName": "300x250-standard",
         "required": ["headline", "cta"]
       }
     }
   }
   ```

4. **Get fileKey from URL**: `figma.com/file/{fileKey}/...`

## Usage

```bash
# Generate single format
generate-from-figma --brand=emailmachine --format=sklik_300x250

# Dry run (no Eagle save)
generate-from-figma --brand=emailmachine --format=sklik_300x250 --dry-run
```

## How It Works

1. Fetches file from Figma API
2. Finds frame by name
3. Extracts layer positions
4. Creates React elements with brand styles
5. Renders via Satori
6. Saves to Eagle (coming soon)

**3 files, 2-3 days, simple as that.**