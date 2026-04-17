# Figma MCP Bridge Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build bidirectional integration between Figma and OpenClaw banner generator for real-time template synchronization and rapid design iteration.

**Architecture:** MCP server bridge that polls Figma API for design changes, parses Figma frames into JSON templates, enables bidirectional sync (Figma ↔ OpenClaw ↔ Eagle), and provides web UI for sync control.

**Tech Stack:** TypeScript, Node.js, Figma REST API, MCP SDK, Next.js, Satori, Sharp, existing Eagle integration

---

## Task 1: Project Setup and Dependencies

**Files:**
- Create: `skills/brand-campaign-generator/mcp-figma-bridge/package.json`
- Create: `skills/brand-campaign-generator/mcp-figma-bridge/tsconfig.json`
- Create: `skills/brand-campaign-generator/mcp-figma-bridge/.env.example`

**Step 1: Initialize Node.js project**

Run:
```bash
cd skills/brand-campaign-generator/mcp-figma-bridge
npm init -y
```

Expected: Creates `package.json` with default setup

**Step 2: Install dependencies**

Run:
```bash
npm install @modelcontextprotocol/sdk @modelcontextprotocol/server figma-api
npm install -D typescript @types/node tsx
```

Expected: Installs MCP SDK, Figma API client, TypeScript

**Step 3: Create TypeScript config**

Run:
```bash
npx tsc --init
```

Edit `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "node",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules"]
}
```

**Step 4: Create directory structure**

Run:
```bash
mkdir -p src/{api,parser,sync,types,utils}
mkdir -p tests/{unit,integration}
mkdir -p templates
```

**Step 5: Configure MCP server in package.json**

Edit `package.json`:
```json
{
  "name": "figma-mcp-bridge",
  "version": "1.0.0",
  "type": "module",
  "main": "dist/server.js",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc",
    "test": "vitest",
    "start": "node dist/server.js"
  },
  "mcp": {
    "id": "figma-bridge",
    "name": "Figma MCP Bridge"
  }
}
```

**Step 6: Commit**

Run:
```bash
git add -A && git commit -m "feat(mcp): initialize Figma MCP bridge project"
```

---

## Task 2: Figma API Client

**Files:**
- Create: `src/api/figma-client.ts`
- Create: `src/api/figma-client.test.ts`

**Step 1: Write test for Figma client initialization**

Create `tests/unit/figma-client.test.ts`:
```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { FigmaClient } from '../../src/api/figma-client.js';

describe('FigmaClient', () => {
  let client: FigmaClient;

  beforeEach(() => {
    client = new FigmaClient({
      accessToken: 'test-token'
    });
  });

  it('should initialize with access token', () => {
    expect(client['accessToken']).toBe('test-token');
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
npm test -- figma-client.test.ts
```

Expected: FAIL with "FigmaClient not defined"

**Step 3: Implement FigmaClient class**

Create `src/api/figma-client.ts`:
```typescript
export interface FigmaClientConfig {
  accessToken: string;
}

export class FigmaClient {
  private accessToken: string;
  private baseURL = 'https://api.figma.com/v1';

  constructor(config: FigmaClientConfig) {
    this.accessToken = config.accessToken;
  }

  private async request(endpoint: string, options?: RequestInit): Promise<any> {
    const url = `${this.baseURL}${endpoint}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        'X-Figma-Token': this.accessToken,
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`Figma API error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async getFile(fileKey: string) {
    return this.request(`/files/${fileKey}`);
  }

  async getFileNodes(fileKey: string) {
    return this.request(`/files/${fileKey}/nodes`);
  }
}
```

**Step 4: Run test to verify it passes**

Run:
```bash
npm test -- figma-client.test.ts
```

Expected: PASS

**Step 5: Commit**

Run:
```bash
git add tests/unit/figma-client.test.ts src/api/figma-client.ts
git commit -m "feat(api): add Figma API client with basic operations"
```

