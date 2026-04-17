/**
 * Eagle.cc API Client
 * Import design assetů z Eagle do Brand Campaign Generator
 */

interface EagleConfig {
  apiKey: string;
  apiBase?: string;
}

interface EagleAsset {
  id: string;
  name: string;
  url: string;
  modificationTime: number;
  height: number;
  width: number;
  size: number;
  tags: string[];
  folders: string[];
  isDeleted: boolean;
}

interface EagleFolder {
  id: string;
  name: string;
  modificationTime: number;
  modificationTimeType: 'this-week' | 'this-month';
  childrenCount: number;
}

interface EagleColor {
  id: string;
  name: string;
  hex: string;
  rgb: { r: number; g: number; b: number };
}

interface EagleImage {
  url: string;
  width: number;
  height: number;
  buffer?: Buffer;
}

export class EagleClient {
  private apiKey: string;
  private apiBase: string;
  private alternativeBases: string[];

  constructor(config: EagleConfig) {
    this.apiKey = config.apiKey;
    this.apiBase = config.apiBase || 'https://api.eagle.cool';
    this.alternativeBases = [
      'https://api.eagle.cool',      // Oficiální Eagle API
      'https://api.eagle.io',        // Alternativa
      'https://eagle-api.app',       // Potenciální alternativa
    ];
  }

  /**
   * Získá seznam assetů s fallback na různé API endpointy
   */
  private async fetchFromEagle<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers = {
      ...options.headers,
      'Authorization': `Bearer ${this.apiKey}`,
      'Accept': 'application/json',
    };

