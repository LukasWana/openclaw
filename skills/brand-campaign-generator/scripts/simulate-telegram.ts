/**
 * Simulace OpenClaw Telegram konverzace
 * Ukázka jak by to fungovalo v praxi
 */

import fs from 'fs/promises';
import path from 'path';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface OpenClawContext {
  brand?: string;
  campaignId?: string;
  variants?: number;
  formats?: string[];
}

class OpenClawSimulator {
  private messages: ChatMessage[] = [];
  private context: OpenClawContext = {};

  async processUserMessage(message: string): Promise<string> {
    // Add user message
    this.messages.push({
      role: 'user',
      content: message,
      timestamp: new Date(),
    });

    console.log(`👤 User: ${message}`);

    // Parse message
    const response = await this.generateResponse(message);

    // Add assistant message
    this.messages.push({
      role: 'assistant',
      content: response,
      timestamp: new Date(),
    });

    console.log(`🤖 OpenClaw: ${response}\n`);

    return response;
  }

  private async generateResponse(message: string): Promise<string> {
    const lowerMessage = message.toLowerCase();

    // Detect brand
    if (lowerMessage.includes('emailmachine')) {
      this.context.brand = 'emailmachine';
    }

    // Detect campaign generation request
    if (this.isCampaignRequest(lowerMessage)) {
      return await this.generateCampaign();
    }

    // Detect question about system
    if (lowerMessage.includes('co umí') || lowerMessage.includes('jak to funguje') || lowerMessage.includes('help')) {
      return this.showHelp();
    }

    // Default response
    return this.showHelp();
  }

  private isCampaignRequest(message: string): boolean {
    const keywords = [
      'kampaň', 'kampaně', 'banner', 'reklam',
      'generuj', 'vytvoř', 'udělej', 'vyrob',
      'create', 'make', 'generate',
      'meta', 'sklik', 'google'
    ];

    return keywords.some(keyword => message.includes(keyword));
  }

  private async generateCampaign(): Promise<string> {
    const brand = this.context.brand || 'emailmachine';

    console.log(`   🎨 Generating campaign for ${brand}...`);

    // Load campaign data
    const briefPath = './campaigns/emailmachine-2024-04-13.json';
    const brief = JSON.parse(await fs.readFile(briefPath, 'utf-8'));

    // Check if already generated
    const outputDir = `./output/${brief.campaign_id}`;

    try {
      await fs.access(outputDir);
      console.log(`   ✅ Campaign already generated`);
    } catch {
      console.log(`   ⏳ Campaign not generated yet`);
      return `Kampaň ještě není vygenerovaná. Spustím generování...`;
    }

    // Generate response
    const response = `
🎨 **Brand Campaign Generator**

Generuji kampaň pro **${brand}**...

📋 **Varianta 1: v1-srovani**
- Headline: "${brief.variants[0].headline}"
- CTA: "${brief.variants[0].cta.text}"

📋 **Varianta 2: v2-hrava**
- Headline: "${brief.variants[1].headline}"
- CTA: "${brief.variants[1].cta.text}"

📋 **Varianta 3: v3-prima**
- Headline: "${brief.variants[2].headline}"
- CTA: "${brief.variants[2].cta.text}"

📊 **Formáty:**
- Meta: 1080×1080, 1080×1920, 1200×628
- Sklik: 728×90, 300×250, 300×600

📊 **Pokrok:**
✅ Varianta 1: Kompletní (6 bannerů)
✅ Varianta 2: Kompletní (6 bannerů)
✅ Varianta 3: Kompletní (6 bannerů)

🌐 **Galerie:** https://emailmachine-2024-04-13.surge.sh

📁 **Download:** ${outputDir}

✅ **Kampaň hotova!** Můžeš stahovat bannery z galerie.
`;

    return response;
  }

  private showHelp(): string {
    return `
🎨 **Brand Campaign Generator - Help**

**Jak používat:**
• "Vytvoř kampaň pro [brand]"
• "Udělej bannery pro [brand]"
• "Generuj reklamy [brand]"

**Příklady:**
• "Vygeneruj kampaň pro emailmachine"
• "Udělej meta story a sklik banner"

**Co generuji:**
• 40+ formátů (Meta, Sklik, Google)
• Více variant z jednoho briefu
• HTML galerie pro náhled
• Automatické QA kontroly

**Aktuální kampaň:**
• emailmachine-2024-04-13
• 3 varianty, 6 formátů
• 18 bannerů

📊 **Galerie:** https://emailmachine-2024-04-13.surge.sh
`;
  }

  printSummary(): void {
    console.log('\n' + '='.repeat(60));
    console.log('💬 Konverzace');
    console.log('='.repeat(60) + '\n');

    this.messages.forEach((msg, i) => {
      const prefix = msg.role === 'user' ? '👤 User:' : '🤖 OpenClaw:';
      console.log(`${prefix} ${msg.content}\n`);
    });

    console.log('='.repeat(60));
    console.log(`Celkem zpráv: ${this.messages.length}`);
    console.log('='.repeat(60));
  }
}

// Simulator
async function simulateTelegramChat() {
  console.log('💬 Simulace OpenClaw Telegram konverzace\n');
  console.log('='.repeat(60) + '\n');

  const simulator = new OpenClawSimulator();

  // Simulace konverzace
  await simulator.processUserMessage('Vygeneruj kampaň pro emailmachine');

  console.log('\n');
  simulator.printSummary();

  console.log('\n✅ OpenClaw by poznal dotaz a spustil Brand Campaign Generator');
  console.log('\n📝 Poznámka: V reálném Telegramu by to vypadalo stejně,');
  console.log('   ale bez "👤 User:" a "🤖 OpenClaw:" prefixů.\n');
}

// Run simulation
simulateTelegramChat().catch(console.error);
