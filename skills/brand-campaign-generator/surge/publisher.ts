/**
 * Surge Publisher
 * Publikuje vygenerované bannery na Surge.sh static hosting
 */

import fs from 'fs/promises';
import path from 'path';

interface CampaignData {
  campaign_id: string;
  brand: string;
  variants: Array<{
    id: string;
    headline: string;
    subheadline?: string;
    cta: { text: string };
  }>;
  formats: string[];
  generated: Array<{
    variant: string;
    format: string;
    platform: string;
    path: string;
    url?: string;
  }>;
}

/**
 * Generuje HTML galerii pro Surge.sh
 */
export async function generateSurgeGallery(
  campaignData: CampaignData,
  outputDir: string
): Promise<string> {
  console.log(`\n🌐 Generating Surge gallery...`);

  const galleryHtml = generateGalleryHTML(campaignData);

  const galleryPath = path.join(outputDir, 'index.html');
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(galleryPath, galleryHtml);

  console.log(`✅ Gallery generated: ${galleryPath}`);
  return galleryPath;
}

/**
 * Generuje HTML pro galerii
 */
function generateGalleryHTML(data: CampaignData): string {
  const variants = data.variants || [];
  const formats = data.formats || [];
  const generated = data.generated || [];

  // Group by variant
  const byVariant: Record<string, any[]> = {};
  generated.forEach(item => {
    if (!byVariant[item.variant]) {
      byVariant[item.variant] = [];
    }
    byVariant[item.variant].push(item);
  });

  return `<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${data.campaign_id} - EmailMachine Campaign</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        .container {
            max-width: 1400px;
            margin: 0 auto;
        }
        header {
            background: white;
            border-radius: 12px;
            padding: 30px;
            margin-bottom: 30px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
        }
        h1 {
            color: #333;
            font-size: 28px;
            margin-bottom: 10px;
        }
        .meta {
            color: #666;
            font-size: 14px;
        }
        .variant {
            background: white;
            border-radius: 12px;
            padding: 30px;
            margin-bottom: 20px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
        }
        .variant h2 {
            color: #FF6B35;
            font-size: 20px;
            margin-bottom: 15px;
        }
        .variant-info {
            background: #f8f9fa;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 20px;
            font-size: 14px;
        }
        .variant-info strong {
            color: #333;
        }
        .formats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
        }
        .format-item {
            border: 2px solid #e0e0e0;
            border-radius: 8px;
            padding: 15px;
            background: #fafafa;
        }
        .format-item h3 {
            font-size: 16px;
            color: #333;
            margin-bottom: 10px;
        }
        .format-badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
            margin-bottom: 10px;
        }
        .badge-meta { background: #1877F2; color: white; }
        .badge-sklik { background: #FF6B35; color: white; }
        .badge-google { background: #4285F4; color: white; }
        .placeholder {
            background: #e0e0e0;
            height: 200px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #999;
            font-size: 14px;
        }
        .download-btn {
            display: block;
            width: 100%;
            padding: 10px;
            background: #FF6B35;
            color: white;
            text-align: center;
            border-radius: 6px;
            text-decoration: none;
            margin-top: 10px;
            font-weight: 600;
        }
        .download-btn:hover {
            background: #ff5555;
        }
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
            margin-top: 20px;
        }
        .stat-card {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 8px;
            text-align: center;
        }
        .stat-value {
            font-size: 32px;
            font-weight: 700;
        }
        .stat-label {
            font-size: 14px;
            opacity: 0.9;
        }
        .footer {
            text-align: center;
            color: white;
            padding: 20px;
            margin-top: 30px;
        }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>🎨 ${data.campaign_id}</h1>
            <div class="meta">
                <strong>Brand:</strong> ${data.brand}<br>
                <strong>Variants:</strong> ${variants.length}<br>
                <strong>Formats:</strong> ${formats.length}<br>
                <strong>Total:</strong> ${generated.length} banners
            </div>
            <div class="stats">
                <div class="stat-card">
                    <div class="stat-value">${variants.length}</div>
                    <div class="stat-label">Variants</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${formats.length}</div>
                    <div class="stat-label">Formats</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${generated.length}</div>
                    <div class="stat-label">Total Banners</div>
                </div>
            </div>
        </header>

        ${variants.map(variant => `
            <div class="variant">
                <h2>${variant.id}</h2>
                <div class="variant-info">
                    <strong>Headline:</strong> "${variant.headline}"<br>
                    ${variant.subheadline ? `<strong>Subheadline:</strong> "${variant.subheadline}"<br>` : ''}
                    <strong>CTA:</strong> "${variant.cta.text}"
                </div>
                <div class="formats-grid">
                    ${(byVariant[variant.id] || []).map(item => `
                        <div class="format-item">
                            <span class="format-badge badge-${item.platform}">${item.platform}</span>
                            <h3>${item.format}</h3>
                            <div class="placeholder">📐 ${item.format.split('_')[1] || item.format}</div>
                            <a href="${item.path}" class="download-btn" download>⬇️ Stáhnout</a>
                        </div>
                    `).join('')}
                </div>
            </div>
        `).join('')}

        <div class="footer">
            <p>Generated by Brand Campaign Generator | OpenClaw</p>
            <p>${new Date().toLocaleDateString('cs-CZ')}</p>
        </div>
    </div>
</body>
</html>`;
}

/**
 * Publikuje na Surge.sh
 */
export async function publishToSurge(
  localDir: string,
  surgeUrl: string
): Promise<void> {
  console.log(`\n🚀 Publishing to Surge: ${surgeUrl}`);

  // V reálné implementaci bys volal surge CLI:
  // import { exec } from 'child_process';
  // exec(`surge ${localDir} ${surgeUrl}`);

  // Pro MVP jen vytvoříme .surgeignore
  const surgeignorePath = path.join(localDir, '.surgeignore');
  await fs.writeFile(surgeignorePath, `
node_modules
.git
*.log
.DS_Store
`);

  console.log(`✅ Ready for Surge deployment`);
  console.log(`   Local: ${localDir}`);
  console.log(`   URL: https://${surgeUrl}`);
  console.log(`\n   Run: surge ${localDir} ${surgeUrl}`);
}
