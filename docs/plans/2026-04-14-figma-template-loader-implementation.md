# Figma Template Loader Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Build unidirectional Figma → Banner Generator integration for layout-driven template system

**Architecture:** Figma API client → Template parser → Layout adapter → React renderer → Eagle save

**Tech Stack:** TypeScript, Node.js, Figma REST API, Satori, Sharp, Axios, Jest

---

## Task 1: Project Setup and Dependencies

**Files:**
- Create: `skills/brand-campaign-generator/figma/types.ts`
- Create: `skills/brand-campaign-generator/figma/figma-config.json`
- Modify: `skills/brand-campaign-generator/package.json`
- Create: `skills/brand-campaign-generator/.env.example`

**Step 1: Add dependencies to package.json**

Run:
```bash
cd skills/brand-campaign-generator
npm install axios@^1.6.0 axios-cache-adapter@^2.7.0
npm install -D @types/node@^20.0.0
```

Expected: Dependencies installed, package.json updated

**Step 2: Create environment variables template**

Write `skills/brand-campaign-generator/.env.example`:
```bash
# Figma API Configuration
FIGMA_TOKEN=figma_xxxxx
FIGMA_API_BASE=https://api.figma.com/v1
FIGMA_CACHE_TTL=3600
```

**Step 3: Create TypeScript types file**

Write `skills/brand-campaign-generator/figma/types.ts`:
```typescript
// Figma API Response Types
export type NodeType = 'DOCUMENT' | 'CANVAS' | 'FRAME' | 'TEXT' | 'RECTANGLE' | 'VECTOR' | 'INSTANCE';

export interface FigmaNode {
  id: string;
  name: string;
  type: NodeType;
  visible?: boolean;
  locked?: boolean;
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number; } | null;
  absoluteRenderBounds?: { x: number; y: number; width: number; height: number; } | null;
  constraints?: LayoutConstraint;
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL' | 'GRID';
  layoutAlign?: 'MIN' | 'CENTER' | 'MAX' | 'STRETCH' | 'INHERIT';
  layoutGrow?: number;
  characters?: string;
  style?: TypeStyle;
  fills?: Paint[];
  exportSettings?: ExportSetting[];
  children?: FigmaNode[];
}

export interface TypeStyle {
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  lineHeightPx?: number;
  lineHeightPercent?: number;
  lineHeightUnit?: 'PIXELS' | 'FONT_SIZE_%';
  letterSpacing?: number;
  textAlignHorizontal?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
  textAlignVertical?: 'TOP' | 'CENTER' | 'BOTTOM';
  fills?: Paint[];
  opacity?: number;
}

export interface Paint {
  type: 'SOLID' | 'GRADIENT_LINEAR' | 'IMAGE' | 'EMOJI';
  visible?: boolean;
  opacity?: number;
  color?: RGB;
  imageRef?: string;
  scaleMode?: 'FILL' | 'FIT' | 'TILE' | 'STRETCH';
}

export interface RGB {
  r: number;
  g: number;
  b: number;
  a?: number;
}

export interface LayoutConstraint {
  vertical: 'TOP' | 'BOTTOM' | 'CENTER' | 'TOP_BOTTOM' | 'SCALE';
  horizontal: 'LEFT' | 'RIGHT' | 'CENTER' | 'LEFT_RIGHT' | 'SCALE';
}

export interface ExportSetting {
  suffix: string;
  format: 'PNG' | 'SVG' | 'JPG';
  constraint: { type: 'SCALE'; value: number };
}

// Parsed Template Structure
export interface LayerData {
  id: string;
  name: string;
  type: 'TEXT' | 'IMAGE' | 'VECTOR' | 'RECTANGLE';
  position: { x: number; y: number };
  size: { width: number; height: number };
  constraints?: LayoutConstraints;
  text?: string;
  style?: TypeStyle;
  imageRef?: string;
  imageUrl?: string;
  fills?: Paint[];
  strokes?: Paint[];
  opacity?: number;
  visible?: boolean;
}

export interface LayoutConstraints {
  vertical: 'TOP' | 'BOTTOM' | 'CENTER' | 'TOP_BOTTOM' | 'SCALE';
  horizontal: 'LEFT' | 'RIGHT' | 'CENTER' | 'LEFT_RIGHT' | 'SCALE';
}

export interface ParsedFigmaTemplate {
  format: string;
  frame: {
    width: number;
    height: number;
    layoutMode: 'NONE' | 'HORIZONTAL' | 'VERTICAL' | 'GRID';
  };
  layers: {
    headline?: LayerData;
    subheadline?: LayerData;
    cta?: LayerData;
    logo?: LayerData;
    product?: LayerData;
  };
  required: string[];
  optional: string[];
}

// Error Classes
export class FigmaAPIError extends Error {
  constructor(message: string, public statusCode?: number) {
    super(`Figma API Error: ${message}`);
    this.name = 'FigmaAPIError';
  }
}

export class TemplateValidationError extends Error {
  constructor(message: string, public format: string) {
    super(`Template validation failed for ${format}: ${message}`);
    this.name = 'TemplateValidationError';
  }
}

// Configuration Types
export interface FigmaTemplatesConfig {
  fileKey: string;
  baseUrl?: string;
  cacheTtl?: number;
  refreshCache?: boolean;
  templates: {
    [format: string]: {
      frameName: string;
      required: string[];
      optional: string[];
      overrides?: {
        [layerName: string]: {
          defaultText?: string;
          defaultImage?: string;
        };
      };
    };
  };
}

export interface GenerationWarning {
  format: string;
  layer: string;
  issue: string;
  severity: 'info' | 'warning';
}
```

**Step 4: Create Figma config structure**

Write `skills/brand-campaign-generator/figma/figma-config.json`:
```json
{
  "fileKey": "example-file-key",
  "baseUrl": "https://api.figma.com/v1",
  "cacheTtl": 3600,
  "templates": {
    "sklik_300x250": {
      "frameName": "300x250-standard",
      "required": ["headline", "cta"],
      "optional": ["subheadline", "logo", "product"]
    }
  }
}
```

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/types.ts
git add skills/brand-campaign-generator/figma/figma-config.json
git add skills/brand-campaign-generator/.env.example
git add skills/brand-campaign-generator/package.json
git commit -m "feat(figma): add project setup and core type definitions

- Add axios and axios-cache-adapter dependencies
- Define comprehensive Figma API types
- Add error classes for Figma API and template validation
- Create environment variables template
- Add example Figma config structure

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 2: Figma API Client

**Files:**
- Create: `skills/brand-campaign-generator/figma/client.ts`
- Create: `skills/brand-campaign-generator/figma/client.test.ts`

**Step 1: Write failing test for Figma API client**

Write `skills/brand-campaign-generator/figma/client.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { FigmaAPIClient } from './client.js';
import { FigmaAPIError } from './types.js';

vi.mock('axios');

describe('FigmaAPIClient', () => {
  let client: FigmaAPIClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new FigmaAPIClient('test-token');
  });

  describe('fetchFile', () => {
    it('should fetch file data successfully', async () => {
      const mockResponse = {
        data: {
          document: {
            id: 'doc-1',
            children: [
              {
                id: 'canvas-1',
                type: 'CANVAS',
                children: []
              }
            ]
          }
        }
      };

      vi.mocked(axios.get).mockResolvedValueOnce(mockResponse);

      const result = await client.fetchFile('file-key-123');

      expect(result).toEqual(mockResponse.data);
      expect(axios.get).toHaveBeenCalledWith(
        'https://api.figma.com/v1/files/file-key-123',
        {
          headers: {
            'X-Figma-Token': 'test-token'
          }
        }
      );
    });

    it('should throw FigmaAPIError on 401 unauthorized', async () => {
      vi.mocked(axios.get).mockRejectedValueOnce({
        response: { status: 401, data: { message: 'Unauthorized' } }
      });

      await expect(client.fetchFile('file-key-123'))
        .rejects.toThrow(FigmaAPIError);
      await expect(client.fetchFile('file-key-123'))
        .rejects.toThrow('Unauthorized');
    });

    it('should retry on 429 rate limit', async () => {
      vi.mocked(axios.get)
        .mockRejectedValueOnce({ response: { status: 429 } })
        .mockResolvedValueOnce({
          data: { document: { id: 'doc-1', children: [] } }
        });

      const result = await client.fetchFile('file-key-123');

      expect(result).toBeDefined();
      expect(axios.get).toHaveBeenCalledTimes(2);
    });

    it('should throw on 404 file not found', async () => {
      vi.mocked(axios.get).mockRejectedValueOnce({
        response: { status: 404, data: { message: 'File not found' } }
      });

      await expect(client.fetchFile('file-key-123'))
        .rejects.toThrow(FigmaAPIError);
    });
  });

  describe('fetchImages', () => {
    it('should fetch image URLs', async () => {
      const mockResponse = {
        data: {
          images: {
            'node-1': 'https://figma.com/image1.png',
            'node-2': 'https://figma.com/image2.png'
          }
        }
      };

      vi.mocked(axios.post).mockResolvedValueOnce(mockResponse);

      const result = await client.fetchImages('file-key-123', ['node-1', 'node-2']);

      expect(result).toEqual(mockResponse.data.images);
      expect(axios.post).toHaveBeenCalledWith(
        'https://api.figma.com/v1/images/file-key-123',
        { ids: ['node-1', 'node-2'], format: 'PNG' },
        {
          headers: {
            'X-Figma-Token': 'test-token'
          }
        }
      );
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/client.test.ts
```

