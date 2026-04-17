/**
 * Eagle API Configuration
 */

interface EagleApiConfig {
  apiKey: string;
  enabled: boolean;
}

let eagleConfig: EagleApiConfig | null = null;

interface EagleFsFolderConfig {
  name: string;
  path: string;
  brandFolder?: string;
  folderId?: string;
}

interface EagleFsConfig {
  folders: EagleFsFolderConfig[];
  enabled: boolean;
  lastScan?: string;
}

let eagleFsConfig: EagleFsConfig | null = null;

/**
 * Načte Eagle konfiguraci z prostředí nebo souboru
 */
export async function loadEagleConfig(): Promise<EagleApiConfig | null> {
  // Zkusíme ENV proměnnou
  if (process.env.EAGLE_API_KEY) {
    return {
      apiKey: process.env.EAGLE_API_KEY,
      enabled: true,
    };
  }

  // Zkusíme konfigurační soubor
  try {
    const fs = await import('fs/promises');
    const path = await import('path');

    const configPath = path.join(process.cwd(), 'eagle-config.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    if (config.apiKey) {
      return {
        apiKey: config.apiKey,
        enabled: config.enabled !== false,
      };
    }
  } catch {
    // Konfigurace neexistuje
  }

  return null;
}

/**
 * Nastaví Eagle konfiguraci
 */
export function setEagleConfig(config: EagleApiConfig): void {
  eagleConfig = config;
}

/**
 * Získá Eagle konfiguraci
 */
export function getEagleConfig(): EagleApiConfig | null {
  return eagleConfig;
}

/**
 * Zkontroluje jestli je Eagle API dostupné
 */
export async function isEagleAvailable(): Promise<boolean> {
  const config = await loadEagleConfig();
  return config !== null && config.enabled;
}

/**
 * Načte Eagle FS konfiguraci
 */
export async function loadEagleFsConfig(): Promise<EagleFsConfig | null> {
  try {
    const fs = await import('fs/promises');
    const path = await import('path');

    const configPath = path.join(process.cwd(), 'eagle-fs-config.json');
    const configContent = await fs.readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    if (config.folders && Array.isArray(config.folders)) {
      eagleFsConfig = config;
      return eagleFsConfig;
    }
  } catch {
    // Konfigurace neexistuje
  }

  return null;
}

/**
 * Získá Eagle FS konfiguraci
 */
export function getEagleFsConfig(): EagleFsConfig | null {
  return eagleFsConfig;
}

/**
 * Nastaví Eagle FS konfiguraci
 */
export function setEagleFsConfig(config: EagleFsConfig): void {
  eagleFsConfig = config;
}