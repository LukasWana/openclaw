/**
 * Simple Layout Solver
 * Zjednodušená verze linear programming solveru pro MVP
 *
 * Pro MVP používá heuristický přístup místo plného LP solveru
 * Iterativní refinement s hodnocením podle element_priority
 */

import { TextAdapter, LogoAdapter } from '../transform/adapters.js';

export interface Element {
  id: string;
  type: 'logo' | 'headline' | 'subheadline' | 'cta' | 'product' | 'disclaimer';
  idealX: number; // Ideální pozice v master designu (relativní)
  idealY: number;
  idealW: number;
  idealH: number;
  priority: number; // 1-10, 1 = nejdůležitější
}

export interface LayoutConstraints {
  width: number;
  height: number;
  safeZone: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  minHeadlineSize: number;
  minBodySize: number;
  minCtaSize: number;
  minLogoSize: number;
  ctaPadding: number;
  maxHeadlineChars: number;
  maxBodyChars: number;
}

export interface LayoutSolution {
  elements: Map<string, {
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize?: number;
    text?: string;
    transformed?: boolean;
  }>;
  dropped: string[]; // Elementy které se nevešly
  warnings: string[];
}

/**
 * Jednoduchý layout solver pro MVP
 */
export class LayoutSolver {
  /**
   * Vyřeší layout pro daný formát
   */
  static solve(
    elements: Element[],
    constraints: LayoutConstraints,
    priorities: string[] // ['value_prop', 'cta', 'headline', 'subheadline', 'logo']
  ): LayoutSolution {
    const solution = new Map();
    const dropped: string[] = [];
    const warnings: string[] = [];

    // Seřadit elementy podle priority
    const sortedElements = [...elements].sort((a, b) =>
      priorities.indexOf(a.type) - priorities.indexOf(b.type)
    );

    let availableHeight = constraints.height;
    let availableWidth = constraints.width;

    // Projdi elementy a pokus je umístit
    for (const element of sortedElements) {
      const result = this.placeElement(
        element,
        constraints,
        { availableWidth, availableHeight }
      );

      if (result.placed) {
        solution.set(element.id, result.layout);
        availableHeight -= result.usedHeight;
        warnings.push(...result.warnings);
      } else {
        dropped.push(element.id);
      }
    }

    return {
      elements: solution,
      dropped,
      warnings
    };
  }

  /**
   * Pokusí umístit element
   */
  private static placeElement(
    element: Element,
    constraints: LayoutConstraints,
    context: {
      availableWidth: number;
      availableHeight: number;
    }
  ): {
    placed: boolean;
    layout?: any;
    usedHeight?: number;
    warnings?: string[];
  } {
    const { availableWidth, availableHeight } = context;

    // Specifické logika pro různé typy elementů
    switch (element.type) {
      case 'logo':
        return this.placeLogo(element, constraints, context);

      case 'headline':
        return this.placeHeadline(element, constraints, context);

      case 'subheadline':
        return this.placeSubheadline(element, constraints, context);

      case 'cta':
        return this.placeCTA(element, constraints, context);

      case 'product':
        return this.placeProduct(element, constraints, context);

      default:
        return { placed: false };
    }
  }

  /**
   * Umístění loga
   */
  private static placeLogo(
    element: Element,
    constraints: LayoutConstraints,
    context: { availableWidth: number; availableHeight: number }
  ): {
    placed: boolean;
    layout?: any;
    usedHeight?: number;
    warnings?: string[];
  } {
    const { availableWidth, availableHeight } = context;

    // Logo adaptér vybere variantu
    const logoResult = LogoAdapter.selectVariant(
      availableWidth,
      availableHeight,
      { minSize: constraints.minLogoSize }
    );

    if (logoResult.variant === 'drop') {
      return {
        placed: false,
        warnings: [`Logo dropped: ${logoResult.reason}`]
      };
    }

    // Výpočet velikosti loga
    let logoWidth = element.idealW;
    let logoHeight = element.idealH;

    if (logoResult.variant === 'mark') {
      const scale = 0.5; // Mark je cca 50% full loga
      logoWidth = element.idealW * scale;
      logoHeight = element.idealH * scale;
    } else if (logoResult.variant === 'minimal') {
      const scale = 0.3;
      logoWidth = element.idealW * scale;
      logoHeight = element.idealH * scale;
    }

    // Kontrola zda se vejde
    if (logoWidth > availableWidth || logoHeight > availableHeight) {
      return {
        placed: false,
        warnings: [`Logo too large: ${logoWidth}x${logoHeight} vs ${availableWidth}x${availableHeight}`]
      };
    }

    // Pozice loga (default: top-left)
    const x = constraints.safeZone.left;
    const y = constraints.safeZone.top;

    return {
      placed: true,
      layout: {
        x,
        y,
        width: logoWidth,
        height: logoHeight,
        variant: logoResult.variant
      },
      usedHeight: logoHeight,
      warnings: logoResult.variant !== 'full' ? [`Using ${logoResult.variant} logo`] : []
    };
  }

