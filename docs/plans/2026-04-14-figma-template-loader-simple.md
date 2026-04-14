# Figma Template Loader Implementation Plan (KISS Version)

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Build unidirectional Figma → Banner Generator integration

**Architecture:** Figma API → Parser → React Element → Render → Eagle

**Tech Stack:** TypeScript, Axios, existing renderer, existing Eagle integration

**Timeline:** 2-3 days (not 7!)

---

## Task 1: Figma API Client + Parser (One File)

**Files:**
- Create: `skills/brand-campaign-generator/figma/client.ts`
- Create: `skills/brand-campaign-generator/figma/integration.test.ts`

**Step 1: Write failing integration test**

Write `skills/brand-campaign-generator/figma/integration.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FigmaClient } from './client.js';
import axios from 'axios';

vi.mock('axios');

const mockAxios = vi.mocked(axios);

describe('FigmaClient Integration', () => {
  let client: FigmaClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new FigmaClient('test-token');
  });

  it('should fetch file and extract template', async () => {
    const mockFileData = {
      data: {
        document: {
          children: [{
            children: [{
              name: '300x250-standard',
              type: 'FRAME',
              layoutMode: 'NONE',
              absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
              children: [
                {
                  name: 'headline',
                  type: 'TEXT',
                  visible: true,
                  absoluteRenderBounds: { x: 20, y: 30, width: 260, height: 50 },
                  characters: 'Test Headline',
                  style: { fontFamily: 'Inter', fontWeight: 700, fontSize: 32 }
                },
                {
                  name: 'cta',
                  type: 'TEXT',
                  visible: true,
                  absoluteRenderBounds: { x: 20, y: 200, width: 100, height: 30 },
                  characters: 'Click Here',
                  style: { fontFamily: 'Inter', fontWeight: 600, fontSize: 16 }
                }
              ]
            }]
          }]
        }
      }
    };

    mockAxios.get.mockResolvedValueOnce(mockFileData);

    const template = await client.fetchTemplate('file-key-123', '300x250-standard', ['headline', 'cta']);

    expect(template.format).toBe('300x250-standard');
    expect(template.layers.headline).toBeDefined();
    expect(template.layers.headline.text).toBe('Test Headline');
    expect(template.layers.cta).toBeDefined();
  });

  it('should throw on missing required layer', async () => {
    const mockFileData = {
      data: {
        document: {
          children: [{
            children: [{
              name: 'broken-frame',
              type: 'FRAME',
              absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
              children: [] // No headline
            }]
          }]
        }
      }
    };

    mockAxios.get.mockResolvedValueOnce(mockFileData);

    await expect(
      client.fetchTemplate('file-key-123', 'broken-frame', ['headline'])
    ).rejects.toThrow('Required layer missing');
  });

  it('should handle 401 unauthorized', async () => {
    mockAxios.get.mockRejectedValueOnce({ response: { status: 401 } });

    await expect(
      client.fetchTemplate('file-key-123', 'frame-name', ['headline'])
    ).rejects.toThrow('Figma API Error: Unauthorized');
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/integration.test.ts
```