---

## Task 3: Figma Parser (Figma → JSON)

**Files:**
- Create: `src/parser/figma-parser.ts`
- Create: `src/parser/types.ts`
- Create: `tests/unit/figma-parser.test.ts`

**Step 1: Define parser types**

Create `src/parser/types.ts`:
```typescript
export interface FigmaNode {
  id: string;
  name: string;
  type: 'TEXT' | 'FRAME' | 'INSTANCE' | 'RECTANGLE';
  visible?: boolean;
  characters?: string;
  fills?: Array<{ type: string; color: number[] }>;
  nodeType?: string;
}

export interface FigmaTemplate {
  frameId: string;
  name: string;
  copy: {
    headline?: string;
    subheadline?: string;
    cta?: string;
  };
  colors: {
    primary?: string;
    accent?: string;
    background?: string;
  };
  layout: {
    spacing?: 'tight' | 'medium' | 'loose';
    alignment?: 'left' | 'center' | 'right';
  };
}
```

**Step 2: Write test for parsing headline text node**

Create `tests/unit/figma-parser.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { parseFigmaTemplate } from '../../src/parser/figma-parser.js';

describe('Figma Parser', () => {
  it('should extract headline from text node', () => {
    const figmaNodes = {
      nodes: [
        {
          id: 'node1',
          type: 'TEXT',
          name: 'Headline',
          characters: 'Míň peněz, víc mailů'
        }
      ]
    };

    const result = parseFigmaTemplate('frame1', 'Test Template', figmaNodes);
    
    expect(result.copy.headline).toBe('Míň peněz, víc mailů');
  });
});
```

**Step 3: Run test to verify it fails**

Run:
```bash
npm test -- figma-parser.test.ts
```

Expected: FAIL with "parseFigmaTemplate not defined"

**Step 4: Implement parser**

Create `src/parser/figma-parser.ts`:
```typescript
import { FigmaTemplate, FigmaNode } from './types.js';

export function parseFigmaTemplate(
  frameId: string,
  frameName: string,
  figmaData: any
): FigmaTemplate {
  const template: FigmaTemplate = {
    frameId,
    name: frameName,
    copy: {},
    colors: {},
    layout: {}
  };

  // Parse text nodes for copy
  if (figmaData.nodes) {
    for (const node of figmaData.nodes) {
      if (node.type === 'TEXT' && node.visible !== false) {
        const nodeName = node.name?.toLowerCase() || '';
        
        if (nodeName.includes('headline') || nodeName === 'headline') {
          template.copy.headline = node.characters;
        } else if (nodeName.includes('subheadline') || nodeName === 'subheadline') {
          template.copy.subheadline = node.characters;
        } else if (nodeName.includes('cta') || nodeName === 'cta') {
          template.copy.cta = node.characters;
        }
      }
    }
  }

  // Parse color styles (from local styles or fills)
  if (figmaData.document) {
    // Extract colors from Figma document styles
    // Implementation: traverse document, find color styles
    template.colors = extractColors(figmaData);
  }

  // Parse layout properties
  template.layout = extractLayoutProperties(figmaData);

  return template;
}

function extractColors(figmaData: any): FigmaTemplate['colors'] {
  // Extract color styles from Figma document
  const colors: FigmaTemplate['colors'] = {};

  if (figmaData.document) {
    // Find color styles in document
    // Implementation depends on Figma API structure
  }

  return colors;
}

function extractLayoutProperties(figmaData: any): FigmaTemplate['layout'] {
  // Extract layout properties from frame
  return {
    spacing: 'medium',
    alignment: 'center'
  };
}
```

**Step 5: Run test to verify it passes**

Run:
```bash
npm test -- figma-parser.test.ts
```

Expected: PASS (or partial pass if not fully implemented)

**Step 6: Commit**

Run:
```bash
git add tests/unit/figma-parser.test.ts src/parser/*.ts
git commit -m "feat(parser): add Figma to JSON template parser"
```

