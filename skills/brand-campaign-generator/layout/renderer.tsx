/**
 * Satori Layout Engine
 * Převádí LayoutSolution do React elementů pro Satori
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
      full?: string;
      mark?: string;
      inverted?: string;
    };
    // Eagle assety
    masterVisual?: string;    // Cesta k master vizuálu
    backgrounds?: string[];   // Background textury
    eagleLogos?: {             // Loga stažená z Eagle
      full?: string;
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
 * Generuje React element pro banner (Satori compatible)
 * Minimalistický Hero přístup - Headline jako NEJVĚTŠÍ prvek
 */
export function generateBannerElement(
  solution: LayoutSolution,
  context: RenderContext
): any {
  const { width, height, layout } = context.format;
  const elements = Array.from(solution.elements.entries());

  // Výpočet paddingu podle velikosti banneru (2-3% z menšího rozměru)
  // Pro extrémně nízke bannery (< 120px) použijeme menší padding
  const minHeight = Math.min(width, height);
  const padding = minHeight < 120
    ? Math.max(6, Math.round(minHeight * 0.04)) // 4% pro nízke, min 6px
    : Math.max(12, Math.round(minHeight * 0.025)); // 2.5% pro normální, min 12px

  // Rozhodni o layout strategii
  const aspectRatio = width / height;
  let layoutDirection: 'row' | 'column';
  let alignItems: 'flex-start' | 'center' | 'flex-end';
  let justifyContent: 'flex-start' | 'center' | 'space-between';

  if (layout === 'horizontal' || aspectRatio > 2.5) {
    // Horizontal layout (leaderboard, billboard atd.)
    layoutDirection = 'row';
    alignItems = 'center';
    justifyContent = 'space-between';
  } else if (layout === 'vertical-stacked' || aspectRatio < 0.6) {
    // Vertical layout (skyscraper, stories atd.)
    layoutDirection = 'column';
    alignItems = 'center';
    justifyContent = 'flex-start';
  } else {
    // Centered layout (default)
    layoutDirection = 'column';
    alignItems = 'center';
    justifyContent = 'center';
  }

  // Background style
  const backgroundStyle: any = {
    width: width,
    height: height,
    position: 'relative',
    display: 'flex',
    flexDirection: layoutDirection,
    justifyContent: justifyContent,
    alignItems: alignItems,
    fontFamily: context.brand.typography.headline.family,
    backgroundColor: context.brand.palette.neutral[0],
    opacity: 1,
    padding: padding,
  };

  const children: any[] = [];

  // Rozhodni o strategii podle velikosti banneru
  const isSmallBanner = height < 400;
  const isHorizontal = layoutDirection === 'row';

  // Debug: zjisti jaké elementy máme k dispozici
  const availableElementIds = elements.map(([id]) => id);

  // Zjisti jestli solver vytvořil potřebné elementy
  const hasHeadline = availableElementIds.includes('headline');
  const hasCTA = availableElementIds.includes('cta');
  const needsFallback = !hasHeadline || (!hasCTA && !isSmallBanner);

  // Pokud solver nevytvořil potřebné elementy, vytvoř fallback
  if (elements.length === 0 || needsFallback) {
    // Vytvoř fallback elementy
    const fallbackElements: [string, any][] = [];

    if (!hasHeadline) {
      fallbackElements.push(['headline', { text: 'Your Headline' }]);
    }
    if (!hasCTA) {
      fallbackElements.push(['cta', { text: 'CTA' }]);
    }

    fallbackElements.forEach(([id, props]) => {
      const rendered = renderElement(id as string, props, context, width, height, isSmallBanner, padding, isHorizontal);
      if (rendered) {
        children.push(rendered);
      }
    });
  }

  // Pokud solver poskytl elementy, přidej je
  if (elements.length > 0) {
    // Pro horizontal layout: headline + CTA vedle sebe
    // Pro vertical/centered: headline + subheadline + CTA pod sebou
    let priorityOrder: string[];

    if (isHorizontal) {
      // Pro horizontální bannery preferuj headline a CTA
      priorityOrder = ['headline', 'cta'];
      // Pokud nemáme CTA, použij subheadline
      if (!availableElementIds.includes('cta') && availableElementIds.includes('subheadline')) {
        priorityOrder = ['headline', 'subheadline'];
      }
    } else {
      priorityOrder = isSmallBanner ? ['headline', 'cta'] : ['headline', 'subheadline', 'cta'];
    }

    // Přidej hlavní elementy
    priorityOrder.forEach(id => {
      const element = elements.find(([elId]) => elId === id);
      if (element) {
        const rendered = renderElement(id, element[1], context, width, height, isSmallBanner, padding, isHorizontal);
        if (rendered) {
          children.push(rendered);
        }
      }
    });
  }

  // Přidej logo jako malý element v rohu
  const logoElement = elements.find(([elId]) => elId === 'logo');
  if (logoElement) {
    const logo = renderLogoCorner(logoElement[1], context, width, height);
    if (logo) {
      children.push(logo);
    }
  }

  return {
    type: 'div',
    props: {
      style: backgroundStyle,
      children: children,
    },
  };
}