  /**
   * Umístění headline
   */
  private static placeHeadline(
    element: Element,
    constraints: LayoutConstraints,
    context: { availableWidth: number; availableHeight: number }
  ): {
    placed: boolean;
    layout?: any;
    usedHeight?: number;
    warnings?: string[];
  } {
    const { availableWidth, availableHeight } = context;

    // Zkus text zkrátit
    const textResult = TextAdapter.shortenToLength(
      element.type === 'headline' ? 'Tvůj brand. Náš boost.' : 'Zvyšeme prodeje',
      availableWidth / 10, // Odhad 10px na znak
      { preserveWords: true }
    );

    // Výpočet font size
    let fontSize = Math.max(constraints.minHeadlineSize, availableWidth / 20);
    if (fontSize < constraints.minHeadlineSize) {
      return {
        placed: false,
        warnings: [`Headline too small: ${fontSize}px < ${constraints.minHeadlineSize}px`]
      };
    }

    // Odhad výšky textu
    const textHeight = fontSize * 1.2; // Line-height 1.2

    // Zkontroluj zda se vejde
    if (textHeight > availableHeight) {
      return {
        placed: false,
        warnings: [`Headline too tall: ${textHeight}px > ${availableHeight}px`]
      };
    }

    return {
      placed: true,
      layout: {
        x: constraints.safeZone.left,
        y: constraints.safeZone.top,
        width: availableWidth - constraints.safeZone.left - constraints.safeZone.right,
        height: textHeight,
        fontSize,
        text: textResult.transformed,
        transformed: textResult.method !== 'preserve'
      },
      usedHeight: textHeight,
      warnings: textResult.method !== 'preserve' ? [`Text shortened: ${textResult.original} → ${textResult.transformed}`] : []
    };
  }

  /**
   * Umístění subheadline
   */
  private static placeSubheadline(
    element: Element,
    constraints: LayoutConstraints,
    context: { availableWidth: number; availableHeight: number }
  ): {
    placed: boolean;
    layout?: any;
    usedHeight?: number;
    warnings?: string[];
  } {
    const { availableWidth, availableHeight } = context;

    // Subheadline je volitelné, zkusíme pokud je místo
    if (availableHeight < 40) {
      return { placed: false };
    }

    const fontSize = Math.max(constraints.minBodySize, Math.min(16, availableWidth / 25));
    const textHeight = fontSize * 1.4;

    if (textHeight > availableHeight) {
      return { placed: false };
    }

    return {
      placed: true,
      layout: {
        x: constraints.safeZone.left,
        y: constraints.safeZone.top + 20, // Pod headline
        width: availableWidth - constraints.safeZone.left - constraints.safeZone.right,
        height: textHeight,
        fontSize
      },
      usedHeight: textHeight,
      warnings: []
    };
  }

  /**
   * Umístění CTA
   */
  private static placeCTA(
    element: Element,
    constraints: LayoutConstraints,
    context: { availableWidth: number; availableHeight: number }
  ): {
    placed: boolean;
    layout?: any;
    usedHeight?: number;
    warnings?: string[];
  } {
    const { availableWidth, availableHeight } = context;

    // Minimální velikost CTA
    const minCtaHeight = constraints.minCtaSize + constraints.ctaPadding * 2;
    const minCtaWidth = 80 + constraints.ctaPadding * 2;

    if (availableHeight < minCtaHeight || availableWidth < minCtaWidth) {
      return {
        placed: false,
        warnings: [`Insufficient space for CTA: ${availableWidth}x${availableHeight}`]
      };
    }

    // CTA spodní, centrované
    const ctaHeight = Math.max(minCtaHeight, Math.min(50, availableHeight / 4));
    const ctaWidth = Math.max(minCtaWidth, Math.min(200, availableWidth - constraints.safeZone.left - constraints.safeZone.right));

    return {
      placed: true,
      layout: {
        x: (availableWidth - ctaWidth) / 2, // Centrované
        y: availableHeight - ctaHeight - constraints.safeZone.bottom,
        width: ctaWidth,
        height: ctaHeight,
        fontSize: constraints.minCtaSize
      },
      usedHeight: ctaHeight,
      warnings: []
    };
  }

  /**
   * Umístění produktu
   */
  private static placeProduct(
    element: Element,
    constraints: LayoutConstraints,
    context: { availableWidth: number; availableHeight: number }
  ): {
    placed: boolean;
    layout?: any;
    usedHeight?: number;
    warnings?: string[];
  } {
    const { availableWidth, availableHeight } = context;

    // Produkt vždy zbylo největší, dáme mu zbylý prostor
    const productHeight = Math.max(100, availableHeight * 0.6);
    const productWidth = availableWidth - constraints.safeZone.left - constraints.safeZone.right;

    return {
      placed: true,
      layout: {
        x: constraints.safeZone.left,
        y: constraints.safeZone.top,
        width: productWidth,
        height: productHeight,
        objectFit: 'cover'
      },
      usedHeight: productHeight,
      warnings: []
    };
  }
}
