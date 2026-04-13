/**
 * Satori Layout Engine
 * Převádí LayoutSolution do JSX komponent pro vykreslení
 */

import { LayoutSolution, LayoutConstraints } from '../solver/simple-solver.js';
import type { Element } from '../solver/simple-solver.js';

export interface RenderContext {
  brand: {
    name: string;
    palette: {
      primary: string;
      secondary: string;
      accent: string;
      neutral: string[];
    };
    typography: {
      headline: { family: string; weights: number[] };
      body: { family: string; weights: number[] };
    };
    logo: {
      full: string;
      mark?: string;
      inverted?: string;
    };
  };
  format: {
    width: number;
    height: number;
    layout: 'stacked' | 'side-by-side' | 'overlay' | 'minimal';
  };
}

/**
 * Generuje JSX template pro banner
 */
export function generateBannerTemplate(
  solution: LayoutSolution,
  context: RenderContext
): string {
  const { width, height } = context.format;
  const elements = Array.from(solution.elements.entries());

  // JSX wrapper s stylem
  const jsx = `
<div style={{
  width: ${width},
  height: ${height},
  backgroundColor: '${context.brand.palette.neutral[0]}',
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: '${context.brand.typography.headline.family}',
}}>
  ${elements.map(([id, el]) => renderElement(id, el, context)).join('\n  ')}
</div>`;

  return jsx;
}

/**
 * Renderuje jednotlivý element
 */
function renderElement(
  id: string,
  element: any,
  context: RenderContext
): string {
  switch (id) {
    case 'logo':
      return renderLogo(element, context);
    case 'headline':
      return renderHeadline(element, context);
    case 'subheadline':
      return renderSubheadline(element, context);
    case 'cta':
      return renderCTA(element, context);
    case 'product':
      return renderProduct(element, context);
    default:
      return '';
  }
}

/**
 * Renderuje logo
 */
function renderLogo(props: any, context: RenderContext): string {
  const { x, y, width, height, variant = 'full' } = props;

  let logoSrc = context.brand.logo.full;
  if (variant === 'mark' && context.brand.logo.mark) {
    logoSrc = context.brand.logo.mark;
  } else if (variant === 'inverted' && context.brand.logo.inverted) {
    logoSrc = context.brand.logo.inverted;
  }

  return `
<div style={{
  position: 'absolute',
  left: ${x},
  top: ${y},
  width: ${width},
  height: ${height},
}}>
  <img
    src="${logoSrc}"
    style={{
      width: '100%',
      height: '100%',
      objectFit: 'contain',
    }}
    alt="${context.brand.name} logo"
  />
</div>`;
}

/**
 * Renderuje headline
 */
function renderHeadline(props: any, context: RenderContext): string {
  const { x, y, width, height, fontSize, text } = props;

  return `
<div style={{
  position: 'absolute',
  left: ${x},
  top: ${y},
  width: ${width},
  height: ${height},
  fontSize: ${fontSize || 32},
  fontWeight: 700,
  color: '${context.brand.palette.primary}',
  lineHeight: 1.2,
  display: 'flex',
  alignItems: 'center',
}}>
  ${text || 'Headline'}
</div>`;
}

/**
 * Renderuje subheadline
 */
function renderSubheadline(props: any, context: RenderContext): string {
  const { x, y, width, height, fontSize } = props;

  return `
<div style={{
  position: 'absolute',
  left: ${x},
  top: ${y},
  width: ${width},
  height: ${height},
  fontSize: ${fontSize || 16},
  fontWeight: 400,
  color: '${context.brand.palette.neutral[3] || '#666'}',
  lineHeight: 1.4,
  fontFamily: '${context.brand.typography.body.family}',
}}>
  Subheadline text here
</div>`;
}

/**
 * Renderuje CTA tlačítko
 */
function renderCTA(props: any, context: RenderContext): string {
  const { x, y, width, height, fontSize, text = 'CTA' } = props;

  return `
<div style={{
  position: 'absolute',
  left: ${x},
  top: ${y},
  width: ${width},
  height: ${height},
  backgroundColor: '${context.brand.palette.accent}',
  borderRadius: 8,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: ${fontSize || 14},
  fontWeight: 600,
  color: '${getContrastColor(context.brand.palette.accent)}',
  cursor: 'pointer',
  boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
}}>
  ${text}
</div>`;
}

/**
 * Renderuje produktový obrázek
 */
function renderProduct(props: any, context: RenderContext): string {
  const { x, y, width, height } = props;

  return `
<div style={{
  position: 'absolute',
  left: ${x},
  top: ${y},
  width: ${width},
  height: ${height},
}}>
  <img
    src="/placeholder-product.jpg"
    style={{
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      borderRadius: 12,
    }}
    alt="Product"
  />
</div>`;
}

/**
 * Vrátí kontrastní barvu pro text (bílá nebo černá)
 */
function getContrastColor(hexColor: string): string {
  // Jednoduchý výpočet luminance
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.5 ? '#000000' : '#FFFFFF';
}

/**
 * Renderuje varování jako overlay
 */
export function renderWarnings(warnings: string[]): string {
  if (warnings.length === 0) return '';

  return `
<!-- Warnings:
${warnings.map(w => `- ${w}`).join('\n')}
-->`;
}