/**
 * Rozhodne jestli použít master vizuál podle rozměrů
 */
function shouldUseMasterVisual(width: number, height: number): boolean {
  const area = width * height;

  if (area >= 1080 * 1080) return true;
  if (area >= 300 * 250) return true;
  return false;
}

/**
 * Renderuje jednotlivý element
 */
function renderElement(
  id: string,
  element: any,
  context: RenderContext,
  bannerWidth: number,
  bannerHeight: number,
  isSmallBanner: boolean,
  padding: number,
  isHorizontal: boolean
): any {
  switch (id) {
    case 'headline':
      return renderHeadlineHero(element, context, bannerWidth, bannerHeight, isSmallBanner, padding, isHorizontal);
    case 'subheadline':
      return renderSubheadlineCompact(element, context, bannerWidth, bannerHeight, isSmallBanner, padding, isHorizontal);
    case 'cta':
      return renderCTAProminent(element, context, bannerWidth, bannerHeight, isSmallBanner, padding, isHorizontal);
    default:
      return null;
  }
}

/**
 * Pomocná funkce pro získání textu z elementu
 */
function getText(element: any, fallback: string): string {
  if (typeof element === 'string') return element;
  if (element?.text) return element.text;
  return fallback;
}

/**
 * Renderuje profesionálně škálovaný HEADLINE
 * Princip: √(width × height) × koeficient podle formátu
 */
function renderHeadlineHero(props: any, context: RenderContext, bannerWidth: number, bannerHeight: number, isSmallBanner: boolean, padding: number, isHorizontal: boolean): any {
  const text = getText(props, 'Your Headline');

  // Základní velikost odvozená z plochy banneru (√)
  const diagonal = Math.sqrt(bannerWidth * bannerHeight);

  // Koeficient podle poměru stran a layoutu
  const aspectRatio = bannerWidth / bannerHeight;
  let sizeCoefficient: number;

  if (isHorizontal) {
    // Horizontal layout: výrazně menší font pro nízke bannery
    if (bannerHeight < 120) {
      // Extrémně nízke bannery (leaderboard 90px, mobile 100px)
      sizeCoefficient = 0.045; // Velmi malý font
    } else {
      sizeCoefficient = 0.065;
    }
  } else if (aspectRatio > 1.5) {
    // Široké bannery (např. leaderboard)
    sizeCoefficient = 0.08;
  } else if (aspectRatio < 0.8) {
    // Úzké vertikální bannery
    sizeCoefficient = 0.12;
  } else {
    // Čtverec a podobné (1:1, 4:3, 16:9)
    sizeCoefficient = isSmallBanner ? 0.09 : 0.10;
  }

  // Finální velikost s přísnými limity pro malé výšky
  let maxFontSizePercent: number;
  if (isHorizontal && bannerHeight < 120) {
    maxFontSizePercent = 0.65; // 65% výšky pro extrémně nízke
  } else if (isHorizontal) {
    maxFontSizePercent = 0.50; // 50% výšky pro horizontální
  } else {
    maxFontSizePercent = 0.35; // 35% výšky pro vertikální/centered
  }

  const fontSize = Math.min(
    Math.max(Math.round(diagonal * sizeCoefficient), 14), // min 14px
    Math.round(bannerHeight * maxFontSizePercent) // max podle výšky
  );

  // Dynamic line height podle velikosti textu
  const lineHeight = fontSize < 20 ? 1.1 : (fontSize < 40 ? 1.2 : 1.15);

  // Pro horizontal: levá strana, menší šířka
  // Pro vertical/centered: plná šířka minus padding
  const headlineWidth = isHorizontal
    ? Math.round(bannerWidth * 0.60) // 60% pro headline u velmi nízkých
    : bannerWidth - (padding * 2);

  return {
    type: 'div',
    props: {
      style: {
        width: headlineWidth,
        fontSize: fontSize,
        fontWeight: 700,
        color: context.brand.palette.primary,
        lineHeight: lineHeight,
        textAlign: isHorizontal ? 'left' : 'center',
        marginBottom: isHorizontal ? 0 : Math.round(padding * 0.8),
        overflow: 'hidden',
      },
      children: text || 'Headline',
    },
  };
}