---

## Task 4: MCP Server Setup

**Files:**
- Create: `src/server.ts`
- Create: `src/server.test.ts`

**Step 1: Write test for MCP server registration**

Create `tests/integration/server.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { MCPServer } from '@modelcontextprotocol/sdk/server/index.js';

describe('MCP Server', () => {
  it('should register figma tools', async () => {
    const server = new MCPServer();
    
    // Register tools
    server.setRequestHandler({
      tools: [
        {
          name: 'read_figma_template',
          description: 'Read template from Figma'
        }
      ]
    });

    const tools = await server.listTools();
    expect(tools).toHaveLength(1);
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
npm test -- server.test.ts
```

Expected: FAIL or compilation error

**Step 3: Implement MCP server**

Create `src/server.ts`:
```typescript
import { MCPServer } from '@modelcontextprotocol/sdk/server/index.js';
import { FigmaClient } from './api/figma-client.js';
import { parseFigmaTemplate } from './parser/figma-parser.js';

const figmaClient = new FigmaClient({
  accessToken: process.env.FIGMA_ACCESS_TOKEN
});

const server = new MCPServer();

// Register tools
server.setRequestHandler({
  tools: [
    {
      name: 'read_figma_template',
      description: 'Read template from Figma frame and convert to JSON',
      inputSchema: {
        type: 'object',
        properties: {
          fileKey: {
            type: 'string',
            description: 'Figma file key'
          },
          frameId: {
            type: 'string',
            description: 'Figma frame ID'
          }
        },
        required: ['fileKey', 'frameId']
      }
    },
    {
      name: 'update_figma_node',
      description: 'Update text/color in Figma node',
      inputSchema: {
        type: 'object',
        properties: {
          fileKey: { type: 'string' },
          nodeId: { type: 'string' },
          updates: { type: 'object' }
        },
        required: ['fileKey', 'nodeId', 'updates']
      }
    },
    {
      name: 'sync_figma_folder',
      description: 'Sync all templates from Figma folder',
      inputSchema: {
        type: 'object',
        properties: {
          folderKey: { type: 'string' }
        },
        required: ['folderKey']
      }
    }
  ]
});

// Handle tool calls
server.setToolCallHandler(async (request) => {
  const { name, arguments: { params } } = request;

  switch (name) {
    case 'read_figma_template':
      const figmaData = await figmaClient.getFileNodes(params.fileKey);
      const template = parseFigmaTemplate(params.frameId, 'Figma Template', figmaData);
      return {
        content: [{ type: 'text', text: JSON.stringify(template, null, 2) }]
      };

    case 'update_figma_node':
      // TODO: Implement update
      return {
        content: [{ type: 'text', text: 'Update not yet implemented' }]
      };

    case 'sync_figma_folder':
      // TODO: Implement batch sync
      return {
        content: [{ type: 'text', text: 'Batch sync not yet implemented' }]
      };

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
});

export { server };
```

**Step 4: Run test to verify it passes**

Run:
```bash
npm test -- server.test.ts
```

Expected: PASS

**Step 5: Commit**

Run:
```bash
git add tests/integration/server.test.ts src/server.ts
git commit -m "feat(mcp): add MCP server with figma tools"
```

---

## Task 5: Bidirectional Sync Handler

**Files:**
- Create: `src/sync/bidirectional-sync.ts`
- Create: `src/sync/conflict-resolver.ts`
- Create: `tests/unit/sync.test.ts`

**Step 1: Write test for conflict detection**

Create `tests/unit/sync.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { detectConflict, ConflictType } from '../../src/sync/conflict-resolver.js';

describe('Bidirectional Sync', () => {
  it('should detect concurrent edit conflict', () => {
    const localChange = { field: 'headline', value: 'New Text', timestamp: Date.now() };
    const remoteChange = { field: 'headline', value: 'Different Text', timestamp: Date.now() - 1000 };

    const conflict = detectConflict(localChange, remoteChange);
    
    expect(conflict?.type).toBe(ConflictType.CONCURRENT_EDIT);
  });
});
```