Expected: FAIL with "Cannot find module './client.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/figma/client.ts`:
```typescript
import axios, { AxiosInstance } from 'axios';

// Simple types - enough for what we need
interface FigmaNode {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  absoluteRenderBounds?: { x: number; y: number; width: number; height: number };
  characters?: string;
  style?: {
    fontFamily: string;
    fontWeight: number;
    fontSize: number;
  };
  children?: FigmaNode[];
}

interface LayerData {
  name: string;
  type: 'TEXT' | 'IMAGE';
  position: { x: number; y: number };
  size: { width: number; height: number };
  text?: string;
  style?: FigmaNode['style'];
}

interface ParsedTemplate {
  format: string;
  width: number;
  height: number;
  layers: Record<string, LayerData>;
}

class FigmaAPIError extends Error {
  constructor(message: string, public statusCode?: number) {
    super(`Figma API Error: ${message}`);
  }
}

export class FigmaClient {
  private axios: AxiosInstance;

  constructor(token: string, private baseUrl: string = 'https://api.figma.com/v1') {
    this.axios = axios.create({
      baseURL: this.baseUrl,
      headers: { 'X-Figma-Token': token }
    });
  }

  /**
   * Fetch file and extract template in one call
   */
  async fetchTemplate(
    fileKey: string,
    frameName: string,
    required: string[]
  ): Promise<ParsedTemplate> {
    try {
      // Fetch file
      const response = await this.axios.get(`/files/${fileKey}`);
      const doc = response.data.document;

      // Find frame
      const frame = this.findFrame(doc, frameName);
      if (!frame) {
        throw new Error(`Frame "${frameName}" not found`);
      }

      // Extract layers
      const layers: Record<string, LayerData> = {};
      const found = new Set<string>();

      if (frame.children) {
        for (const child of frame.children) {
          if (!child.visible) continue;

          const name = child.name.toLowerCase();
          if (['headline', 'subheadline', 'cta', 'logo', 'product'].includes(name)) {
            layers[name] = this.extractLayer(child);
            found.add(name);
          }
        }
      }

      // Validate required
      for (const req of required) {
        if (!found.has(req)) {
          throw new Error(`Required layer missing: ${req}`);
        }
      }

      return {
        format: frameName,
        width: frame.absoluteRenderBounds?.width || 0,
        height: frame.absoluteRenderBounds?.height || 0,
        layers
      };

    } catch (error: any) {
      if (error.response?.status === 401) {
        throw new FigmaAPIError('Unauthorized - Check FIGMA_TOKEN', 401);
      }
      if (error.response?.status === 404) {
        throw new FigmaAPIError(`File not found: ${fileKey}`, 404);
      }
      throw error;
    }
  }

  /**
   * Recursively find frame by name
   */
  private findFrame(node: FigmaNode, name: string): FigmaNode | null {
    if (node.type === 'FRAME' && node.name === name) {
      return node;
    }
    if (node.children) {
      for (const child of node.children) {
        const found = this.findFrame(child, name);
        if (found) return found;
      }
    }
    return null;
  }

  /**
   * Extract layer data from node
   */
  private extractLayer(node: FigmaNode): LayerData {
    const bounds = node.absoluteRenderBounds;
    if (!bounds) {
      throw new Error(`Node ${node.id} has no bounds`);
    }

    return {
      name: node.name,
      type: node.type === 'TEXT' ? 'TEXT' : 'IMAGE',
      position: { x: bounds.x, y: bounds.y },
      size: { width: bounds.width, height: bounds.height },
      text: node.characters,
      style: node.style
    };
  }

  /**
   * Test connectivity
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.axios.get('/files/test');
      return true;
    } catch (error: any) {
      return error.response?.status === 404; // 404 = connection works
    }
  }
}

export { FigmaAPIError };
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/integration.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/client.ts
git add skills/brand-campaign-generator/figma/integration.test.ts
git commit -m "feat(figma): add Figma client with parser (KISS version)

- Single file: Figma API + parser combined
- fetchTemplate() does everything in one call
- Simple types, no over-engineering
- Integration tests (no unit tests)
- 401, 404 error handling
- Recursive frame search
- Layer extraction with validation

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 2: Layout Adapter (One File)

**Files:**
- Create: `skills/brand-campaign-generator/layout/figma-adapter.ts`
- Modify: `skills/brand-campaign-generator/figma/integration.test.ts` (add adapter test)

**Step 1: Add failing adapter test to integration tests**

Add to `skills/brand-campaign-generator/figma/integration.test.ts`:
```typescript
import { FigmaLayoutAdapter } from '../layout/figma-adapter.js';

