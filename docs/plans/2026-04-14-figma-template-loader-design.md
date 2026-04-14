# Figma Template Loader Design

**Goal:** Unidirectional integration between Figma and OpenClaw banner generator for layout-driven template system.

**Date:** 2026-04-14

**Architecture:** Figma API client → Template parser → Layout adapter → React renderer → Eagle save

**Tech Stack:** TypeScript, Node.js, Figma REST API, Satori, Sharp, existing Eagle integration

---

## Problem Statement

Current banner generator uses JavaScript-based Layout Solver for automatic positioning. While functional, it lacks visual preview capability and requires code changes for layout adjustments.

Designers prefer visual tools like Figma for layout work. Integrating Figma as the source of truth for layouts enables:

1. Visual design in familiar tool
2. Faster iteration (no code changes needed)
3. Design system consistency
4. Better designer-developer handoff

---

## High-Level Architecture

Five main components:

### 1. Figma API Client (`figma/client.ts`)
- Figma REST API communication
- Rate limiting and error handling
- Returns parsed Figma node data
- Supports retry logic with exponential backoff

### 2. Template Parser (`figma/parser.ts`)
- Accepts Figma frame data
- Extracts layout info from named layers (headline, cta, logo, product)
- Converts Figma coordinates to LayoutConstraints format
- Validates required layers exist
- Handles auto-layout vs manual layout detection

### 3. Template Cache (`figma/cache.ts`)
- Caches downloaded templates to `.cache/figma-templates.json`
- Faster subsequent generation without API calls
- Configurable TTL (default 1 hour)
- Manual invalidation via `--refresh-cache` flag

### 4. Figma Layout Adapter (`layout/figma-adapter.ts`)
- Accepts parsed Figma template + brand data
- Creates React elements according to Figma layout
- Applies brand styles (colors, fonts) to positions from Figma
- Returns React element for Satori rendering

### 5. CLI Integration (`cli.ts` extension)
- New command: `generate-from-figma`
- Reads `figma-templates.json` from brand directory
- Downloads templates, parses, generates, saves to Eagle
- Outputs generation report

---

## Data Flow

### 1. Load Configuration
Read `{brand}/figma-templates.json`:
```json
{
  "fileKey": "abc123xyz",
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

### 2. Figma API Fetch
- `GET /v1/files/{fileKey}`
- Recursive traversal: `document → canvas → frame → children`
- Extract `absoluteRenderBounds` (includes strokes/shadows for accuracy)
- Distinguish between `constraints` (manual layout) and `layoutAlign/layoutGrow` (auto-layout)

### 3. Auto-Layout Detection
- Detect `layoutMode` on parent frame (NONE/HORIZONTAL/VERTICAL/GRID)
- If auto-layout → use `layoutAlign` and `layoutGrow`
- If manual layout → use `constraints`

### 4. Layout Extraction
- Recursive search for named layers: `headline`, `subheadline`, `cta`, `logo`, `product`
- For TEXT nodes: extract `characters` and `TypeStyle` (font, size, color)
- For IMAGE nodes: extract `fills[0].imageRef`
- Convert to `ParsedFigmaTemplate` structure

### 5. Text Content Extraction
- Apply actual text from Figma as placeholder
- Validate text is not empty
- Extract text color from `style.fills[0].color` (not `style.color`)

### 6. React Element Creation
- For each layer, create React element
- Apply positions from `absoluteRenderBounds`
- Apply brand styles from `brand.json` (colors, fonts)
- Merge Figma layout with brand visual identity
- Assemble into element tree

### 7. Render + Eagle Save
- Pipeline: React Element → Satori SVG → Resvg PNG → Sharp optimize
- Save to Eagle via existing `saveBannerToEagle()`
- Return file path

---

## Error Handling

### Strict Mode (throw → stop execution)

**Critical failures:**
- Figma API failures (network, auth, rate limit)
- File not found (invalid fileKey)
- Frame not found (target frame missing)
- Brand config missing (brand.json doesn't exist)

```typescript
class FigmaAPIError extends Error {
  constructor(message: string, public statusCode?: number) {
    super(`Figma API Error: ${message}`);
  }
}

