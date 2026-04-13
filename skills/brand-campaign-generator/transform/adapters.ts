/**
 * Intelligent Transformation Module
 * Text zkrácení, logo substituce, orientace změna
 */

export interface TextTransformResult {
  original: string;
  transformed: string;
  method: 'preserve' | 'shorten' | 'minimal' | 'drop';
  confidence: number; // 0-1
}

export interface LogoTransformResult {
  variant: 'full' | 'mark' | 'inverted' | 'minimal';
  reason: string;
}

/**
 * Text zkrácení podle dostupného prostoru
 */
export class TextAdapter {
  /**
   * Zkrátí text na cílovou délku
   */
  static shortenToLength(
    text: string,
    targetLength: number,
    options: {
      preserveWords?: boolean;
      ellipsis?: string;
      aggressive?: boolean;
    } = {}
  ): TextTransformResult {
    const {
      preserveWords = true,
      ellipsis = '...',
      aggressive = false
    } = options;

    if (text.length <= targetLength) {
      return {
        original: text,
        transformed: text,
        method: 'preserve',
        confidence: 1.0
      };
    }

    if (preserveWords) {
      // Zachovej celá slova, zkrátit na max 2-3
      const words = text.split(' ');
      if (words.length <= 2) {
        return {
          original: text,
          transformed: text,
          method: 'preserve',
          confidence: 1.0
        };
      }

      // První slovo + ellipsis
      if (aggressive) {
        return {
          original: text,
          transformed: words[0] + ellipsis,
          method: 'shorten',
          confidence: 0.7
        };
      }

      // První dvě slova + ellipsis
      const shortened = words.slice(0, 2).join(' ') + ellipsis;
      if (shortened.length <= targetLength) {
        return {
          original: text,
          transformed: shortened,
          method: 'shorten',
          confidence: 0.9
        };
      }

      // Pouze první slovo
      return {
        original: text,
        transformed: words[0] + ellipsis,
        method: 'minimal',
        confidence: 0.5
      };
    }

    // Znak po znaku
    return {
      original: text,
      transformed: text.substring(0, targetLength - ellipsis.length) + ellipsis,
      method: 'shorten',
      confidence: 0.6
    };
  }

  /**
   * Generování alternativních kratších textů
   */
  static generateAlternatives(text: string): string[] {
    const alternatives: string[] = [];

    // 1. Zkrácení na první slovo
    const words = text.split(' ');
    if (words.length > 1) {
      alternatives.push(words[0] + '...');
    }

    // 2. Zkratky variant (pokud je to věta)
    if (text.includes('Domluvit schůzku')) {
      alternatives.push('Domluvit...');
    }
    if (text.includes('Zjistit více')) {
      alternatives.push('Více');
    }
    if (text.includes('Koupit')) {
      alternatives.push('Kup');
    }

    // 3. Zkratka zleva (např. "slevu" → "%")
    if (text.includes('50 % sleva')) {
      alternatives.push('50 % sleva');
    }

    return alternatives.length > 0 ? alternatives : [text + '...'];
  }

  /**
   * Změna orientace textu pro úzké bannery
   */
  static orientVertical(text: string): string {
    // Nahraď mezery za <br> pro svislý layout
    // Tohle se řeší až v satori JSX
    return text;
  }
}

/**
 * Logo adaptér pro substituci variant
 */
export class LogoAdapter {
  /**
   * Vyber správné varianty loga podle prostoru
   */
  static selectVariant(
    availableWidth: number,
    availableHeight: number,
    options: {
      hasFull?: boolean;
      hasMark?: boolean;
      hasInverted?: boolean;
      minSize?: number;
    } = {}
  ): LogoTransformResult {
    const { hasFull = true, hasMark = true, minSize = 24 } = options;

    // Checknej od nejmenšího po největší
    // 1. Pokud je příliš malé, dropni ho
    if (availableWidth < minSize) {
      return {
        variant: 'drop',
        reason: `Width ${availableWidth}px too small, dropping logo`
      };
    }

    // 2. Pokud je velmi malé, zkus minimal
    if (availableWidth < 60) {
      return {
        variant: 'minimal',
        reason: `Width ${availableWidth}px very small, using minimal`
      };
    }

    // 3. Pokud je málo místa, zkus mark-only
    if (availableWidth < 80 && hasMark) {
      return {
        variant: 'mark',
        reason: `Width ${availableWidth}px < 80px, using mark`
      };
    }

    // 4. Výchozí: full logo
    return {
      variant: 'full',
      reason: `Sufficient space (${availableWidth}px), using full`
    };
  }

  /**
   * Zjistí, zda je logo čitelné na daném pozadí
   */
  static isReadableOnBackground(
    logoVariant: string,
    backgroundColor: string
  ): boolean {
    // Jednoduchý kontrast check
    // V reálné implementaci bys použil chroma-js nebo podobný
    return true; // Placeholder
  }
}