/**
 * Renderuje subheadline proporcionální k headline
 */
function renderSubheadlineCompact(props: any, context: RenderContext, bannerWidth: number, bannerHeight: number, isSmallBanner: boolean, padding: number, isHorizontal: boolean): any {
  // Pro horizontal layout většinou žádný subheadline
  if (isHorizontal) {
    return null;
  }

  const { fontSize } = props;

  // Subheadline je cca 45-50% z headline velikosti
  const headlineSize = Math.round(Math.sqrt(bannerWidth * bannerHeight) * (bannerWidth / bannerHeight > 1.5 ? 0.08 : 0.10));
  const baseFontSize = Math.round(headlineSize * 0.48);

  return {
    type: 'div',
    props: {
      style: {
        width: bannerWidth - (padding * 2),
        fontSize: fontSize || Math.max(baseFontSize, 14),
        fontWeight: 400,
        color: context.brand.palette.neutral[3] || '#666',
        lineHeight: 1.4,
        fontFamily: context.brand.typography.body.family,
        textAlign: 'center',
        marginBottom: Math.round(padding * 1.0),
      },
      children: 'Subheadline text here',
    },
  };
}

/**
 * Renderuje profesionálně dimenzované CTA tlačítko
 */
function renderCTAProminent(props: any, context: RenderContext, bannerWidth: number, bannerHeight: number, isSmallBanner: boolean, padding: number, isHorizontal: boolean): any {
  const fontSize = props?.fontSize;
  const text = getText(props, 'CTA');

  let ctaWidth: number;
  let ctaHeight: number;
  let marginTop: number;

  if (isHorizontal) {
    // Horizontal layout: CTA na pravé straně
    ctaWidth = Math.min(
      Math.round(bannerWidth * 0.35), // 35% šířky
      Math.round(bannerWidth - (padding * 2))
    );

    // Pro extrémně nízke bannery výrazně omezíme výšku
    if (bannerHeight < 120) {
      ctaHeight = Math.round(bannerHeight * 0.75); // 75% výšky banneru
    } else {
      ctaHeight = Math.round(bannerHeight * 0.60); // 60% výšky banneru
    }
    marginTop = 0;
  } else {
    // Vertical/centered layout: CTA dole
    ctaWidth = Math.min(
      Math.round(bannerWidth * 0.50), // max 50% šířky
      Math.round(bannerWidth - (padding * 2))
    );

    ctaHeight = Math.max(
      Math.round(bannerWidth * 0.11), // 11% šířky
      Math.min(
        Math.round(bannerHeight * 0.12), // max 12% výšky
        52 // max 52px
      )
    );
    marginTop = Math.round(padding * 1.0);
  }

  // Přísný limit výšky CTA - nesmí být větší než banner!
  const maxCtaHeight = Math.round(bannerHeight * 0.80);
  const minCtaHeight = isSmallBanner ? 28 : 32;
  const finalCtaHeight = Math.min(
    Math.max(ctaHeight, minCtaHeight),
    maxCtaHeight
  );

  // Font size pro CTA (cca 35-40% z výšky tlačítka)
  const ctaFontSize = fontSize || Math.round(finalCtaHeight * 0.38);

  return {
    type: 'div',
    props: {
      style: {
        width: ctaWidth,
        height: finalCtaHeight,
        backgroundColor: context.brand.palette.accent,
        borderRadius: Math.round(finalCtaHeight * 0.25), // 25% z výšky = moderní zaoblení
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.max(ctaFontSize, 11),
        fontWeight: 600,
        color: getContrastColor(context.brand.palette.accent),
        cursor: 'pointer',
        boxShadow: '0 3px 10px rgba(0,0,0,0.12)',
        marginTop: marginTop,
        overflow: 'hidden',
      },
      children: text,
    },
  };
}