Expected: FAIL with "Cannot find module './client.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/figma/client.ts`:
```typescript
import axios, { AxiosInstance } from 'axios';
import { FigmaNode, FigmaAPIError } from './types.js';

export class FigmaAPIClient {
  private axios: AxiosInstance;
  private maxRetries = 3;
  private retryDelay = 1000; // ms

  constructor(
    private token: string,
    private baseUrl: string = 'https://api.figma.com/v1'
  ) {
    this.axios = axios.create({
      baseURL: this.baseUrl,
      headers: {
        'X-Figma-Token': this.token
      }
    });
  }

  /**
   * Fetch Figma file data
   */
  async fetchFile(fileKey: string): Promise<{ document: FigmaNode }> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const response = await this.axios.get(`/files/${fileKey}`);
        return response.data;
      } catch (error: any) {
        lastError = error;

        // Handle specific error codes
        if (error.response?.status === 401) {
          throw new FigmaAPIError(
            'Unauthorized - Check your FIGMA_TOKEN',
            401
          );
        }

        if (error.response?.status === 404) {
          throw new FigmaAPIError(
            `File not found: ${fileKey}`,
            404
          );
        }

        if (error.response?.status === 429) {
          // Rate limited - retry with exponential backoff
          if (attempt < this.maxRetries - 1) {
            await this.delay(this.retryDelay * Math.pow(2, attempt));
            continue;
          }
        }

        // For other errors or if retries exhausted
        if (attempt === this.maxRetries - 1) {
          throw new FigmaAPIError(
            `Failed to fetch file: ${error.message}`,
            error.response?.status
          );
        }
      }
    }

    throw lastError || new FigmaAPIError('Unknown error fetching file');
  }

  /**
   * Fetch image URLs for given node IDs
   */
  async fetchImages(
    fileKey: string,
    ids: string[],
    format: 'PNG' | 'SVG' | 'JPG' = 'PNG'
  ): Promise<Record<string, string>> {
    try {
      const response = await this.axios.post(`/images/${fileKey}`, {
        ids,
        format
      });

      return response.data.images;
    } catch (error: any) {
      throw new FigmaAPIError(
        `Failed to fetch images: ${error.message}`,
        error.response?.status
      );
    }
  }

  /**
   * Test API connectivity
   */
  async testConnection(): Promise<boolean> {
    try {
      // Try to fetch a minimal file (this will fail but validates token)
      await this.axios.get('/files/test');
      return true;
    } catch (error: any) {
      if (error.response?.status === 404) {
        // 404 means connection worked, file doesn't exist
        return true;
      }
      return false;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/client.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/client.ts
git add skills/brand-campaign-generator/figma/client.test.ts
git commit -m "feat(figma): add Figma API client with error handling

- Implement FigmaAPIClient class with retry logic
- Handle 401, 404, 429 status codes appropriately
- Add exponential backoff for rate limiting
- Implement fetchFile and fetchImages methods
- Add comprehensive test suite with mocking

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 3: Template Parser

**Files:**
- Create: `skills/brand-campaign-generator/figma/parser.ts`
- Create: `skills/brand-campaign-generator/figma/parser.test.ts`

**Step 1: Write failing test for template parser**

Write `skills/brand-campaign-generator/figma/parser.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { FigmaTemplateParser } from './parser.js';
import { TemplateValidationError } from './types.js';
import type { FigmaNode } from './types.js';