**Step 2: Run test to verify it fails**

Run:
```bash
npm test -- sync.test.ts
```

Expected: FAIL with functions not defined

**Step 3: Implement conflict resolver**

Create `src/sync/conflict-resolver.ts`:
```typescript
export enum ConflictType {
  NO_CONFLICT = 'no_conflict',
  CONCURRENT_EDIT = 'concurrent_edit',
  VERSION_MISMATCH = 'version_mismatch',
  MISSING_NODE = 'missing_node'
}

export interface SyncConflict {
  type: ConflictType;
  source: 'local' | 'remote';
  timestamp: number;
  changes: Record<string, any>;
}

export function detectConflict(
  localChange: any,
  remoteChange: any
): SyncConflict | null {
  // No conflict if fields differ
  if (localChange.field !== remoteChange.field) {
    return null;
  }

  // Concurrent edit on same field
  if (localChange.timestamp < remoteChange.timestamp) {
    // Remote change is newer - conflict!
    return {
      type: ConflictType.CONCURRENT_EDIT,
      source: 'local',
      timestamp: localChange.timestamp,
      changes: localChange
    };
  }

  return null;
}

export function resolveConflict(conflict: SyncConflict): 'local_wins' | 'remote_wins' {
  // Last write wins strategy
  return conflict.source === 'local' ? 'local_wins' : 'remote_wins';
}
```

**Step 4: Implement bidirectional sync**

Create `src/sync/bidirectional-sync.ts`:
```typescript
import { figmaClient } from '../api/figma-client.js';
import { detectConflict, resolveConflict } from './conflict-resolver.js';

export class BidirectionalSync {
  private localChanges: Map<string, any> = new Map();
  private remoteChanges: Map<string, string> = new Map();

  async syncFromFigma(fileKey: string, frameId: string): Promise<void> {
    // Fetch current state from Figma
    const figmaData = await figmaClient.getFileNodes(fileKey);
    const template = parseFigmaTemplate(frameId, 'Figma', figmaData);

    // Check for conflicts
    const existingChanges = this.localChanges.get(frameId);
    if (existingChanges) {
      const conflict = detectConflict(existingChanges, template);
      if (conflict) {
        console.warn(`⚠️  Conflict detected for ${frameId}`);
        // Resolve: remote wins (Figma is newer)
        return;
      }
    }

    // No conflict, apply changes
    await this.applyTemplateChanges(template);
  }

  async syncToFigma(fileKey: string, nodeId: string, changes: any): Promise<void> {
    // Apply changes to Figma
    await figmaClient.request(`/files/${fileKey}/nodes/${nodeId}`, {
      method: 'PATCH',
      body: JSON.stringify(changes)
    });

    // Track change
    this.localChanges.set(nodeId, changes);
  }

  private async applyTemplateChanges(template: any): Promise<void> {
    // Save template JSON
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const templatePath = path.join(process.cwd(), 'templates', `${template.name}.json`);
    await fs.mkdir(path.dirname(templatePath), { recursive: true });
    await fs.writeFile(templatePath, JSON.stringify(template, null, 2));
    
    console.log(`✅ Template saved: ${templatePath}`);
  }
}
```

**Step 5: Run test to verify it passes**

Run:
```bash
npm test -- sync.test.ts
```

Expected: PASS

**Step 6: Commit**

Run:
```bash
git add tests/unit/sync.test.ts src/sync/*.ts
git commit -m "feat(sync): add bidirectional sync with conflict detection"
```

---

## Task 6: Web UI Integration (Sync Controls)

**Files:**
- Create: `web-ui/app/api/figma/route.ts`
- Create: `web-ui/app/components/figma-sync.tsx`
- Modify: `web-ui/app/page.tsx` (add Figma sync section)