class TemplateValidationError extends Error {
  constructor(message: string, public format: string) {
    super(`Template validation failed for ${format}: ${message}`);
  }
}
```

### Graceful Degradation (log warning → continue)

**Non-critical issues:**
- Missing optional layers (subheadline, decorative elements)
- Image download failure (logo fails to download)
- Eagle save error (log only, continue)
- Partial template (has 3 of 5 required layers)

```typescript
interface GenerationWarning {
  format: string;
  layer: string;
  issue: string;
  severity: 'info' | 'warning';
}
```

### Error Recovery Workflow

1. **Pre-flight checks** (before generation)
   - Validate FIGMA_TOKEN exists
   - Validate brand.json exists
   - Test Figma API connectivity
   - On fail → throw immediately

2. **Per-format validation**
   - Check required layers exist
   - Missing required → throw, skip format
   - Missing optional → warn, continue

3. **Resource loading**
   - Image download fail → fallback to Eagle
   - Eagle fail → warn, continue
   - Figma API transient error → retry 3x with exponential backoff

4. **Reporting**
   - Collect all warnings + errors
   - Final report: success count, warning count, error count
   - Exit code: 0 = all success, 1 = any errors

---

## Data Structures

### Figma API Response Types

```typescript
interface FigmaNode {
  id: string;
  name: string;
  type: NodeType;
  visible?: boolean;
  locked?: boolean;
  // Can be null for invisible nodes!
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number; } | null;
  // Includes strokes, shadows → accurate positions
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

interface TypeStyle {
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  lineHeightPx?: number;
  lineHeightPercent?: number;
  lineHeightUnit?: 'PIXELS' | 'FONT_SIZE_%';
  letterSpacing?: number;
  textAlignHorizontal?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
  textAlignVertical?: 'TOP' | 'CENTER' | 'BOTTOM';
  fills?: Paint[]; // Text color = fills[0].color!
  opacity?: number;
}

interface Paint {
  type: 'SOLID' | 'GRADIENT_LINEAR' | 'IMAGE' | 'EMOJI';
  visible?: boolean;
  opacity?: number;
  color?: RGB;
  imageRef?: string;
  scaleMode?: 'FILL' | 'FIT' | 'TILE' | 'STRETCH';
}

interface LayoutConstraint {
  vertical: 'TOP' | 'BOTTOM' | 'CENTER' | 'TOP_BOTTOM' | 'SCALE';
  horizontal: 'LEFT' | 'RIGHT' | 'CENTER' | 'LEFT_RIGHT' | 'SCALE';
}
```

### Parsed Template Structure

```typescript
interface LayerData {
  id: string; // Original Figma node ID
  name: string; // Original layer name
  type: 'TEXT' | 'IMAGE' | 'VECTOR' | 'RECTANGLE';
  position: { x: number; y: number };
  size: { width: number; height: number };
  constraints?: LayoutConstraints;
  // Text specific
  text?: string;
  style?: TypeStyle;
  // Image specific
  imageRef?: string;
  imageUrl?: string; // After downloading from /v1/images API
  // Visual properties
  fills?: Paint[];
  strokes?: Paint[];
  opacity?: number;
  visible?: boolean;
}

