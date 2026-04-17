/**
 * Eagle Banner Saver
 * Automaticky ukládá vygenerované bannery do Eagle
 */

interface EagleAddItemRequest {
  path: string;              // Local file path
  name?: string;             // Custom name
  tags?: string[];           // Tags
  folders?: string[];        // Folder IDs
  annotation?: string;       // Notes/description
}

interface EagleAddItemResponse {
  status: string;
  data?: {
    id: string;              // New item ID
  };
}

interface EagleBatchAddRequest {
  items: EagleAddItemRequest[];
}

interface EagleBatchAddResponse {
  status: string;
  data?: {
    ids: string[];           // New item IDs
  };
}

const EAGLE_API_BASE = 'http://localhost:41595';

/**
 * Uloží jeden banner do Eagle
 */
export async function saveBannerToEagle(
  bannerPath: string,
  options: {
    name?: string;
    tags?: string[];
    folders?: string[];
    annotation?: string;
  } = {}
): Promise<string | null> {
  try {
    // Import path modulu
    const path = await import('path');

    // Převeď na absolutní cestu a Windows formát
    const absolutePath = path.resolve(process.cwd(), bannerPath);
    const formattedPath = absolutePath.replace(/\//g, '\\\\');

    const requestBody: EagleAddItemRequest = {
      path: formattedPath,
      ...options
    };

    console.log(`   💾 Saving to Eagle: ${options.name || bannerPath}`);
    console.log(`   📁 Absolute path: ${formattedPath}`);

    const response = await fetch(`${EAGLE_API_BASE}/api/v2/item/add`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Eagle API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const result: EagleAddItemResponse = await response.json();

    if (result.status === 'success' && result.data?.id) {
      console.log(`   ✅ Saved to Eagle: ${result.data.id}`);
      return result.data.id;
    } else {
      console.warn(`   ⚠️  Eagle returned unexpected response:`, result);
      return null;
    }

  } catch (error) {
    console.error(`   ❌ Failed to save to Eagle:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Hromadně uloží více bannerů do Eagle (efektivnější)
 */
export async function saveBannersToEagle(
  banners: Array<{
    path: string;
    name?: string;
    tags?: string[];
    folders?: string[];
    annotation?: string;
  }>
): Promise<string[]> {
  if (banners.length === 0) return [];

  try {
    // Eagle API supports batch add up to 1000 items
    const requestBody: EagleBatchAddRequest = {
      items: banners
    };

    console.log(`   💾 Batch saving ${banners.length} banners to Eagle...`);

    const response = await fetch(`${EAGLE_API_BASE}/api/v2/item/add`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`Eagle API error: ${response.status} ${response.statusText}`);
    }

    const result: EagleBatchAddResponse = await response.json();

    if (result.status === 'success' && result.data?.ids) {
      console.log(`   ✅ Saved ${result.data.ids.length} banners to Eagle`);
      return result.data.ids;
    } else {
      console.warn(`   ⚠️  Eagle returned unexpected response:`, result);
      return [];
    }

  } catch (error) {
    console.error(`   ❌ Failed to batch save to Eagle:`, error instanceof Error ? error.message : error);
    return [];
  }
}

/**
 * Generuje inteligentní názvy a tagy pro banner
 */
export function generateBannerMetadata(
  campaignId: string,
  format: string,
  platform: string,
  variantId?: string
): {
  name: string;
  tags: string[];
  annotation: string;
} {
  const baseName = variantId
    ? `${campaignId}_${variantId}_${format}`
    : `${campaignId}_${format}`;

  const tags = [
    'banner',
    'generated',
    campaignId,
    platform,
    format,
    variantId || 'default'
  ];

  const annotation = `Generated banner for ${campaignId}\nFormat: ${format}\nPlatform: ${platform}\n${variantId ? `Variant: ${variantId}\n` : ''}Generated: ${new Date().toISOString()}`;

  return {
    name: baseName,
    tags,
    annotation
  };
}

/**
 * Zjistí, zda je Eagle API dostupné
 */
export async function isEagleApiAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${EAGLE_API_BASE}/api/v2/item/countAll`, {
      method: 'GET'
    });

    return response.ok;
  } catch {
    return false;
  }
}