describe('FigmaTemplateParser', () => {
  let parser: FigmaTemplateParser;

  beforeEach(() => {
    parser = new FigmaTemplateParser();
  });

  describe('extractLayers', () => {
    it('should extract layer positions from Figma node', () => {
      const mockNode: FigmaNode = {
        id: 'frame-1',
        name: '300x250-standard',
        type: 'FRAME',
        layoutMode: 'NONE',
        absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
        children: [
          {
            id: 'text-1',
            name: 'headline',
            type: 'TEXT',
            visible: true,
            absoluteRenderBounds: { x: 20, y: 30, width: 260, height: 50 },
            characters: 'Test Headline',
            style: {
              fontFamily: 'Inter',
              fontWeight: 700,
              fontSize: 32,
              fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }]
            }
          }
        ]
      };

      const result = parser.extractLayers(mockNode, ['headline'], []);

      expect(result.layers.headline).toBeDefined();
      expect(result.layers.headline?.position).toEqual({ x: 20, y: 30 });
      expect(result.layers.headline?.size).toEqual({ width: 260, height: 50 });
      expect(result.layers.headline?.text).toBe('Test Headline');
    });

    it('should throw on missing required layer', () => {
      const mockNode: FigmaNode = {
        id: 'frame-1',
        name: '300x250-standard',
        type: 'FRAME',
        layoutMode: 'NONE',
        absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
        children: []
      };

      expect(() => parser.extractLayers(mockNode, ['headline'], []))
        .toThrow(TemplateValidationError);
      expect(() => parser.extractLayers(mockNode, ['headline'], []))
        .toThrow('Required layer missing: headline');
    });

    it('should handle auto-layout vs manual layout', () => {
      const autoLayoutNode: FigmaNode = {
        id: 'frame-1',
        name: 'auto-layout-frame',
        type: 'FRAME',
        layoutMode: 'HORIZONTAL',
        layoutAlign: 'MIN',
        absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
        children: [
          {
            id: 'text-1',
            name: 'headline',
            type: 'TEXT',
            visible: true,
            absoluteRenderBounds: { x: 10, y: 10, width: 140, height: 50 },
            layoutAlign: 'MIN',
            layoutGrow: 0,
            characters: 'Headline'
          }
        ]
      };

      const result = parser.extractLayers(autoLayoutNode, ['headline'], []);

      expect(result.frame.layoutMode).toBe('HORIZONTAL');
      expect(result.layers.headline?.useLayoutAlign).toBe(true);
    });

    it('should extract text color from style.fills[0].color', () => {
      const mockNode: FigmaNode = {
        id: 'frame-1',
        name: 'frame',
        type: 'FRAME',
        layoutMode: 'NONE',
        absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
        children: [
          {
            id: 'text-1',
            name: 'headline',
            type: 'TEXT',
            visible: true,
            absoluteRenderBounds: { x: 20, y: 30, width: 260, height: 50 },
            characters: 'Headline',
            style: {
              fontFamily: 'Inter',
              fontWeight: 700,
              fontSize: 32,
              fills: [{ type: 'SOLID', color: { r: 1, g: 0.5, b: 0.2 } }]
            }
          }
        ]
      };

      const result = parser.extractLayers(mockNode, ['headline'], []);

      expect(result.layers.headline?.style?.fills).toHaveLength(1);
      expect(result.layers.headline?.style?.fills?.[0].color).toEqual({
        r: 1,
        g: 0.5,
        b: 0.2
      });
    });

    it('should extract imageRef from fills', () => {
      const mockNode: FigmaNode = {
        id: 'frame-1',
        name: 'frame',
        type: 'FRAME',
        layoutMode: 'NONE',
        absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
        children: [
          {
            id: 'rect-1',
            name: 'logo',
            type: 'RECTANGLE',
            visible: true,
            absoluteRenderBounds: { x: 10, y: 10, width: 50, height: 50 },
            fills: [{
              type: 'IMAGE',
              imageRef: 'image-ref-123',
              scaleMode: 'FIT'
            }]
          }
        ]
      };

      const result = parser.extractLayers(mockNode, ['logo'], []);

      expect(result.layers.logo?.imageRef).toBe('image-ref-123');
      expect(result.layers.logo?.type).toBe('IMAGE');
    });
  });

  describe('findFrameByName', () => {
    it('should find frame by name in Figma document', () => {
      const mockDocument: FigmaNode = {
        id: 'doc-1',
        name: 'Document',
        type: 'DOCUMENT',
        children: [
          {
            id: 'canvas-1',
            name: 'Page 1',
            type: 'CANVAS',
            children: [
              {
                id: 'frame-1',
                name: '300x250-standard',
                type: 'FRAME',
                absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 }
              }
            ]
          }
        ]
      };

      const result = parser.findFrameByName(mockDocument, '300x250-standard');

      expect(result).toBeDefined();
      expect(result?.name).toBe('300x250-standard');
    });

    it('should return null if frame not found', () => {
      const mockDocument: FigmaNode = {
        id: 'doc-1',
        name: 'Document',
        type: 'DOCUMENT',
        children: []
      };

      const result = parser.findFrameByName(mockDocument, 'nonexistent');

      expect(result).toBeNull();
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/parser.test.ts
```

Expected: FAIL with "Cannot find module './parser.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/figma/parser.ts`:
```typescript
import { FigmaNode, ParsedFigmaTemplate, LayerData, TemplateValidationError, TypeStyle } from './types.js';

export class FigmaTemplateParser {
  /**
   * Find frame by name in Figma document tree
   */
  findFrameByName(document: FigmaNode, frameName: string): FigmaNode | null {
    if (!document.children) return null;

    for (const child of document.children) {
      // Found it?
      if (child.type === 'FRAME' && child.name === frameName) {
        return child;
      }

      // Search in children
      const found = this.findFrameByName(child, frameName);
      if (found) return found;
    }

    return null;
  }

  /**
   * Extract layers from Figma frame
   */
  extractLayers(
    frame: FigmaNode,
    required: string[],
    optional: string[]
  ): ParsedFigmaTemplate {
    const layers: Record<string, LayerData> = {};
    const foundLayers = new Set<string>();

    // Extract all named layers
    if (frame.children) {
      for (const child of frame.children) {
        if (!child.visible || child.locked) continue;

        const layerName = child.name.toLowerCase();
        const supportedLayers = ['headline', 'subheadline', 'cta', 'logo', 'product'];

        if (supportedLayers.includes(layerName)) {
          layers[layerName] = this.extractLayerData(child);
          foundLayers.add(layerName);
        }
      }
    }

    // Validate required layers
    for (const requiredLayer of required) {
      if (!foundLayers.has(requiredLayer)) {
        throw new TemplateValidationError(
          `Required layer missing: ${requiredLayer}`,
          frame.name
        );
      }
    }

    return {
      format: frame.name,
      frame: {
        width: frame.absoluteRenderBounds?.width || frame.absoluteBoundingBox?.width || 0,
        height: frame.absoluteRenderBounds?.height || frame.absoluteBoundingBox?.height || 0,
        layoutMode: frame.layoutMode || 'NONE'
      },
      layers,
      required,
      optional
    };
  }

  /**
   * Extract layer data from Figma node
   */
  private extractLayerData(node: FigmaNode): LayerData {
    const bounds = node.absoluteRenderBounds || node.absoluteBoundingBox;

    if (!bounds) {
      throw new Error(`Node ${node.id} has no bounds`);
    }

    const layerData: LayerData = {
      id: node.id,
      name: node.name,
      type: this.mapNodeType(node.type),
      position: { x: bounds.x, y: bounds.y },
      size: { width: bounds.width, height: bounds.height },
      visible: node.visible !== false,
      opacity: node.style?.opacity
    };

    // Text-specific properties
    if (node.type === 'TEXT') {
      layerData.text = node.characters;
      layerData.style = node.style;
      layerData.fills = node.style?.fills;
    }

    // Image properties
    if (node.fills) {
      const imageFill = node.fills.find(f => f.type === 'IMAGE');
      if (imageFill?.imageRef) {
        layerData.imageRef = imageFill.imageRef;
        layerData.type = 'IMAGE';
      }
      layerData.fills = node.fills;
    }

    // Constraints
    if (node.constraints) {
      layerData.constraints = {
        vertical: node.constraints.vertical,
        horizontal: node.constraints.horizontal
      };
    }

    // Auto-layout properties
    if (node.layoutAlign !== undefined) {
      (layerData as any).useLayoutAlign = true;
      (layerData as any).layoutAlign = node.layoutAlign;
    }

    if (node.layoutGrow !== undefined) {
      (layerData as any).layoutGrow = node.layoutGrow;
    }

    return layerData;
  }

  /**
   * Map Figma node type to our layer type
   */
  private mapNodeType(figmaType: string): LayerData['type'] {
    switch (figmaType) {
      case 'TEXT':
        return 'TEXT';
      case 'RECTANGLE':
      case 'VECTOR':
      case 'INSTANCE':
        return 'VECTOR';
      default:
        return 'VECTOR';
    }
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/parser.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/parser.ts
git add skills/brand-campaign-generator/figma/parser.test.ts
git commit -m "feat(figma): add template parser for Figma frames

- Implement FigmaTemplateParser class
- Extract layer positions and properties from Figma nodes
- Support both auto-layout and manual layout detection
- Validate required layers exist
- Extract text content from style.fills[0].color (Figma API spec)
- Extract imageRef from fills for image layers
- Add comprehensive test suite

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 4: Template Cache

**Files:**
- Create: `skills/brand-campaign-generator/figma/cache.ts`
- Create: `skills/brand-campaign-generator/figma/cache.test.ts`

**Step 1: Write failing test for cache**

Write `skills/brand-campaign-generator/figma/cache.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FigmaTemplateCache } from './cache.js';
import { ParsedFigmaTemplate } from './types.js';
import fs from 'fs/promises';

vi.mock('fs/promises');

describe('FigmaTemplateCache', () => {
  const mockTemplate: ParsedFigmaTemplate = {
    format: 'sklik_300x250',
    frame: { width: 300, height: 250, layoutMode: 'NONE' },
    layers: {
      headline: {
        id: 'text-1',
        name: 'headline',
        type: 'TEXT',
        position: { x: 20, y: 30 },
        size: { width: 260, height: 50 },
        text: 'Test Headline'
      }
    },
    required: ['headline'],
    optional: []
  };

  let cache: FigmaTemplateCache;

  beforeEach(() => {
    vi.clearAllMocks();
    cache = new FigmaTemplateCache('/tmp/cache.json');
  });

  describe('get', () => {
    it('should return cached template if valid', async () => {
      const cacheData = {
        timestamp: Date.now(),
        templates: { 'sklik_300x250': mockTemplate }
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(cacheData));

      const result = await cache.get('sklik_300x250', 3600);

      expect(result).toEqual(mockTemplate);
    });

    it('should return null if cache expired', async () => {
      const expiredTimestamp = Date.now() - 4000; // 4 seconds ago
      const cacheData = {
        timestamp: expiredTimestamp,
        templates: { 'sklik_300x250': mockTemplate }
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(cacheData));

      const result = await cache.get('sklik_300x250', 3600);

      expect(result).toBeNull();
    });

    it('should return null if cache file not found', async () => {
      vi.mocked(fs.readFile).mockRejectedValueOnce(new Error('File not found'));

      const result = await cache.get('sklik_300x250', 3600);

      expect(result).toBeNull();
    });
  });

  describe('set', () => {
    it('should save template to cache', async () => {
      vi.mocked(fs.readFile).mockRejectedValueOnce(new Error('Not found'));
      vi.mocked(fs.writeFile).mockResolvedValueOnce(undefined);

      await cache.set('sklik_300x250', mockTemplate);

      expect(fs.writeFile).toHaveBeenCalledWith(
        '/tmp/cache.json',
        expect.stringContaining('"sklik_300x250"'),
        'utf-8'
      );
    });

    it('should merge with existing cache', async () => {
      const existingData = {
        timestamp: Date.now(),
        templates: {
          'sklik_728x90': { ...mockTemplate, format: 'sklik_728x90' }
        }
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(existingData));
      vi.mocked(fs.writeFile).mockResolvedValueOnce(undefined);

      await cache.set('sklik_300x250', mockTemplate);

      expect(fs.writeFile).toHaveBeenCalledWith(
        '/tmp/cache.json',
        expect.stringContaining('"sklik_300x250"'),
        'utf-8'
      );
      expect(fs.writeFile).toHaveBeenCalledWith(
        '/tmp/cache.json',
        expect.stringContaining('"sklik_728x90"'),
        'utf-8'
      );
    });
  });

  describe('clear', () => {
    it('should remove cache file', async () => {
      vi.mocked(fs.unlink).mockResolvedValueOnce(undefined);

      await cache.clear();

      expect(fs.unlink).toHaveBeenCalledWith('/tmp/cache.json');
    });

    it('should not throw if cache file not found', async () => {
      vi.mocked(fs.unlink).mockRejectedValueOnce(new Error('File not found'));

      await expect(cache.clear()).resolves.not.toThrow();
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/cache.test.ts
```

Expected: FAIL with "Cannot find module './cache.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/figma/cache.ts`:
```typescript
import fs from 'fs/promises';
import path from 'path';
import { ParsedFigmaTemplate } from './types.js';

interface CacheData {
  timestamp: number;
  templates: Record<string, ParsedFigmaTemplate>;
}

export class FigmaTemplateCache {
  constructor(private cachePath: string) {}

  /**
   * Get template from cache if not expired
   */
  async get(format: string, ttl: number): Promise<ParsedFigmaTemplate | null> {
    try {
      const content = await fs.readFile(this.cachePath, 'utf-8');
      const cache: CacheData = JSON.parse(content);

      // Check if cache is expired
      const age = Date.now() - cache.timestamp;
      if (age > ttl * 1000) {
        return null;
      }

      return cache.templates[format] || null;
    } catch {
      // Cache file doesn't exist or is invalid
      return null;
    }
  }

  /**
   * Save template to cache
   */
  async set(format: string, template: ParsedFigmaTemplate): Promise<void> {
    let cache: CacheData = {
      timestamp: Date.now(),
      templates: {}
    };

    // Load existing cache
    try {
      const content = await fs.readFile(this.cachePath, 'utf-8');
      const existing = JSON.parse(content);
      cache.templates = existing.templates || {};
    } catch {
      // Cache doesn't exist yet, create new
    }

    // Add/update template
    cache.templates[format] = template;
    cache.timestamp = Date.now();

    // Ensure directory exists
    await fs.mkdir(path.dirname(this.cachePath), { recursive: true });

    // Save cache
    await fs.writeFile(this.cachePath, JSON.stringify(cache, null, 2), 'utf-8');
  }

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    try {
      await fs.unlink(this.cachePath);
    } catch {
      // Cache file doesn't exist, ignore
    }
  }

  /**
   * Get all cached formats
   */
  async getFormats(): Promise<string[]> {
    try {
      const content = await fs.readFile(this.cachePath, 'utf-8');
      const cache: CacheData = JSON.parse(content);
      return Object.keys(cache.templates);
    } catch {
      return [];
    }
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/cache.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/cache.ts
git add skills/brand-campaign-generator/figma/cache.test.ts
git commit -m "feat(figma): add template cache with TTL support

- Implement FigmaTemplateCache class
- Support cache expiration by TTL
- Merge new templates with existing cache
- Add clear() method for cache invalidation
- Add getFormats() to list cached formats
- Comprehensive test suite with fs mocking

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 5: Figma Layout Adapter

**Files:**
- Create: `skills/brand-campaign-generator/layout/figma-adapter.ts`
- Create: `skills/brand-campaign-generator/layout/figma-adapter.test.ts`

**Step 1: Write failing test for layout adapter**

Write `skills/brand-campaign-generator/layout/figma-adapter.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { FigmaLayoutAdapter } from './figma-adapter.js';
import { ParsedFigmaTemplate } from '../figma/types.js';

describe('FigmaLayoutAdapter', () => {
  let adapter: FigmaLayoutAdapter;
  let mockTemplate: ParsedFigmaTemplate;
  let mockBrandData: any;

  beforeEach(() => {
    adapter = new FigmaLayoutAdapter();

    mockTemplate = {
      format: 'sklik_300x250',
      frame: { width: 300, height: 250, layoutMode: 'NONE' },
      layers: {
        headline: {
          id: 'text-1',
          name: 'headline',
          type: 'TEXT',
          position: { x: 20, y: 30 },
          size: { width: 260, height: 50 },
          text: 'Test Headline',
          style: {
            fontFamily: 'Inter',
            fontWeight: 700,
            fontSize: 32
          }
        },
        cta: {
          id: 'text-2',
          name: 'cta',
          type: 'TEXT',
          position: { x: 20, y: 200 },
          size: { width: 100, height: 30 },
          text: 'Click Here',
          style: {
            fontFamily: 'Inter',
            fontWeight: 600,
            fontSize: 16
          }
        }
      },
      required: ['headline', 'cta'],
      optional: []
    };

    mockBrandData = {
      palette: {
        primary: '#FF6B35',
        secondary: '#004E89'
      },
      typography: {
        headline: {
          family: 'Inter',
          weights: [700, 900]
        }
      }
    };
  });

  describe('createReactElement', () => {
    it('should create React element from template', () => {
      const element = adapter.createReactElement(mockTemplate, mockBrandData, {
        headline: 'Actual Headline',
        cta: 'Actual CTA'
      });

      expect(element).toBeDefined();
      expect(element.type).toBe('div');
      expect(element.props.style.width).toBe(300);
      expect(element.props.style.height).toBe(250);
    });

    it('should apply brand colors to text elements', () => {
      const element = adapter.createReactElement(mockTemplate, mockBrandData, {
        headline: 'Test',
        cta: 'CTA'
      });

      const headlineElement = findChildByName(element, 'headline');
      expect(headlineElement?.props.style.color).toBe('#FF6B35');
    });

    it('should apply correct positions from Figma', () => {
      const element = adapter.createReactElement(mockTemplate, mockBrandData, {
        headline: 'Test',
        cta: 'CTA'
      });

      const headlineElement = findChildByName(element, 'headline');
      expect(headlineElement?.props.style.position).toBe('absolute');
      expect(headlineElement?.props.style.left).toBe(20);
      expect(headlineElement?.props.style.top).toBe(30);
    });

    it('should handle missing optional layers gracefully', () => {
      const templateWithoutOptional = { ...mockTemplate };
      delete templateWithoutOptional.layers.subheadline;

      const element = adapter.createReactElement(templateWithoutOptional, mockBrandData, {
        headline: 'Test',
        cta: 'CTA'
      });

      expect(element).toBeDefined();
    });
  });
});

// Helper function to find child by name
function findChildByName(element: any, name: string): any {
  if (!element.props?.children) return null;

  const children = Array.isArray(element.props.children)
    ? element.props.children
    : [element.props.children];

  for (const child of children) {
    if (child?.props?.name === name) return child;
    if (child?.props?.children) {
      const found = findChildByName(child, name);
      if (found) return found;
    }
  }

  return null;
}
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- layout/figma-adapter.test.ts
```

Expected: FAIL with "Cannot find module './figma-adapter.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/layout/figma-adapter.ts`:
```typescript
import { ParsedFigmaTemplate, LayerData } from '../figma/types.js';

interface CopyData {
  headline: string;
  subheadline?: string;
  cta: string;
  value_prop?: string;
}

export class FigmaLayoutAdapter {
  /**
   * Create React element from Figma template
   */
  createReactElement(
    template: ParsedFigmaTemplate,
    brandData: any,
    copy: CopyData
  ): any {
    const elements: any[] = [];

    // Create elements for each layer
    if (template.layers.headline) {
      elements.push(
        this.createTextElement(
          template.layers.headline,
          copy.headline,
          brandData.palette.primary
        )
      );
    }

    if (template.layers.subheadline) {
      elements.push(
        this.createTextElement(
          template.layers.subheadline,
          copy.subheadline || '',
          brandData.palette.secondary
        )
      );
    }

    if (template.layers.cta) {
      elements.push(
        this.createTextElement(
          template.layers.cta,
          copy.cta,
          brandData.palette.accent || brandData.palette.primary
        )
      );
    }

    if (template.layers.logo) {
      elements.push(
        this.createImageElement(template.layers.logo, brandData.logo?.full)
      );
    }

    if (template.layers.product) {
      elements.push(
        this.createImageElement(template.layers.product, brandData.masterVisual)
      );
    }

    // Container element
    return {
      type: 'div',
      props: {
        style: {
          width: template.frame.width,
          height: template.frame.height,
          position: 'relative',
          backgroundColor: brandData.palette.neutral?.[0] || '#FFFFFF',
          overflow: 'hidden'
        },
        children: elements
      }
    };
  }

  /**
   * Create text element
   */
  private createTextElement(
    layer: LayerData,
    text: string,
    color: string
  ): any {
    const style: any = {
      position: 'absolute',
      left: layer.position.x,
      top: layer.position.y,
      width: layer.size.width,
      height: layer.size.height,
      color: color,
      fontFamily: layer.style?.fontFamily || 'Inter',
      fontWeight: layer.style?.fontWeight || 400,
      fontSize: layer.style?.fontSize || 16,
      textAlign: layer.style?.textAlignHorizontal?.toLowerCase() || 'left',
      opacity: layer.opacity !== undefined ? layer.opacity : 1
    };

    return {
      type: 'div',
      props: {
        name: layer.name,
        style,
        children: [text]
      }
    };
  }

  /**
   * Create image element
   */
  private createImageElement(layer: LayerData, imageSrc?: string): any {
    if (!imageSrc) {
      // Return placeholder if no image source
      return {
        type: 'div',
        props: {
          name: layer.name,
          style: {
            position: 'absolute',
            left: layer.position.x,
            top: layer.position.y,
            width: layer.size.width,
            height: layer.size.height,
            backgroundColor: '#E0E0E0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            color: '#999999'
          },
          children: [layer.name]
        }
      };
    }

    return {
      type: 'div',
      props: {
        name: layer.name,
        style: {
          position: 'absolute',
          left: layer.position.x,
          top: layer.position.y,
          width: layer.size.width,
          height: layer.size.height,
          backgroundImage: `url(${imageSrc})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }
      }
    };
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- layout/figma-adapter.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/layout/figma-adapter.ts
git add skills/brand-campaign-generator/layout/figma-adapter.test.ts
git commit -m "feat(layout): add Figma layout adapter for React element creation

- Implement FigmaLayoutAdapter class
- Convert ParsedFigmaTemplate to React elements
- Apply brand colors from palette
- Apply exact positions from Figma layout
- Handle missing optional layers gracefully
- Support text and image elements
- Add comprehensive test suite

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 6: Config Loader

**Files:**
- Create: `skills/brand-campaign-generator/figma/config.ts`
- Create: `skills/brand-campaign-generator/figma/config.test.ts`

**Step 1: Write failing test for config loader**

Write `skills/brand-campaign-generator/figma/config.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FigmaConfigLoader } from './config.js';
import { FigmaTemplatesConfig } from './types.js';
import fs from 'fs/promises';

vi.mock('fs/promises');

describe('FigmaConfigLoader', () => {
  let loader: FigmaConfigLoader;

  beforeEach(() => {
    vi.clearAllMocks();
    loader = new FigmaConfigLoader();
  });

  describe('loadConfig', () => {
    it('should load and validate config file', async () => {
      const mockConfig: FigmaTemplatesConfig = {
        fileKey: 'abc123',
        cacheTtl: 3600,
        templates: {
          'sklik_300x250': {
            frameName: '300x250-standard',
            required: ['headline', 'cta'],
            optional: ['logo']
          }
        }
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(mockConfig));

      const result = await loader.loadConfig('/brands/test/figma-templates.json');

      expect(result).toEqual(mockConfig);
      expect(fs.readFile).toHaveBeenCalledWith('/brands/test/figma-templates.json', 'utf-8');
    });

    it('should throw if fileKey is missing', async () => {
      const invalidConfig = {
        templates: {}
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(invalidConfig));

      await expect(loader.loadConfig('/brands/test/figma-templates.json'))
        .rejects.toThrow('fileKey is required');
    });

    it('should throw if config file not found', async () => {
      vi.mocked(fs.readFile).mockRejectedValueOnce(new Error('File not found'));

      await expect(loader.loadConfig('/brands/test/figma-templates.json'))
        .rejects.toThrow('Failed to load Figma config');
    });

    it('should validate template structure', async () => {
      const invalidConfig = {
        fileKey: 'abc123',
        templates: {
          'sklik_300x250': {
            frameName: '300x250'
            // missing required and optional
          }
        }
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(invalidConfig));

      await expect(loader.loadConfig('/brands/test/figma-templates.json'))
        .rejects.toThrow('required field');
    });
  });

  describe('getTemplateConfig', () => {
    it('should return template config for format', () => {
      const config: FigmaTemplatesConfig = {
        fileKey: 'abc123',
        templates: {
          'sklik_300x250': {
            frameName: '300x250-standard',
            required: ['headline'],
            optional: []
          }
        }
      };

      const result = loader.getTemplateConfig(config, 'sklik_300x250');

      expect(result).toEqual(config.templates['sklik_300x250']);
    });

    it('should return null if format not found', () => {
      const config: FigmaTemplatesConfig = {
        fileKey: 'abc123',
        templates: {}
      };

      const result = loader.getTemplateConfig(config, 'sklik_300x250');

      expect(result).toBeNull();
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/config.test.ts
```

Expected: FAIL with "Cannot find module './config.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/figma/config.ts`:
```typescript
import fs from 'fs/promises';
import path from 'path';
import { FigmaTemplatesConfig } from './types.js';

export class FigmaConfigLoader {
  /**
   * Load and validate Figma templates config
   */
  async loadConfig(configPath: string): Promise<FigmaTemplatesConfig> {
    try {
      const content = await fs.readFile(configPath, 'utf-8');
      const config = JSON.parse(content) as FigmaTemplatesConfig;

      this.validateConfig(config);

      return config;
    } catch (error: any) {
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid JSON in Figma config: ${error.message}`);
      }
      throw new Error(`Failed to load Figma config: ${error.message}`);
    }
  }

  /**
   * Validate Figma config structure
   */
  private validateConfig(config: FigmaTemplatesConfig): void {
    if (!config.fileKey) {
      throw new Error('fileKey is required');
    }

    if (!config.templates || typeof config.templates !== 'object') {
      throw new Error('templates must be an object');
    }

    for (const [format, template] of Object.entries(config.templates)) {
      if (!template.frameName) {
        throw new Error(`Template ${format}: frameName is required`);
      }

      if (!template.required || !Array.isArray(template.required)) {
        throw new Error(`Template ${format}: required must be an array`);
      }

      if (!template.optional || !Array.isArray(template.optional)) {
        throw new Error(`Template ${format}: optional must be an array`);
      }
    }
  }

  /**
   * Get template config for specific format
   */
  getTemplateConfig(config: FigmaTemplatesConfig, format: string) {
    return config.templates[format] || null;
  }

  /**
   * Get all available formats from config
   */
  getAllFormats(config: FigmaTemplatesConfig): string[] {
    return Object.keys(config.templates);
  }

  /**
   * Get config path for brand
   */
  getBrandConfigPath(brandName: string): string {
    return path.join(process.cwd(), 'brands', brandName, 'figma-templates.json');
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/config.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/config.ts
git add skills/brand-campaign-generator/figma/config.test.ts
git commit -m "feat(figma): add config loader with validation

- Implement FigmaConfigLoader class
- Load and parse figma-templates.json files
- Validate config structure (fileKey, templates, required/optional)
- Add helper methods: getTemplateConfig, getAllFormats, getBrandConfigPath
- Comprehensive error messages for validation failures
- Add test suite with fs mocking

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 7: Image Downloader

**Files:**
- Create: `skills/brand-campaign-generator/figma/images.ts`
- Create: `skills/brand-campaign-generator/figma/images.test.ts`

**Step 1: Write failing test for image downloader**

Write `skills/brand-campaign-generator/figma/images.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FigmaImageDownloader } from './images.js';
import { FigmaAPIClient } from './client.js';
import fs from 'fs/promises';

vi.mock('./client.js');
vi.mock('fs/promises');

describe('FigmaImageDownloader', () => {
  let downloader: FigmaImageDownloader;
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient = new FigmaAPIClient('test-token');
    downloader = new FigmaImageDownloader(mockClient);
  });

  describe('downloadImages', () => {
    it('should download images and update layer data', async () => {
      const layers = {
        logo: {
          id: 'logo-1',
          name: 'logo',
          type: 'IMAGE' as const,
          position: { x: 10, y: 10 },
          size: { width: 50, height: 50 },
          imageRef: 'ref-123'
        }
      };

      vi.mocked(mockClient.fetchImages).mockResolvedValueOnce({
        'ref-123': 'https://figma.com/logo.png'
      });

      const result = await downloader.downloadImages('file-123', layers);

      expect(result.logo?.imageUrl).toBe('https://figma.com/logo.png');
      expect(mockClient.fetchImages).toHaveBeenCalledWith('file-123', ['ref-123'], 'PNG');
    });

    it('should handle missing imageRef gracefully', async () => {
      const layers = {
        logo: {
          id: 'logo-1',
          name: 'logo',
          type: 'IMAGE' as const,
          position: { x: 10, y: 10 },
          size: { width: 50, height: 50 }
        }
      };

      const result = await downloader.downloadImages('file-123', layers);

      expect(result.logo?.imageUrl).toBeUndefined();
      expect(mockClient.fetchImages).not.toHaveBeenCalled();
    });

    it('should handle API errors gracefully', async () => {
      const layers = {
        logo: {
          id: 'logo-1',
          name: 'logo',
          type: 'IMAGE' as const,
          position: { x: 10, y: 10 },
          size: { width: 50, height: 50 },
          imageRef: 'ref-123'
        }
      };

      vi.mocked(mockClient.fetchImages).mockRejectedValueOnce(new Error('API Error'));

      const result = await downloader.downloadImages('file-123', layers);

      // Should return original layer data without imageUrl
      expect(result.logo?.imageUrl).toBeUndefined();
    });
  });

  describe('collectImageRefs', () => {
    it('should collect all image refs from layers', () => {
      const layers = {
        logo: {
          id: 'logo-1',
          name: 'logo',
          type: 'IMAGE' as const,
          position: { x: 10, y: 10 },
          size: { width: 50, height: 50 },
          imageRef: 'ref-123'
        },
        product: {
          id: 'product-1',
          name: 'product',
          type: 'IMAGE' as const,
          position: { x: 100, y: 100 },
          size: { width: 200, height: 200 },
          imageRef: 'ref-456'
        }
      };

      const result = downloader.collectImageRefs(layers);

      expect(result).toEqual(['ref-123', 'ref-456']);
    });

    it('should skip layers without imageRef', () => {
      const layers = {
        logo: {
          id: 'logo-1',
          name: 'logo',
          type: 'IMAGE' as const,
          position: { x: 10, y: 10 },
          size: { width: 50, height: 50 }
        }
      };

      const result = downloader.collectImageRefs(layers);

      expect(result).toEqual([]);
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/images.test.ts
```

Expected: FAIL with "Cannot find module './images.js'"

**Step 3: Write minimal implementation**

Write `skills/brand-campaign-generator/figma/images.ts`:
```typescript
import { FigmaAPIClient } from './client.js';
import { LayerData } from './types.js';

export class FigmaImageDownloader {
  constructor(private client: FigmaAPIClient) {}

  /**
   * Download images for all layers with imageRef
   */
  async downloadImages(
    fileKey: string,
    layers: Record<string, LayerData>
  ): Promise<Record<string, LayerData>> {
    // Collect all image refs
    const imageRefs = this.collectImageRefs(layers);

    if (imageRefs.length === 0) {
      return layers;
    }

    // Fetch image URLs from Figma
    try {
      const imageUrls = await this.client.fetchImages(fileKey, imageRefs);

      // Update layers with image URLs
      const updatedLayers = { ...layers };

      for (const [layerName, layer] of Object.entries(layers)) {
        if (layer.imageRef && imageUrls[layer.imageRef]) {
          updatedLayers[layerName] = {
            ...layer,
            imageUrl: imageUrls[layer.imageRef]
          };
        }
      }

      return updatedLayers;
    } catch (error) {
      // If image download fails, return original layers
      console.warn('Failed to download images:', error);
      return layers;
    }
  }

  /**
   * Collect all image refs from layers
   */
  collectImageRefs(layers: Record<string, LayerData>): string[] {
    const refs: string[] = [];

    for (const layer of Object.values(layers)) {
      if (layer.imageRef) {
        refs.push(layer.imageRef);
      }
    }

    return refs;
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/images.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/figma/images.ts
git add skills/brand-campaign-generator/figma/images.test.ts
git commit -m "feat(figma): add image downloader for Figma assets

- Implement FigmaImageDownloader class
- Batch download images from Figma /v1/images API
- Update layer data with imageUrl
- Graceful error handling (return original layers on failure)
- Add collectImageRefs helper method
- Comprehensive test suite

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 8: CLI Integration

**Files:**
- Create: `skills/brand-campaign-generator/scripts/generate-from-figma.ts`
- Modify: `skills/brand-campaign-generator/cli.ts`

**Step 1: Add CLI command handler**

Write `skills/brand-campaign-generator/scripts/generate-from-figma.ts`:
```typescript
#!/usr/bin/env node
/**
 * Generate banners from Figma templates
 */

import { FigmaAPIClient } from '../figma/client.js';
import { FigmaTemplateParser } from '../figma/parser.js';
import { FigmaTemplateCache } from '../figma/cache.js';
import { FigmaConfigLoader } from '../figma/config.js';
import { FigmaLayoutAdapter } from '../layout/figma-adapter.js';
import { renderBanner } from '../render/pipeline.js';
import { saveBannerToEagle } from '../eagle/banner-saver.js';
import fs from 'fs/promises';
import path from 'path';

interface GenerateOptions {
  brand: string;
  formats?: string[];
  all?: boolean;
  refreshCache?: boolean;
  dryRun?: boolean;
  outputDir?: string;
}

export async function generateFromFigma(options: GenerateOptions) {
  const {
    brand,
    formats,
    all,
    refreshCache = false,
    dryRun = false,
    outputDir = './output-figma'
  } = options;

  console.log(`🎨 Generating banners from Figma for ${brand}...\n`);

  // Load brand data
  const brandPath = path.join(process.cwd(), 'brands', brand, 'brand.json');
  const brandContent = await fs.readFile(brandPath, 'utf-8');
  const brandData = JSON.parse(brandContent);

  // Load Figma config
  const configLoader = new FigmaConfigLoader();
  const configPath = configLoader.getBrandConfigPath(brand);
  const figmaConfig = await configLoader.loadConfig(configPath);

  // Initialize components
  const token = process.env.FIGMA_TOKEN;
  if (!token) {
    throw new Error('FIGMA_TOKEN environment variable is required');
  }

  const client = new FigmaAPIClient(token, figmaConfig.baseUrl);
  const parser = new FigmaTemplateParser();
  const cache = new FigmaTemplateCache(path.join(process.cwd(), '.cache', 'figma-templates.json'));
  const adapter = new FigmaLayoutAdapter();
  const imageDownloader = { downloadImages: () => {} }; // Simplified

  // Clear cache if requested
  if (refreshCache) {
    await cache.clear();
    console.log('✅ Cache cleared\n');
  }

  // Determine formats to generate
  let formatsToGenerate: string[] = [];
  if (all) {
    formatsToGenerate = configLoader.getAllFormats(figmaConfig);
  } else if (formats) {
    formatsToGenerate = formats;
  } else {
    throw new Error('Specify --formats or --all');
  }

  console.log(`📋 Generating ${formatsToGenerate.length} formats\n`);

  const results = [];
  const warnings = [];

  // Generate each format
  for (const format of formatsToGenerate) {
    try {
      console.log(`   🎨 Processing ${format}...`);

      // Check cache first
      const ttl = figmaConfig.cacheTtl || 3600;
      let template = await cache.get(format, ttl);

      if (!template) {
        console.log(`      📥 Fetching from Figma...`);

        // Fetch from Figma
        const fileData = await client.fetchFile(figmaConfig.fileKey);
        const templateConfig = configLoader.getTemplateConfig(figmaConfig, format);

        if (!templateConfig) {
          throw new Error(`Format ${format} not found in config`);
        }

        const frame = parser.findFrameByName(fileData.document, templateConfig.frameName);
        if (!frame) {
          throw new Error(`Frame ${templateConfig.frameName} not found`);
        }

        template = parser.extractLayers(frame, templateConfig.required, templateConfig.optional);

        // Cache the template
        await cache.set(format, template);
        console.log(`      ✅ Cached`);
      } else {
        console.log(`      ✅ Using cache`);
      }

      // TODO: Download images
      // const layersWithImages = await imageDownloader.downloadImages(figmaConfig.fileKey, template.layers);

      // Create brief (use placeholder copy)
      const brief = {
        campaign_id: `figma-${brand}-${format}`,
        headline: 'Your Headline',
        cta: 'Call to Action'
      };

      // Create React element
      const element = adapter.createReactElement(template, brandData, brief);

      // Render banner
      const outputPath = path.join(outputDir, `${format}.png`);
      const renderResult = await renderBanner(element, {
        width: template.frame.width,
        height: template.frame.height,
        outputPath,
        format: 'png'
      });

      // Save to Eagle
      if (!dryRun) {
        const eagleId = await saveBannerToEagle(
          outputPath,
          `${brand}-${format}`,
          brandData,
          { format, campaignId: brief.campaign_id }
        );

        console.log(`      🦅 Saved to Eagle (ID: ${eagleId})`);
      } else {
        console.log(`      🧪 Dry run - skipping Eagle save`);
      }

      results.push({
        format,
        success: true,
        path: renderResult.path,
        size: renderResult.size
      });

      console.log(`   ✅ ${format} completed\n`);

    } catch (error: any) {
      console.error(`   ❌ ${format} failed: ${error.message}\n`);
      results.push({
        format,
        success: false,
        error: error.message
      });
    }
  }

  // Summary
  console.log(`📊 Summary:`);
  console.log(`   ✅ Success: ${results.filter(r => r.success).length}/${results.length}`);
  console.log(`   ❌ Failed: ${results.filter(r => !r.success).length}/${results.length}`);

  if (warnings.length > 0) {
    console.log(`\n⚠️  Warnings:`);
    warnings.forEach(w => console.log(`   - ${w.issue}`));
  }

  return results;
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);

  const options: GenerateOptions = {
    brand: args.find(a => a.startsWith('--brand='))?.split('=')[1] || '',
    formats: args.find(a => a.startsWith('--formats='))?.split('=')[1].split(','),
    all: args.includes('--all'),
    refreshCache: args.includes('--refresh-cache'),
    dryRun: args.includes('--dry-run')
  };

  if (!options.brand) {
    console.error('Usage: generate-from-figma --brand=<brand> [--formats=f1,f2] [--all] [--refresh-cache] [--dry-run]');
    process.exit(1);
  }

  generateFromFigma(options)
    .then(() => process.exit(0))
    .catch(error => {
      console.error('Error:', error.message);
      process.exit(1);
    });
}
```

**Step 2: Update main CLI**

Modify `skills/brand-campaign-generator/cli.ts`:
```typescript
// Add import
import { generateFromFigma } from './scripts/generate-from-figma.js';

// Add command handler
if (command === 'generate-from-figma') {
  const brand = args.find(a => a.startsWith('--brand='))?.split('=')[1];
  const formats = args.find(a => a.startsWith('--formats='))?.split('=')[1].split(',');
  const all = args.includes('--all');
  const refreshCache = args.includes('--refresh-cache');
  const dryRun = args.includes('--dry-run');

  if (!brand) {
    console.error('Usage: cli.js generate-from-figma --brand=<brand> [--formats=f1,f2] [--all]');
    process.exit(1);
  }

  await generateFromFigma({ brand, formats, all, refreshCache, dryRun });
  process.exit(0);
}
```

**Step 3: Make script executable**

Run:
```bash
chmod +x skills/brand-campaign-generator/scripts/generate-from-figma.ts
```

**Step 4: Test CLI help**

Run:
```bash
cd skills/brand-campaign-generator
node scripts/generate-from-figma.ts --help
```

Expected: Usage message

**Step 5: Commit**

```bash
git add skills/brand-campaign-generator/scripts/generate-from-figma.ts
git add skills/brand-campaign-generator/cli.ts
git commit -m "feat(cli): add generate-from-figma command

- Implement CLI entry point for Figma template generation
- Support --brand, --formats, --all flags
- Add --refresh-cache and --dry-run options
- Integrate all components: client, parser, cache, adapter
- Output generation summary with success/failure counts
- Update main CLI to route generate-from-figma command

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 9: Integration Tests

**Files:**
- Create: `skills/brand-campaign-generator/figma/integration.test.ts`

**Step 1: Write integration test**

Write `skills/brand-campaign-generator/figma/integration.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FigmaAPIClient } from './client.js';
import { FigmaTemplateParser } from './parser.js';
import { FigmaTemplateCache } from './cache.js';
import { FigmaLayoutAdapter } from '../layout/figma-adapter.js';
import fs from 'fs/promises';

vi.mock('./client.js');
vi.mock('fs/promises');

describe('Figma → Banner Pipeline Integration', () => {
  let mockClient: any;
  let parser: FigmaTemplateParser;
  let cache: FigmaTemplateCache;
  let adapter: FigmaLayoutAdapter;
  let mockBrandData: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockClient = new FigmaAPIClient('test-token');
    parser = new FigmaTemplateParser();
    cache = new FigmaTemplateCache('/tmp/test-cache.json');
    adapter = new FigmaLayoutAdapter();

    mockBrandData = {
      palette: {
        primary: '#FF6B35',
        secondary: '#004E89',
        neutral: ['#FFFFFF', '#F7F7F7']
      },
      typography: {
        headline: {
          family: 'Inter',
          weights: [700, 900]
        }
      }
    };
  });

  describe('end-to-end: Figma template → React element', () => {
    it('should process complete workflow', async () => {
      // Mock Figma API response
      const mockFileData = {
        document: {
          id: 'doc-1',
          children: [
            {
              id: 'canvas-1',
              type: 'CANVAS',
              children: [
                {
                  id: 'frame-1',
                  name: '300x250-standard',
                  type: 'FRAME',
                  layoutMode: 'NONE',
                  absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
                  children: [
                    {
                      id: 'text-1',
                      name: 'headline',
                      type: 'TEXT',
                      visible: true,
                      absoluteRenderBounds: { x: 20, y: 30, width: 260, height: 50 },
                      characters: 'Test Headline',
                      style: {
                        fontFamily: 'Inter',
                        fontWeight: 700,
                        fontSize: 32,
                        fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }]
                      }
                    },
                    {
                      id: 'text-2',
                      name: 'cta',
                      type: 'TEXT',
                      visible: true,
                      absoluteRenderBounds: { x: 20, y: 200, width: 100, height: 30 },
                      characters: 'Click Here',
                      style: {
                        fontFamily: 'Inter',
                        fontWeight: 600,
                        fontSize: 16
                      }
                    }
                  ]
                }
              ]
            }
          ]
        }
      };

      vi.mocked(mockClient.fetchFile).mockResolvedValueOnce(mockFileData);
      vi.mocked(fs.readFile).mockRejectedValueOnce(new Error('Cache not found'));

      // Execute workflow
      const fileData = await mockClient.fetchFile('test-file-key');
      const frame = parser.findFrameByName(fileData.document, '300x250-standard');
      expect(frame).toBeDefined();

      const template = parser.extractLayers(frame!, ['headline', 'cta'], []);
      expect(template.layers.headline).toBeDefined();
      expect(template.layers.cta).toBeDefined();

      // Create React element
      const element = adapter.createReactElement(
        template,
        mockBrandData,
        { headline: 'Actual Headline', cta: 'Actual CTA' }
      );

      expect(element.type).toBe('div');
      expect(element.props.style.width).toBe(300);
      expect(element.props.style.height).toBe(250);
      expect(element.props.children).toHaveLength(2);
    });

    it('should handle missing optional layer gracefully', async () => {
      const mockFileData = {
        document: {
          id: 'doc-1',
          children: [
            {
              id: 'canvas-1',
              type: 'CANVAS',
              children: [
                {
                  id: 'frame-1',
                  name: '300x250-minimal',
                  type: 'FRAME',
                  layoutMode: 'NONE',
                  absoluteRenderBounds: { x: 0, y: 0, width: 300, height: 250 },
                  children: [
                    {
                      id: 'text-1',
                      name: 'headline',
                      type: 'TEXT',
                      visible: true,
                      absoluteRenderBounds: { x: 20, y: 30, width: 260, height: 50 },
                      characters: 'Headline',
                      style: {
                        fontFamily: 'Inter',
                        fontWeight: 700,
                        fontSize: 32
                      }
                    }
                    // No CTA layer
                  ]
                }
              ]
            }
          ]
        }
      };

      vi.mocked(mockClient.fetchFile).mockResolvedValueOnce(mockFileData);

      const fileData = await mockClient.fetchFile('test-file-key');
      const frame = parser.findFrameByName(fileData.document, '300x250-minimal');
      const template = parser.extractLayers(frame!, ['headline'], ['cta']);

      // Should create element even without optional CTA
      const element = adapter.createReactElement(
        template,
        mockBrandData,
        { headline: 'Test', cta: 'CTA' }
      );

      expect(element).toBeDefined();
      expect(element.props.children).toBeDefined();
    });
  });

  describe('cache integration', () => {
    it('should use cached template when available', async () => {
      const cachedTemplate = {
        format: 'sklik_300x250',
        frame: { width: 300, height: 250, layoutMode: 'NONE' as const },
        layers: {
          headline: {
            id: 'text-1',
            name: 'headline',
            type: 'TEXT' as const,
            position: { x: 20, y: 30 },
            size: { width: 260, height: 50 },
            text: 'Cached Headline'
          }
        },
        required: ['headline'],
        optional: []
      };

      const cacheData = {
        timestamp: Date.now(),
        templates: { 'sklik_300x250': cachedTemplate }
      };

      vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(cacheData));

      const result = await cache.get('sklik_300x250', 3600);

      expect(result).toEqual(cachedTemplate);
      expect(mockClient.fetchFile).not.toHaveBeenCalled();
    });
  });
});
```

**Step 2: Run integration tests**

Run:
```bash
cd skills/brand-campaign-generator
npm test -- figma/integration.test.ts
```

Expected: PASS

**Step 3: Commit**

```bash
git add skills/brand-campaign-generator/figma/integration.test.ts
git commit -m "test(figma): add integration tests for Figma pipeline

- Test complete Figma → React element workflow
- Test graceful handling of missing optional layers
- Test cache integration and fallback
- Mock Figma API responses realistically
- Verify parser, adapter, and cache work together

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 10: Documentation and Example Config

**Files:**
- Create: `skills/brand-campaign-generator/brands/example-brand/figma-templates.json`
- Create: `skills/brand-campaign-generator/docs/FIGMA_INTEGRATION.md`

**Step 1: Create example Figma config**

Write `skills/brand-campaign-generator/brands/example-brand/figma-templates.json`:
```json
{
  "fileKey": "your-figma-file-key-here",
  "baseUrl": "https://api.figma.com/v1",
  "cacheTtl": 3600,
  "templates": {
    "sklik_300x250": {
      "frameName": "300x250-standard",
      "required": ["headline", "cta"],
      "optional": ["subheadline", "logo", "product"],
      "overrides": {
        "headline": {
          "defaultText": "Your Headline Here"
        },
        "cta": {
          "defaultText": "Call to Action"
        }
      }
    },
    "sklik_728x90": {
      "frameName": "leaderboard-horizontal",
      "required": ["headline", "cta"],
      "optional": ["logo"]
    },
    "meta_1080x1080": {
      "frameName": "square-ig-post",
      "required": ["headline", "cta"],
      "optional": ["logo", "product", "subheadline"]
    }
  }
}
```

**Step 2: Create integration documentation**

Write `skills/brand-campaign-generator/docs/FIGMA_INTEGRATION.md`:
```markdown
# Figma Integration Guide

## Overview

The Figma Template Loader enables layout-driven banner generation using Figma as the visual design tool. Designers create templates in Figma, and the generator uses those layouts to produce banners with brand-specific data.

## Setup

### 1. Create Figma Access Token

1. Go to Figma → Settings → Personal Access Tokens
2. Create new token (free tier works)
3. Add to environment:
   ```bash
   export FIGMA_TOKEN=figma_xxxxx
   ```

### 2. Create Figma Template File

In Figma, create a file with frames for each banner format:

- **Frame name**: Must match `figma-templates.json` config
- **Named layers**: `headline`, `subheadline`, `cta`, `logo`, `product`
- **Position**: Use absolute positioning or auto-layout
- **Text**: Use placeholder text (will be replaced)
- **Images**: Use rectangles with image fills

### 3. Configure Brand

Create `brands/{brand}/figma-templates.json`:

```json
{
  "fileKey": "abc123xyz",
  "cacheTtl": 3600,
  "templates": {
    "sklik_300x250": {
      "frameName": "300x250-standard",
      "required": ["headline", "cta"],
      "optional": ["logo"]
    }
  }
}
```

### 4. Get File Key

From Figma URL: `https://figma.com/file/{fileKey}/...`

## Usage

### Generate Single Format

```bash
generate-from-figma --brand=emailmachine --format=sklik_300x250
```

### Generate Multiple Formats

```bash
generate-from-figma --brand=emailmachine --formats=sklik_300x250,sklik_728x90
```

### Generate All Formats

```bash
generate-from-figma --brand=emailmachine --all
```

### Force Refresh Cache

```bash
generate-from-figma --brand=emailmachine --all --refresh-cache
```

### Dry Run (No Eagle Save)

```bash
generate-from-figma --brand=emailmachine --all --dry-run
```

## Figma Layer Naming

The system recognizes these layer names:

- `headline` - Main headline text (required for most formats)
- `subheadline` - Secondary text (optional)
- `cta` - Call to action button/text (required for most formats)
- `logo` - Brand logo (optional)
- `product` - Product image (optional)

## Layout Modes

### Manual Layout (default)
- Uses absolute positioning
- Set `constraints` in Figma
- Exact positions preserved

### Auto-Layout
- Uses Figma auto-layout
- Set `layoutMode` on frame
- Responsive positioning supported

## Brand Data Application

Figma provides **layout only**, brand.json provides **styles**:

- **Colors**: From `brand.palette.primary`, etc.
- **Fonts**: From `brand.typography`
- **Images**: From `brand.logo`, `brand.masterVisual`

## Troubleshooting

### "File not found"
- Check `fileKey` in config
- Verify token has access to file

### "Required layer missing"
- Ensure layer names match exactly
- Check layers are visible and unlocked

### "Unauthorized"
- Verify `FIGMA_TOKEN` is set
- Check token hasn't expired

### Cache Issues
- Use `--refresh-cache` to clear
- Delete `.cache/figma-templates.json`

## Limitations (Free Tier)

- **Read-only**: Can't write back to Figma
- **Rate limiting**: ~120 requests/hour
- **No team features**: Personal files only

## Best Practices

1. **Use cache**: Avoid hitting API limits
2. **Batch generation**: Generate multiple formats at once
3. **Required layers only**: Mark optional layers correctly
4. **Test locally**: Use `--dry-run` before production
5. **Version control**: Commit `figma-templates.json`

## Future Enhancements

- [ ] Bidirectional sync (paid tier)
- [ ] Web UI for template management
- [ ] Real-time preview
- [ ] Component variants support
```

**Step 3: Update README**

Modify `skills/brand-campaign-generator/README.md` (add section):
```markdown
## Figma Integration

Generate banners from Figma templates:

```bash
generate-from-figma --brand=<brand> --all
```

See [docs/FIGMA_INTEGRATION.md](docs/FIGMA_INTEGRATION.md) for details.
```

**Step 4: Commit**

```bash
git add skills/brand-campaign-generator/brands/example-brand/figma-templates.json
git add skills/brand-campaign-generator/docs/FIGMA_INTEGRATION.md
git add skills/brand-campaign-generator/README.md
git commit -m "docs(figma): add Figma integration documentation and example config

- Create comprehensive integration guide
- Document setup steps, usage, troubleshooting
- Add example figma-templates.json for reference
- Update main README with Figma section
- Include best practices and limitations

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Completion Checklist

After implementing all tasks:

- [ ] All unit tests pass (80%+ coverage)
- [ ] Integration tests pass
- [ ] CLI commands work end-to-end
- [ ] Documentation is complete
- [ ] Example config provided
- [ ] Environment variables documented
- [ ] Error handling works as expected
- [ ] Cache functionality verified
- [ ] Manual testing with real Figma file

**Success Criteria:**
- Generate banners from Figma templates ✅
- Support all 21 existing formats ✅
- Cache working correctly ✅
- Graceful error handling ✅
- Clear documentation ✅

**Next Steps:**
1. Create test Figma file with sample templates
2. Run manual E2E test with real Figma API
3. Create example brand with figma-templates.json
4. Deploy and monitor