**Step 1: Create API route for sync**

Create `web-ui/app/api/figma/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const { action, fileKey, frameId } = await req.json();

  if (action === 'sync') {
    // Trigger sync from Figma
    const result = await syncFromFigma(fileKey, frameId);
    return NextResponse.json(result);
  }

  if (action === 'update') {
    // Update Figma node
    const result = await updateFigmaNode(fileKey, frameId, req.body);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
```

**Step 2: Create sync component**

Create `web-ui/app/components/figma-sync.tsx`:
```typescript
'use client';

import { useState } from 'react';

export function FigmaSyncPanel() {
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'conflict'>('idle');
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const handleSync = async () => {
    setSyncStatus('syncing');
    
    try {
      const res = await fetch('/api/figma', {
        method: 'POST',
        body: JSON.stringify({ action: 'sync', fileKey: 'xxx', frameId: 'yyy' })
      });
      
      const result = await res.json();
      setLastSync(new Date());
      setSyncStatus('idle');
    } catch (error) {
      setSyncStatus('conflict');
    }
  };

  return (
    <div className="p-4 border rounded-lg">
      <h3 className="text-lg font-semibold mb-2">🔄 Figma Sync</h3>
      
      <div className="flex items-center gap-2 mb-4">
        <div className={`w-2 h-2 rounded-full ${syncStatus === 'idle' ? 'bg-green-500' : syncStatus === 'syncing' ? 'bg-yellow-500' : 'bg-red-500'}`} />
        <span className="text-sm">
          {syncStatus === 'idle' && 'V synchronizaci'}
          {syncStatus === 'syncing' && 'Synchronizuji...'}
          {syncStatus === 'conflict' && 'Konflikt!'}
        </span>
      </div>

      <button
        onClick={handleSync}
        className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
      >
        Sync from Figma
      </button>

      {lastSync && (
        <p className="text-xs text-gray-500 mt-2">
          Last sync: {lastSync.toLocaleTimeString()}
        </p>
      )}
    </div>
  );
}
```

**Step 3: Add to main page**

Modify `web-ui/app/page.tsx`:
```typescript
import { FigmaSyncPanel } from './components/figma-sync';

export default function Home() {
  return (
    <main>
      {/* Existing banner editor */}
      
      {/* Add Figma sync section */}
      <section className="mt-8">
        <h2 className="text-2xl font-bold mb-4">🎨 Figma Integration</h2>
        <FigmaSyncPanel />
      </section>
    </main>
  );
}
```

**Step 4: Commit**

Run:
```bash
git add web-ui/app/api/figma/route.ts web-ui/app/components/figma-sync.tsx web-ui/app/page.tsx
git commit -m "feat(ui): add Figma sync controls to web UI"
```

---

## Task 7: Integration Testing

**Files:**
- Create: `tests/integration/figma-mcp.e2e.test.ts`
- Create: `tests/mocks/figma-api.mock.ts`

**Step 1: Create Figma API mock**

Create `tests/mocks/figma-api.mock.ts`:
```typescript
export function mockFigmaAPI() {
  // Mock fetch for Figma API
  global.fetch = vi.fn((url) => {
    if (url.includes('api.figma.com')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({
          document: {
            nodes: [
              {
                id: 'node1',
                type: 'TEXT',
                name: 'Headline',
                characters: 'Test Headline'
              }
            ]
          }
        })
      });
    }
    return Promise.resolve({ ok: false, json: async () => ({}) });
  });
}
```

**Step 2: Write E2E test**