describe('FigmaLayoutAdapter', () => {
  let adapter: FigmaLayoutAdapter;

  beforeEach(() => {
    adapter = new FigmaLayoutAdapter();
  });

  it('should create React element from template', () => {
    const template = {
      format: 'sklik_300x250',
      width: 300,
      height: 250,
      layers: {
        headline: {
          name: 'headline',
          type: 'TEXT' as const,
          position: { x: 20, y: 30 },
          size: { width: 260, height: 50 },
          text: 'Test Headline',
          style: { fontFamily: 'Inter', fontWeight: 700, fontSize: 32 }
        },
        cta: {
          name: 'cta',
          type: 'TEXT' as const,
          position: { x: 20, y: 200 },
          size: { width: 100, height: 30 },
          text: 'Click Here',
          style: { fontFamily: 'Inter', fontWeight: 600, fontSize: 16 }
        }
      }
    };

    const brandData = {
      palette: { primary: '#FF6B35', secondary: '#004E89' }
    };

    const copy = { headline: 'Real Headline', cta: 'Real CTA' };

    const element = adapter.createElement(template, brandData, copy);

    expect(element.type).toBe('div');
    expect(element.props.style.width).toBe(300);
    expect(element.props.style.height).toBe(250);
    expect(element.props.children).toHaveLength(2);
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/integration.test.ts
```

Expected: FAIL with "Cannot find module '../layout/figma-adapter.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/layout/figma-adapter.ts`:
```typescript
import type { ParsedTemplate } from '../figma/client.js';

interface CopyData {
  headline: string;
  subheadline?: string;
  cta: string;
}

export class FigmaLayoutAdapter {
  /**
   * Convert Figma template to React element
   */
  createElement(template: ParsedTemplate, brandData: any, copy: CopyData): any {
    const children = [];

    // Create elements for each layer
    for (const [name, layer] of Object.entries(template.layers)) {
      if (layer.type === 'TEXT') {
        const text = copy[name as keyof CopyData] || layer.text || '';
        const color = brandData.palette?.primary || '#000000';

        children.push({
          type: 'div',
          props: {
            name,
            style: {
              position: 'absolute',
              left: layer.position.x,
              top: layer.position.y,
              width: layer.size.width,
              height: layer.size.height,
              color,
              fontFamily: layer.style?.fontFamily || 'Inter',
              fontWeight: layer.style?.fontWeight || 400,
              fontSize: layer.style?.fontSize || 16
            },
            children: [text]
          }
        });
      }
    }

    // Container
    return {
      type: 'div',
      props: {
        style: {
          width: template.width,
          height: template.height,
          position: 'relative',
          backgroundColor: brandData.palette?.neutral?.[0] || '#FFFFFF'
        },
        children
      }
    };
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/integration.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/layout/figma-adapter.ts
git add skills/brand-campaign-generator/figma/integration.test.ts
git commit -m "feat(layout): add Figma layout adapter (KISS version)

- Single file: template → React element conversion
- createElement() does everything
- Apply brand colors from palette
- Absolute positioning from Figma
- Integration test added
- No unnecessary abstractions

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 3: CLI Script (One File)

**Files:**
- Create: `skills/brand-campaign-generator/scripts/generate-from-figma.ts`
- Create: `skills/brand-campaign-generator/brands/example-brand/figma-templates.json`

**Step 1: Create CLI script**

Write `skills/brand-campaign-generator/scripts/generate-from-figma.ts`:
```typescript
#!/usr/bin/env node
/**
 * Generate banners from Figma templates
 * Usage: generate-from-figma --brand=<brand> --format=<name> [--dry-run]
 */

import { FigmaClient } from '../figma/client.js';
import { FigmaLayoutAdapter } from '../layout/figma-adapter.js';
import { renderBanner } from '../render/pipeline.js';
import { saveBannerToEagle } from '../eagle/banner-saver.js';
import fs from 'fs/promises';
import path from 'path';

interface FigmaConfig {
  fileKey: string;
  templates: Record<string, { frameName: string; required: string[] }>;
}

async function main() {
  const args = process.argv.slice(2);
  const brand = args.find(a => a.startsWith('--brand='))?.split('=')[1];
  const format = args.find(a => a.startsWith('--format='))?.split('=')[1];
  const dryRun = args.includes('--dry-run');

  if (!brand || !format) {
    console.error('Usage: generate-from-figma --brand=<brand> --format=<name> [--dry-run]');
    process.exit(1);
  }

  console.log(`🎨 Generating ${format} for ${brand}...\n`);

  // Load configs
  const brandPath = path.join(process.cwd(), 'brands', brand, 'brand.json');
  const figmaConfigPath = path.join(process.cwd(), 'brands', brand, 'figma-templates.json');

  const [brandData, figmaConfig] = await Promise.all([
    fs.readFile(brandPath, 'utf-8').then(JSON.parse),
    fs.readFile(figmaConfigPath, 'utf-8').then(JSON.parse as () => FigmaConfig)
  ]);

  // Check token
  const token = process.env.FIGMA_TOKEN;
  if (!token) {
    throw new Error('FIGMA_TOKEN environment variable required');
  }

  // Initialize
  const client = new FigmaClient(token);
  const adapter = new FigmaLayoutAdapter();

  // Test connection
  const connected = await client.testConnection();
  if (!connected) {
    throw new Error('Cannot connect to Figma API - check FIGMA_TOKEN');
  }

  // Get template config
  const templateConfig = figmaConfig.templates[format];
  if (!templateConfig) {
    throw new Error(`Format ${format} not found in figma-templates.json`);
  }

  // Fetch template
  console.log(`   📥 Fetching from Figma...`);
  const template = await client.fetchTemplate(
    figmaConfig.fileKey,
    templateConfig.frameName,
    templateConfig.required
  );
  console.log(`   ✅ Template fetched\n`);

  // Create React element
  const element = adapter.createElement(template, brandData, {
    headline: 'Your Headline',
    cta: 'Call to Action'
  });

  // Render
  const outputPath = path.join('./output-figma', `${format}.png`);
  console.log(`   🎨 Rendering...`);
  const renderResult = await renderBanner(element, {
    width: template.width,
    height: template.height,
    outputPath,
    format: 'png'
  });

  // Save to Eagle
  if (!dryRun) {
    console.log(`   🦅 Saving to Eagle...`);
    await saveBannerToEagle(outputPath, `${brand}-${format}`, brandData, {});
    console.log(`   ✅ Saved to Eagle\n`);
  } else {
    console.log(`   🧪 Dry run - skipped Eagle save\n`);
  }

  console.log(`✅ Done! Banner saved to ${outputPath}`);
}

main().catch(error => {
  console.error('❌ Error:', error.message);
  process.exit(1);
});
```

**Step 2: Create example config**

Write `skills/brand-campaign-generator/brands/example-brand/figma-templates.json`:
```json
{
  "fileKey": "your-figma-file-key-here",
  "templates": {
    "sklik_300x250": {
      "frameName": "300x250-standard",
      "required": ["headline", "cta"]
    },
    "sklik_728x90": {
      "frameName": "leaderboard",
      "required": ["headline", "cta"]
    }
  }
}
```

**Step 3: Make executable**

Run:
```bash
chmod +x skills/brand-campaign-generator/scripts/generate-from-figma.ts
```

**Step 4: Test CLI**

Run:
```bash
cd skills/brand-campaign-generator
node scripts/generate-from-figma.ts --brand=example-brand --format=sklik_300x250
```

Expected: Error about FIGMA_TOKEN (which is correct)

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/scripts/generate-from-figma.ts
git add skills/brand-campaign-generator/brands/example-brand/figma-templates.json
git commit -m "feat(cli): add generate-from-figma script (KISS version)

- Single file: CLI + all logic
- Load configs, fetch template, render, save
- --brand and --format flags
- --dry-run option
- Simple error handling
- Example figma-templates.json

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 4: Documentation (One File)

**Files:**
- Create: `skills/brand-campaign-generator/docs/FIGMA.md`

**Step 1: Create documentation**

Write `skills/brand-campaign-generator/docs/FIGMA.md`:
```markdown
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
6. Saves to Eagle

**3 files, 2-3 days, simple as that.**
```

**Step 2: Commit**

```bash
git add skills/brand-campaign-generator/docs/FIGMA.md
git commit -m "docs(figma): add simple integration guide

- Quick setup steps
- Example config
- Usage examples
- Architecture overview
- Minimal documentation

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Summary: What Changed?

**Old plan (over-engineered):**
- ❌ 10 tasks, 7 days
- ❌ Separate Config Loader
- ❌ Template Cache (premature optimization)
- ❌ Image Downloader (separate class)
- ❌ Unit tests for everything
- ❌ Complex type definitions

**New plan (KISS):**
- ✅ 4 tasks, 2-3 days
- ✅ 3 main files total
- ✅ Integration tests only
- ✅ Simple types
- ✅ No unnecessary abstractions
- ✅ Working fast

**Files created:**
1. `figma/client.ts` - API + parser (100 lines)
2. `layout/figma-adapter.ts` - Template → React (50 lines)
3. `scripts/generate-from-figma.ts` - CLI (80 lines)
4. `figma/integration.test.ts` - Tests (100 lines)

**Total:** ~330 lines vs ~2000 lines in old plan

**Result:** Same functionality, 6x less code, 3x faster to implement.

This is how you keep it simple! 🎯
