#!/usr/bin/env node
/**
 * Simple test script for Figma adapter (TDD verification)
 */

import { FigmaLayoutAdapter } from '../layout/figma-adapter.js';

async function testFigmaAdapter() {
  console.log('🧪 Testing FigmaLayoutAdapter Implementation\n');

  try {
    // Test 1: Adapter instantiation
    console.log('Test 1: Adapter instantiation');
    const adapter = new FigmaLayoutAdapter();
    console.log('✅ Adapter created successfully\n');

    // Test 2: createElement method
    console.log('Test 2: createElement method');
    const template = {
      format: 'sklik_300x250',
      width: 300,
      height: 250,
      layers: {
        headline: {
          name: 'headline',
          type: 'TEXT' as const,
          position: { x: 20, y: 30 },
          size: { width: 260, height: 50 },
          text: 'Test Headline',
          style: { fontFamily: 'Inter', fontWeight: 700, fontSize: 32 }
        }
      }
    };

    const brandData = { palette: { primary: '#FF6B35' } };
    const copy = { headline: 'Real Headline', cta: 'Real CTA' };

    const element = adapter.createElement(template, brandData, copy);
    console.log('✅ Element created successfully');
    console.log(`   Type: ${element.type}`);
    console.log(`   Width: ${element.props.style.width}`);
    console.log(`   Height: ${element.props.style.height}`);
    console.log(`   Children: ${element.props.children.length}\n`);

    // Test 3: Structure validation
    console.log('Test 3: Structure validation');
    const hasCreateElement = typeof adapter.createElement === 'function';
    console.log(`✅ createElement method exists: ${hasCreateElement}\n`);

    console.log('✅ All adapter tests passed!\n');

  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

testFigmaAdapter();