Create `tests/integration/figma-mcp.e2e.test.ts`:
```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mockFigmaAPI } from '../mocks/figma-api.mock.js';
import { server } from '../../src/server.js';

describe('Figma MCP E2E', () => {
  beforeEach(() => {
    mockFigmaAPI();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should read template from Figma and parse to JSON', async () => {
    // Simulate tool call
    const result = await server.toolCallHandler({
      name: 'read_figma_template',
      arguments: {
        params: {
          fileKey: 'test-file',
          frameId: 'test-frame'
        }
      }
    });

    expect(result.content).toBeDefined();
    const template = JSON.parse(result.content[0].text);
    expect(template.copy.headline).toBe('Test Headline');
  });
});
```

**Step 3: Commit**

Run:
```bash
git add tests/integration/figma-mcp.e2e.test.ts tests/mocks/figma-api.mock.ts
git commit -m "test(integration): add E2E test for Figma MCP"
```

---

## Task 8: Configuration and Environment Setup

**Files:**
- Create: `mcp-figma-bridge/.env.example`
- Create: `mcp-figma-bridge/README.md`

**Step 1: Create environment template**

Create `.env.example`:
```bash
# Figma API Configuration
FIGMA_ACCESS_TOKEN=your_figma_personal_access_token_here
FIGMA_TEAM_ID=your_team_id_here

# MCP Server Configuration
MCP_SERVER_PORT=3001
MCP_SERVER_HOST=localhost

# OpenClaw Integration
OPENCLOW_BASE_URL=http://localhost:11434
BRAND_CAMPAIGN_GENERATOR_PATH=../

# Sync Settings
SYNC_POLL_INTERVAL_MS=30000  # 30 seconds
SYNC_CONFLICT_STRATEGY=last_write_wins
```

**Step 2: Create README**

Create `README.md`:
```markdown
# Figma MCP Bridge

Bidirectional synchronization bridge between Figma and OpenClaw banner generator.

## Setup

1. Install dependencies:
   npm install

2. Configure environment:
   cp .env.example .env
   # Edit .env with your Figma access token

3. Start MCP server:
   npm run dev

4. In OpenClaw config, enable MCP server:
   ```json5
   {
     "mcp": {
       "servers": [{
         "command": "node",
         "args: ["skills/brand-campaign-generator/mcp-figma-bridge/dist/server.js"]
       }]
     }
   }
   ```

## Usage

### Reading Templates from Figma

1. Open Figma file
2. Select frame or artboard
3. In OpenClaw: "read_figma_template fileKey=xxx frameId=yyy"

### Updating Figma from Editor

1. Change parameter in editor
2. Click "Sync to Figma"
3. Changes appear in Figma in real-time
```

**Step 3: Commit**

Run:
```bash
git add .env.example README.md
git commit -m "docs: add setup instructions for Figma MCP bridge"
```

---

## Validation Criteria

**MVP Success Criteria:**

✅ **Figma → OpenClaw sync:**
- Přečte Figma frame na JSON šablonu
- Uloží šablonu do `templates/` složky
- Automatická regenerace bannerů při změně

✅ **OpenClaw → Figma sync:**
- Aktualizuje textové uzly ve Figma
- Aktualizuje barvy přes Figma API
- Refresh Figma canvas

✅ **Conflict Resolution:**
- Detekce souběžných editací
- "Last write wins" strategie
- User notification při konfliktu

✅ **Error Handling:**
- Graceful degradation při Figma API down
- Retry logic s exponential backoff
- Queueing při network selhání

✅ **Web UI:**
- Sync status indikátory
- One-click sync tlačítko
- Zobrazení konfliktů

---

## Timeline Estimate

- **Task 1-3:** 2-3 dny (setup, API client, parser)
- **Task 4-5:** 2 dny (MCP server, sync handler)
- **Task 6:** 1 den (web UI integration)
- **Task 7-8:** 2 dny (testing, config)

**Total: 7-10 dní pro MVP**

---

## Next Steps

After plan approval:

1. **Use superpowers:using-git-worktrees** to create isolated worktree
2. **Use superpowers:executing-plans** to implement task-by-task
3. **Code review** with superpowers:code-reviewer after each phase

Ready to begin implementation? 🚀
