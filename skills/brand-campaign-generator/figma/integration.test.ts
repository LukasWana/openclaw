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