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