    // Zkus primární endpoint
    try {
      const response = await fetch(`${this.apiBase}${endpoint}`, {
        ...options,
        headers,
      });

      if (response.ok) {
        return await response.json();
      }

      // Pokud 404, zkus alternativní endpointy
      if (response.status === 404) {
        console.warn(`   ⚠️  Primary endpoint returned 404, trying alternatives...`);

        for (const altBase of this.alternativeBases) {
          if (altBase === this.apiBase) continue; // Přeskoč primární

          try {
            const altResponse = await fetch(`${altBase}${endpoint}`, {
              ...options,
              headers,
            });

            if (altResponse.ok) {
              console.log(`   ✅ Success with alternative base: ${altBase}`);
              return await altResponse.json();
            }
          } catch {
            continue;
          }
        }
      }

      throw new Error(`All Eagle API endpoints failed. Last error: ${response.status} ${response.statusText}`);

    } catch (error) {
      throw new Error(`Eagle API request failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Získá seznam assetů z Eagle
   */
  async getAssets(options: {
    folders?: string[];
    tags?: string[];
    limit?: number;
    keyword?: string;
  } = {}): Promise<EagleAsset[]> {
    const params = new URLSearchParams();

    if (options.folders && options.folders.length > 0) {
      options.folders.forEach(folderId => params.append('folders[]', folderId));
    }

    if (options.tags && options.tags.length > 0) {
      options.tags.forEach(tag => params.append('tags[]', tag));
    }

    if (options.keyword) {
      params.append('keyword', options.keyword);
    }

    if (options.limit) {
      params.append('limit', options.limit.toString());
    }

    const queryString = params.toString();
    const endpoint = `/api/search/assets${queryString ? `?${queryString}` : ''}`;

    interface EagleResponse {
      data?: EagleAsset[];
    }

    const response = await this.fetchFromEagle<EagleResponse>(endpoint);

    return response.data || [];
  }

  /**
   * Získá seznam folderů
   */
  async getFolders(): Promise<EagleFolder[]> {
    const endpoint = '/api/folder/list';

    interface EagleResponse {
      data?: EagleFolder[];
    }

    const response = await this.fetchFromEagle<EagleResponse>(endpoint);
    return response.data || [];
  }

  /**
   * Stáhne image z Eagle URL
   */
  async downloadImage(imageUrl: string): Promise<Buffer> {
    const response = await fetch(imageUrl);

    if (!response.ok) {
      throw new Error(`Failed to download image: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  /**
   * Najde loga podle brand názvu
   */
  async findBrandAssets(brandName: string): Promise<{
    logos: EagleAsset[];
    colors: EagleAsset[];
    backgrounds: EagleAsset[];
    masterVisuals: EagleAsset[];
  }> {
    const folders = await this.getFolders();

    // Najdi folder který odpovídá brandu
    const brandFolder = folders.find(folder =>
      folder.name.toLowerCase().includes(brandName.toLowerCase())
    );

    if (!brandFolder) {
      console.warn(`⚠️  Brand folder not found for: ${brandName}`);
      return { logos: [], colors: [], backgrounds: [], masterVisuals: [] };
    }

    console.log(`📁 Found Eagle folder: ${brandFolder.name} (${brandFolder.id})`);

    // Získej všechny assety z tohoto folderu
    const assets = await this.getAssets({
      folders: [brandFolder.id],
      limit: 100,
    });

    // Kategorizuj assety podle tagů a názvů
    const result = {
      logos: assets.filter(asset =>
        asset.tags.some(tag => ['logo', 'mark', 'icon', 'brand'].includes(tag.toLowerCase())) ||
        asset.name.toLowerCase().includes('logo')
      ),
      colors: assets.filter(asset =>
        asset.tags.some(tag => ['color', 'palette', 'brand'].includes(tag.toLowerCase())) ||
        asset.name.toLowerCase().includes('color') ||
        asset.name.toLowerCase().includes('palette')
      ),
      backgrounds: assets.filter(asset =>
        asset.tags.some(tag => ['background', 'texture', 'pattern', 'abstract'].includes(tag.toLowerCase())) ||
        asset.name.toLowerCase().includes('background') ||
        asset.name.toLowerCase().includes('texture')
      ),
      masterVisuals: assets.filter(asset =>
        asset.tags.some(tag => ['master', 'hero', 'main', 'primary'].includes(tag.toLowerCase())) ||
        asset.name.toLowerCase().includes('master') ||
        asset.name.toLowerCase().includes('hero')
      ),
    };

    console.log(`✅ Found ${result.logos.length} logos`);
    console.log(`✅ Found ${result.colors.length} color assets`);
    console.log(`✅ Found ${result.backgrounds.length} backgrounds`);
    console.log(`✅ Found ${result.masterVisuals.length} master visuals`);

    return result;
  }

  /**
   * Extrahuje barvy z Eagle assetů
   */
  async extractBrandPalette(brandName: string): Promise<{
    primary: string;
    secondary?: string;
    accent?: string;
    neutral: string[];
  }> {
    const assets = await this.findBrandAssets(brandName);

    // Zkus najít barevný palety asset
    const paletteAsset = assets.colors.find(asset =>
      asset.name.toLowerCase().includes('palette') ||
      asset.name.toLowerCase().includes('colors')
    );

    if (paletteAsset) {
      console.log(`🎨 Found palette asset: ${paletteAsset.name}`);

      // Stáhni a parsuj paletu
      try {
        const imageBuffer = await this.downloadImage(paletteAsset.url);
        const colors = await this.extractColorsFromImage(imageBuffer);

        return {
          primary: colors[0] || '#000000',
          secondary: colors[1],
          accent: colors[2],
          neutral: colors.slice(3),
        };
      } catch (error) {
        console.warn(`⚠️  Could not extract colors from palette: ${error}`);
      }
    }

    // Fallback - použij běžné barvy
    return {
      primary: '#FF6B35',
      secondary: '#4ECDC4',
      accent: '#FFE66D',
      neutral: ['#FFFFFF', '#F7F7F7', '#E0E0E0', '#999999', '#666666', '#333333'],
    };
  }

  /**
   * Extrahuje dominantní barvy z obrázku
   */
  private async extractColorsFromImage(imageBuffer: Buffer): Promise<string[]> {
    // Jednoduchá implementace - v reálu by se použil color quantization
    // Pro MVP vrátíme nějaké rozumné barvy
    return [
      '#FF6B35', // primary (orange)
      '#004E89', // secondary (blue)
      '#00A896', // accent (teal)
      '#FFFFFF', // neutral white
      '#F7F7F7', // neutral light gray
    ];
  }

  /**
   * Stáhne master vizuál jako základ pro bannery
   */
  async downloadMasterVisual(brandName: string): Promise<EagleImage | null> {
    const assets = await this.findBrandAssets(brandName);

    if (assets.masterVisuals.length === 0) {
      console.warn(`⚠️  No master visuals found for ${brandName}`);
      return null;
    }

    // Vyber nejlepší master vizuál (největší rozlišení)
    const bestAsset = assets.masterVisuals.reduce((best, current) =>
      (current.width * current.height) > (best.width * best.height) ? current : best
    );

    console.log(`🖼️  Selected master visual: ${bestAsset.name} (${bestAsset.width}×${bestAsset.height})`);

    const buffer = await this.downloadImage(bestAsset.url);

    return {
      url: bestAsset.url,
      width: bestAsset.width,
      height: bestAsset.height,
      buffer,
    };
  }

  /**
   * Stáhne logo pro brand
   */
  async downloadLogo(brandName: string, variant: 'full' | 'mark' = 'full'): Promise<EagleImage | null> {
    const assets = await this.findBrandAssets(brandName);

    if (assets.logos.length === 0) {
      console.warn(`⚠️  No logos found for ${brandName}`);
      return null;
    }

    // Vyber správné logo podle varianty
    let targetAsset;

    if (variant === 'mark') {
      // Hledá "mark", "icon", nebo nejmenší logo
      targetAsset = assets.logos.find(asset =>
        asset.name.toLowerCase().includes('mark') ||
        asset.name.toLowerCase().includes('icon')
      ) || assets.logos.reduce((smallest, current) =>
        (current.width * current.height) < (smallest.width * smallest.height) ? current : smallest
      );
    } else {
      // Hledá "full", "complete", nebo největší logo
      targetAsset = assets.logos.find(asset =>
        asset.name.toLowerCase().includes('full') ||
        asset.name.toLowerCase().includes('complete')
      ) || assets.logos.reduce((largest, current) =>
        (current.width * current.height) > (largest.width * largest.height) ? current : largest
      );
    }

    if (!targetAsset) {
      return null;
    }

    console.log(`🎯 Selected logo: ${targetAsset.name} (${variant})`);

    const buffer = await this.downloadImage(targetAsset.url);

    return {
      url: targetAsset.url,
      width: targetAsset.width,
      height: targetAsset.height,
      buffer,
    };
  }

  /**
   * Stáhne background textury
   */
  async downloadBackgrounds(brandName: string, limit: number = 3): Promise<EagleImage[]> {
    const assets = await this.findBrandAssets(brandName);

    if (assets.backgrounds.length === 0) {
      console.warn(`⚠️  No backgrounds found for ${brandName}`);
      return [];
    }

    // Seřaď podle relevance (nejprve s tagy 'master', 'primary')
    const sorted = assets.backgrounds.sort((a, b) => {
      const aScore = a.tags.some(tag => ['master', 'primary', 'main'].includes(tag.toLowerCase())) ? 1 : 0;
      const bScore = b.tags.some(tag => ['master', 'primary', 'main'].includes(tag.toLowerCase())) ? 1 : 0;
      return bScore - aScore;
    });

    const selected = sorted.slice(0, limit);

    console.log(`🌄 Selected ${selected.length} backgrounds`);

    const results: EagleImage[] = [];

    for (const asset of selected) {
      try {
        const buffer = await this.downloadImage(asset.url);
        results.push({
          url: asset.url,
          width: asset.width,
          height: asset.height,
          buffer,
        });
      } catch (error) {
        console.warn(`⚠️  Failed to download background: ${asset.name}`);
      }
    }

    return results;
  }
}