/**
 * Renderuje logo v rohu - profesionálně dimenzované
 */
function renderLogoCorner(props: any, context: RenderContext, bannerWidth: number, bannerHeight: number): any {
  const { variant = 'mark' } = props;

  // Logo size odvozeno z menšího rozměru
  const minDimension = Math.min(bannerWidth, bannerHeight);

  // Pro extrémně malé bannery (< 120px) zmenšíme logo
  let logoSize: number;
  if (minDimension < 120) {
    logoSize = Math.max(
      Math.round(minDimension * 0.12), // 12% pro malé
      16 // min 16px
    );
  } else {
    logoSize = Math.max(
      Math.round(minDimension * 0.09), // 9% pro normální
      Math.min(36, minDimension * 0.15) // max 36px nebo 15%
    );
  }

  const logoOffset = Math.max(
    6,
    Math.round(minDimension * 0.04) // 4% z min dimension
  );

  // Vždy použijeme mark (ikona) pro roh
  if (context.brand.eagleLogos && context.brand.eagleLogos.mark) {
    return {
      type: 'div',
      props: {
        style: {
          position: 'absolute',
          top: logoOffset,
          right: logoOffset,
          width: logoSize,
          height: logoSize,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0.65,
        },
        children: {
          type: 'img',
          props: {
            src: context.brand.eagleLogos.mark,
            style: {
              width: '100%',
              height: '100%',
              objectFit: 'contain',
            },
          },
        },
      },
    };
  }

  // Fallback - textový značka v rohu
  const brandInitial = (context.brand.name || 'B')[0].toUpperCase();

  return {
    type: 'div',
    props: {
      style: {
        position: 'absolute',
        top: logoOffset,
        right: logoOffset,
        width: logoSize,
        height: logoSize,
        backgroundColor: context.brand.palette.primary,
        borderRadius: logoSize / 2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: 0.55,
        color: '#FFFFFF',
        fontSize: Math.round(logoSize * 0.5),
        fontWeight: 700,
      },
      children: brandInitial,
    },
  };
}

/**
 * Renderuje logo
 * Preferuje Eagle loga, fallback na text-based reprezentaci
 */
function renderLogo(props: any, context: RenderContext): any {
  const { width, height, variant = 'full' } = props;

  // Zkus použít Eagle logo
  if (context.brand.eagleLogos) {
    const eagleLogo = context.brand.eagleLogos[variant === 'mark' ? 'mark' : 'full'];

    if (eagleLogo) {
      return {
        type: 'div',
        props: {
          style: {
            width: width,
            height: height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
          },
          children: {
            type: 'img',
            props: {
              src: eagleLogo,
              style: {
                width: '100%',
                height: '100%',
                objectFit: 'contain',
              },
            },
          },
        },
      };
    }
  }

  // Fallback na text-based logo
  const brandName = context.brand.name || 'Brand';

  if (variant === 'mark') {
    return {
      type: 'div',
      props: {
        style: {
          width: width,
          height: height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: context.brand.palette.primary,
          borderRadius: Math.min(width, height) / 2,
          marginBottom: 16,
        },
        children: '@',
      },
    };
  }

  const textColor = variant === 'inverted' ? '#FFFFFF' : context.brand.palette.primary;
  const bgColor = variant === 'inverted' ? '#333333' : 'transparent';

  return {
    type: 'div',
    props: {
      style: {
        width: width,
        height: height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: '8px 12px',
        backgroundColor: bgColor,
        borderRadius: 6,
        marginBottom: 16,
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              width: height * 0.7,
              height: height * 0.7,
              backgroundColor: context.brand.palette.primary,
              borderRadius: height * 0.35,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            },
            children: '@',
          },
        },
        brandName,
      ],
    },
  };
}

