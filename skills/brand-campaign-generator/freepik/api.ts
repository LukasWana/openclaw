/**
 * Freepik API Client - Real Implementation
 * Generování vizuálů pomocí Freepik Mystic API
 */

interface FreepikImageRequest {
  text: string;
  resolution: string;
  negative_prompt?: string;
  num_images: number;
  image_size?: string;
}

interface FreepikResponse {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  images?: Array<{
    url: string;
    id: string;
  }>;
}

const API_KEY = 'FPSXb2f40bbf0f0155fa67270604db11d23b';
const API_BASE = 'https://api.freepik.com/v1/mystic';

/**
 * Generuje vizuál pomocí Freepik API
 */
export async function generateFreepikImage(
  prompt: string,
  options: {
    style?: string;
    colors?: string[];
    mood?: string;
    width?: number;
    height?: number;
  } = {}
): Promise<string> {
  const { width = 1080, height = 1080, style = 'realistic', mood = 'professional' } = options;

  console.log(`🎨 Generating Freepik image...`);
  console.log(`   Prompt: ${prompt}`);
  console.log(`   Style: ${style}, Mood: ${mood}`);
  console.log(`   Size: ${width}x${height}`);

  try {
    // 1. Request image generation
    const requestBody: FreepikImageRequest = {
      text: `${prompt}, ${style} style, ${mood} mood, professional quality, flat design`,
      resolution: `${width}x${height}`,
      negative_prompt: 'blurry, distorted, low quality, ugly, bad anatomy',
      num_images: 1,
      image_size: 'square',
    };

    const response = await fetch(`${API_BASE}/text-to-image`, {
      method: 'POST',
      headers: {
        'x-api-key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Freepik API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const result = (await response.json()) as FreepikResponse;

    console.log(`   ✅ Request created: ${result.id}`);
    console.log(`   Status: ${result.status}`);

    // 2. Poll for completion
    const imageUrl = await pollForResult(result.id);

    console.log(`   ✅ Image ready: ${imageUrl}`);

    return imageUrl;
  } catch (error) {
    console.error(`   ❌ Freepik API failed: ${error}`);
    throw error;
  }
}

/**
 * Polluje dokud není hotovo
 */
async function pollForResult(requestId: string, maxAttempts = 30): Promise<string> {
  console.log(`   ⏳ Polling for completion...`);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(`${API_BASE}/text-to-image/${requestId}`, {
        headers: {
          'x-api-key': API_KEY,
        },
      });

      if (!response.ok) {
        throw new Error(`Status check failed: ${response.status}`);
      }

      const result = (await response.json()) as FreepikResponse;

      if (result.status === 'completed' && result.images && result.images.length > 0) {
        console.log(`   ✅ Completed in ${attempt + 1} attempts`);
        return result.images[0].url;
      }

      if (result.status === 'failed') {
        throw new Error('Freepik generation failed');
      }

      // Wait 2 seconds before next poll
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error) {
      console.error(`   Poll attempt ${attempt + 1} failed: ${error}`);

      if (attempt === maxAttempts - 1) {
        throw error;
      }

      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  throw new Error('Timeout waiting for Freepik generation');
}

/**
 * Stáhne a uloží obrázek
 */
export async function downloadImage(
  url: string,
  outputPath: string
): Promise<void> {
  console.log(`   📥 Downloading image...`);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download image: ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  // Ulož obrázek
  const fs = await import('fs/promises');
  await fs.mkdir(require('path').dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, buffer);

  console.log(`   ✅ Saved: ${outputPath}`);
}

/**
 * Generuje hlavní vizuál pro kampaň
 */
export async function generateCampaignVisual(
  campaignId: string,
  prompt: string,
  style: any,
  outputPath: string
): Promise<string> {
  console.log(`\n🎨 Generating campaign visual for ${campaignId}...`);

  const imageUrl = await generateFreepikImage(prompt, {
    style: style.mood || 'professional',
    mood: style.mood || 'professional',
    colors: style.colors?.map((c: any) => c.color) || [],
    width: 1920,
    height: 1920,
  });

  await downloadImage(imageUrl, outputPath);

  return outputPath;
}