interface ParsedFigmaTemplate {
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
```

### Constraints to CSS Conversion

```typescript
function convertConstraintsToCSS(constraints: LayoutConstraint): React.CSSProperties {
  const css: React.CSSProperties = {};

  switch (constraints.horizontal) {
    case 'LEFT': css.left = 0; break;
    case 'RIGHT': css.right = 0; break;
    case 'CENTER': css.left = '50%'; css.transform = 'translateX(-50%)'; break;
    case 'LEFT_RIGHT': css.left = 0; css.right = 0; break;
    case 'SCALE': css.width = '100%'; break;
  }

  switch (constraints.vertical) {
    case 'TOP': css.top = 0; break;
    case 'BOTTOM': css.bottom = 0; break;
    case 'CENTER': css.top = '50%'; css.transform = 'translateY(-50%)'; break;
    case 'TOP_BOTTOM': css.top = 0; css.bottom = 0; break;
    case 'SCALE': css.height = '100%'; break;
  }

  return css;
}
```

---

## Testing Strategy

### Unit Tests (Jest)

```typescript
// figma/parser.test.ts
describe('FigmaTemplateParser', () => {
  test('extracts layer positions from Figma node', () => {
    const mockNode = { /* Figma API response */ };
    const result = parser.extractLayers(mockNode);
    expect(result.layers.headline.position).toEqual({ x: 20, y: 30 });
  });

  test('throws on missing required layer', () => {
    const mockNode = { /* missing headline */ };
    expect(() => parser.extractLayers(mockNode, ['headline']))
      .toThrow(TemplateValidationError);
  });

  test('handles auto-layout vs manual layout', () => {
    const autoLayoutNode = { layoutMode: 'HORIZONTAL' };
    const result = parser.extractLayers(autoLayoutNode);
    expect(result.layers[0].useLayoutAlign).toBe(true);
  });
});

// figma/client.test.ts
describe('FigmaAPIClient', () => {
  test('retries on 429 rate limit', async () => {
    mockFetch.mockRejectedValueOnce({ status: 429 });
    mockFetch.mockResolvedValueOnce({ status: 200, data: {/*...*/} });
    const result = await client.fetchFile('abc123');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('throws on 401 unauthorized', async () => {
    mockFetch.mockResolvedValueOnce({ status: 401 });
    await expect(client.fetchFile('abc123'))
      .rejects.toThrow(FigmaAPIError);
  });
});
```

### Integration Tests

```typescript
// figma/integration.test.ts
describe('Figma → Banner Pipeline', () => {
  test('end-to-end: Figma template → React element', async () => {
    const template = await loadFigmaTemplate('sklik_300x250');
    const element = createReactElement(template, brandData);
    expect(element.type).toBe('div');
    expect(element.props.children.length).toBeGreaterThan(0);
  });

  test('missing optional layer falls back gracefully', async () => {
    const template = await loadFigmaTemplate('sklik_300x250');
    delete template.layers.subheadline;
    const element = createReactElement(template, brandData);
    expect(element).toBeDefined();
  });
});
```

### Manual Testing

1. Create test Figma file with:
   - 3 different formats (300x250, 728x90, 1080x1080)
   - Named layers (headline, cta, logo)
   - Mix of manual + auto-layout

2. Run: `generate-from-figma --brand=test --real-figma`

3. Verify:
   - Correct element positions
   - Correct brand style application
   - Eagle save works
   - Cache works

**Test Coverage Target:**
- Unit tests: 80%+ coverage
- Integration tests: Critical paths covered
- Manual tests: 1x before major release

---

## File Structure

```
skills/brand-campaign-generator/
├── figma/
│   ├── client.ts              # Figma REST API wrapper
│   ├── parser.ts              # Figma node → ParsedTemplate
│   ├── cache.ts               # Template caching
│   ├── types.ts               # Shared interfaces
│   ├── config.ts              # Config validation & loading
│   └── images.ts              # Image download (/v1/images API)
├── layout/
│   ├── figma-adapter.ts       # ParsedTemplate → React elements
│   └── renderer.tsx           # (existing, minor updates)
├── cli.ts                     # (extend with --from-figma)
└── scripts/
    └── generate-from-figma.ts # CLI entry point

brands/{brand}/
└── figma-templates.json       # Per-brand Figma config
```

## Dependencies

```json
{
  "dependencies": {
    "axios": "^1.6.0",
    "axios-cache-adapter": "^2.7.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0"
  }
}
```

## Environment Variables

```bash
# .env.local
FIGMA_TOKEN=figma_xxxxx
FIGMA_API_BASE=https://api.figma.com/v1
```

## CLI Usage

```bash
# Single format
generate-from-figma --brand=emailmachine --format=sklik_300x250

# Multiple formats
generate-from-figma --brand=emailmachine --formats=sklik_300x250,sklik_728x90

# All formats from config
generate-from-figma --brand=emailmachine --all

# Force refresh Figma cache
generate-from-figma --brand=emailmachine --all --refresh-cache

# Dry run (no Eagle save)
generate-from-figma --brand=emailmachine --all --dry-run
```

---

## Key Design Decisions

### Why Unidirectional Flow?
- **Figma free tier limitations:** Write operations limited
- **Simpler implementation:** No conflict detection needed
- **Clear separation:** Figma = layout, brand.json = visual style
- **Easier debugging:** Linear data flow

### Why Strict Mode for Critical Errors?
- **Fail fast:** Don't waste time on partial failures
- **Clear feedback:** User knows immediately what's wrong
- **Prevent bad data:** Don't generate banners from broken templates

### Why Graceful Degradation for Non-Critical Issues?
- **Maximize output:** Generate what we can
- **Designer flexibility:** Optional layers aren't always needed
- **Production resilience:** Transient failures don't block everything

### Why absoluteRenderBounds over absoluteBoundingBox?
- **Accuracy:** Includes strokes, shadows, effects
- **Visual fidelity:** Better matches Figma appearance
- **Prevents overlap:** Accounts for layer effects

### Why Separate TypeStyle from fills?
- **Figma API structure:** Text color is in `style.fills[0]`, not `style.color`
- **Correct extraction:** Must follow Figma's data model
- **Gradient text support:** `fills` array supports complex text styles

---

## Implementation Phases

### Phase 1: Core Infrastructure (Days 1-2)
- Figma API client with error handling
- Template parser with layer extraction
- Basic cache implementation

### Phase 2: Layout Integration (Days 3-4)
- Figma Layout Adapter
- React element creation from parsed templates
- Brand style application

### Phase 3: CLI & Testing (Days 5-6)
- CLI command implementation
- Unit tests
- Integration tests

### Phase 4: Manual Testing & Polish (Days 7)
- Create real Figma test file
- Manual E2E testing
- Bug fixes and refinement

**Total Timeline:** 7 days for MVP

---

## Success Criteria

1. **Functional:**
   - Generate banners from Figma templates
   - Support all existing formats (21 total)
   - Handle auto-layout and manual layouts
   - Cache working correctly

2. **Quality:**
   - 80%+ test coverage
   - All error cases handled
   - Clear error messages

3. **UX:**
   - Simple CLI interface
   - Helpful warnings/errors
   - Fast generation (< 2s per format after cache)

4. **Integration:**
   - Works with existing brand system
   - Works with existing Eagle integration
   - No breaking changes to current generator

---

## Future Enhancements (Post-MVP)

1. **Bidirectional sync** (when paid Figma tier available)
2. **Web UI** for template management
3. **Variant support** from Figma component properties
4. **Auto-layout extraction** for responsive banners
5. **Real-time preview** in browser

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Figma API rate limits | Medium | Aggressive caching, retry logic |
| Free tier limitations | Low | Read-only operations only |
| Complex Figma files | Medium | Validation, clear error messages |
| Breaking Figma API changes | Low | Version pinning, API response validation |
| Performance with many formats | Low | Parallel generation, caching |

---

## Next Steps

1. **Design approval** ✅ (this document)
2. **Create implementation plan** using superpowers:writing-plans
3. **Set up isolated workspace** using superpowers:using-git-worktrees
4. **Execute plan** using superpowers:subagent-driven-development
5. **Testing & validation**
6. **Production deployment**

---

**Status:** Design approved, ready for implementation planning

**Owner:** OpenClaw Ad Radar

**Last Updated:** 2026-04-14
