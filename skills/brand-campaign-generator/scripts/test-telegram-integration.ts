#!/usr/bin/env node
/**
 * Test OpenClaw Telegram Integration
 * Simuluje volání z Telegram chatu
 */

import { handleCampaignCommand } from '../telegram.ts';

async function testTelegramIntegration() {
  console.log('📱 Testing OpenClaw Telegram Integration\n');
  console.log('='.repeat(60) + '\n');

  // Test 1: Jednoduchý request
  console.log('🧪 Test 1: Simple brand request');
  console.log('User: "vytvoř kampaň pro emailmachine"');

  const result1 = await handleCampaignCommand(['emailmachine']);

  console.log('\nOpenClaw Response:');
  console.log('Success:', result1.success);
  console.log('Message:', result1.message);
  if (result1.outputPath) {
    console.log('Output:', result1.outputPath);
  }

  console.log('\n' + '='.repeat(60) + '\n');

  // Test 2: S brief cestou
  console.log('🧪 Test 2: With custom brief');
  console.log('User: "vytvoř kampaň --brief=./campaigns/emailmachine-2024-04-13.json"');

  const result2 = await handleCampaignCommand([
    '--brief=./campaigns/emailmachine-2024-04-13.json'
  ]);

  console.log('\nOpenClaw Response:');
  console.log('Success:', result2.success);
  console.log('Message:', result2.message);

  console.log('\n' + '='.repeat(60) + '\n');

  // Test 3: Preview mode
  console.log('🧪 Test 3: Preview mode');
  console.log('User: "ukáz preview meta_story pro emailmachine"');

  const result3 = await handleCampaignCommand([
    'emailmachine',
    '--format=meta_story',
    '--preview'
  ]);

  console.log('\nOpenClaw Response:');
  console.log('Success:', result3.success);
  console.log('Message:', result3.message);
  if (result3.preview) {
    console.log('Preview:', result3.preview);
  }

  console.log('\n' + '='.repeat(60));
  console.log('✅ Telegram Integration Test Complete!');
}

testTelegramIntegration().catch(console.error);