/**
 * Renderuje headline
 */
function renderHeadline(props: any, context: RenderContext): any {
  const { width, fontSize, text } = props;

  return {
    type: 'div',
    props: {
      style: {
        width: width,
        fontSize: fontSize || 32,
        fontWeight: 700,
        color: context.brand.palette.primary,
        lineHeight: 1.2,
        textAlign: 'center',
        marginBottom: 12,
      },
      children: text || 'Headline',
    },
  };
}

/**
 * Renderuje subheadline
 */
function renderSubheadline(props: any, context: RenderContext): any {
  const { width, fontSize } = props;

  return {
    type: 'div',
    props: {
      style: {
        width: width,
        fontSize: fontSize || 16,
        fontWeight: 400,
        color: context.brand.palette.neutral[3] || '#666',
        lineHeight: 1.4,
        fontFamily: context.brand.typography.body.family,
        textAlign: 'center',
        marginBottom: 16,
      },
      children: 'Subheadline text here',
    },
  };
}

/**
 * Renderuje CTA tlačítko
 */
function renderCTA(props: any, context: RenderContext): any {
  const { width, height, fontSize, text = 'CTA' } = props;

  return {
    type: 'div',
    props: {
      style: {
        width: width,
        height: height,
        backgroundColor: context.brand.palette.accent,
        borderRadius: 8,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: fontSize || 14,
        fontWeight: 600,
        color: getContrastColor(context.brand.palette.accent),
        cursor: 'pointer',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        marginTop: 16,
      },
      children: text,
    },
  };
}

/**
 * Renderuje produktový obrázek
 */
function renderProduct(props: any, context: RenderContext): any {
  const { width, height } = props;

  return {
    type: 'div',
    props: {
      style: {
        width: width,
        height: height,
        backgroundColor: '#E0E0E0',
        borderRadius: 12,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 12,
      },
      children: '📦',
    },
  };
}

/**
 * Vrátí kontrastní barvu pro text (bílá nebo černá)
 */
function getContrastColor(hexColor: string): string {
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

/**
 * Generuje JSX string z React elementu (pro debugging)
 */
export function generateBannerTemplate(
  solution: LayoutSolution,
  context: RenderContext
): string {
  // Pro debugging - generuje readable JSX string
  const element = generateBannerElement(solution, context);
  return elementToString(element);
}

/**
 * Převede React element na string reprezentaci
 */
function elementToString(element: any, indent: number = 0): string {
  const spaces = ' '.repeat(indent);

  if (!element || typeof element !== 'object') {
    return `${spaces}${String(element)}`;
  }

  if (element.type === 'img') {
    const src = element.props?.src || '';
    return `${spaces}<img src="${src}" />`;
  }

  const type = element.type || 'div';
  const style = element.props?.style;
  const children = element.props?.children;

  let styleStr = '';
  if (style && typeof style === 'object') {
    styleStr = Object.entries(style)
      .map(([key, value]) => {
        const cssKey = key.replace(/([A-Z])/g, '-$1').toLowerCase();
        const cssValue = typeof value === 'number' ? `${value}px` : value;
        return `${cssKey}: ${cssValue}`;
      })
      .join('; ');
  }

  let childrenStr = '';
  if (children !== undefined) {
    if (Array.isArray(children)) {
      if (children.length > 0) {
        childrenStr = '\n' + children.map(child => elementToString(child, indent + 2)).join('\n') + `\n${spaces}`;
      }
    } else if (typeof children === 'object') {
      childrenStr = '\n' + elementToString(children, indent + 2) + `\n${spaces}`;
    } else {
      childrenStr = String(children);
    }
  }

  if (styleStr) {
    return `${spaces}<${type} style="${styleStr}">${childrenStr}</${type}>`;
  } else {
    return `${spaces}<${type}>${childrenStr}</${type}>`;
  }
}
