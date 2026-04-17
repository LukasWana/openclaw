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