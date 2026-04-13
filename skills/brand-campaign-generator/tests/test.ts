#!/usr/bin/env node
/**
 * Testovací skript pro Brand Campaign Generator
 */

import { LayoutSolver } from '../solver/simple-solver.js';
import { TextAdapter, LogoAdapter } from '../transform/adapters.js';
import { validateBrief } from '../schemas/validator.js';

console.log('🧪 Testování Brand Campaign Generator\n');

let passed = 0;
let failed = 0;

/**
 * Test 1: Text Adapter
 */
console.log('📝 Test 1: TextAdapter');
try {
  const result = TextAdapter.shortenToLength('Domluvit schůzku co nejdříve', 15, {
    preserveWords: true,
  });

  if (result.transformed.length <= 15) {
    console.log(`✅ Text shortening: "${result.original}" → "${result.transformed}"`);
    passed++;
  } else {
    console.log(`❌ Text not shortened enough: ${result.transformed.length} > 15`);
    failed++;
  }
} catch (error) {
  console.log(`❌ TextAdapter failed: ${error}`);
  failed++;
}

/**
 * Test 2: Logo Adapter
 */
console.log('\n🎨 Test 2: LogoAdapter');
try {
  const resultFull = LogoAdapter.selectVariant(200, 100, {});
  const resultMark = LogoAdapter.selectVariant(70, 50, {});
  const resultMinimal = LogoAdapter.selectVariant(50, 20, {});
  const resultDrop = LogoAdapter.selectVariant(20, 20, {});

  if (
    resultFull.variant === 'full' &&
    resultMark.variant === 'mark' &&
    resultMinimal.variant === 'minimal' &&
    resultDrop.variant === 'drop'
  ) {
    console.log(`✅ Logo variant selection working`);
    console.log(`   200px → ${resultFull.variant}`);
    console.log(`   70px → ${resultMark.variant}`);
    console.log(`   50px → ${resultMinimal.variant}`);
    console.log(`   20px → ${resultDrop.variant}`);
    passed++;
  } else {
    console.log(`❌ Logo variant selection failed`);
    console.log(`   Expected: full, mark, minimal, drop`);
    console.log(`   Got: ${resultFull.variant}, ${resultMark.variant}, ${resultMinimal.variant}, ${resultDrop.variant}`);
    failed++;
  }
} catch (error) {
  console.log(`❌ LogoAdapter failed: ${error}`);
  failed++;
}

/**
 * Test 3: Layout Solver
 */
console.log('\n📐 Test 3: LayoutSolver');
try {
  const elements = [
    {
      id: 'logo',
      type: 'logo' as const,
      idealX: 0,
      idealY: 0,
      idealW: 100,
      idealH: 50,
      priority: 5,
    },
    {
      id: 'headline',
      type: 'headline' as const,
      idealX: 0,
      idealY: 60,
      idealW: 300,
      idealH: 40,
      priority: 1,
    },
  ];

  const constraints = {
    width: 300,
    height: 200,
    safeZone: { top: 20, bottom: 20, left: 20, right: 20 },
    minHeadlineSize: 20,
    minBodySize: 14,
    minCtaSize: 14,
    minLogoSize: 24,
    ctaPadding: 12,
    maxHeadlineChars: 100,
    maxBodyChars: 150,
  };

  const solution = LayoutSolver.solve(elements, constraints, ['headline', 'logo']);

  if (solution.elements.size > 0) {
    console.log(`✅ Layout solver placed ${solution.elements.size} elements`);
    solution.elements.forEach((el, id) => {
      console.log(`   ${id}: ${el.width}x${el.height} at (${el.x}, ${el.y})`);
    });
    if (solution.dropped.length > 0) {
      console.log(`   Dropped: ${solution.dropped.join(', ')}`);
    }
    passed++;
  } else {
    console.log(`❌ Layout solver failed to place any elements`);
    failed++;
  }
} catch (error) {
  console.log(`❌ LayoutSolver failed: ${error}`);
  failed++;
}

/**
 * Test 4: Brief Validator
 */
console.log('\n📋 Test 4: Brief Validator');
try {
  const brief = {
    campaign_id: 'test-123',
    brand: 'example-brand',
    campaign_goal: 'performance' as const,
    visual_prompt: 'Test prompt',
    visual_style: {},
    copy: {
      headline: 'Test Headline',
      cta: { text: 'Test CTA' },
    },
    formats: ['meta_feed', 'sklik_banner'],
    platform: 'all' as const,
  };

  // Create temp brief file
  const fs = await import('fs/promises');
  const path = await import('path');
  const os = await import('os');

  const tmpDir = path.join(os.tmpdir(), 'brand-campaign-test');
  await fs.mkdir(tmpDir, { recursive: true });

  const briefPath = path.join(tmpDir, 'test-brief.json');
  await fs.writeFile(briefPath, JSON.stringify(brief, null, 2));

  // Test validation - but it will fail because brand doesn't exist
  try {
    await validateBrief(briefPath);
    console.log(`❌ Validator should have failed for missing brand`);
    failed++;
  } catch (error) {
    if ((error as Error).message.includes('Brand not found')) {
      console.log(`✅ Brief validation working (correctly rejects missing brand)`);
      passed++;
    } else {
      console.log(`❌ Unexpected validation error: ${error}`);
      failed++;
    }
  }
} catch (error) {
  console.log(`❌ Brief validator test failed: ${error}`);
  failed++;
}

/**
 * Summary
 */
console.log('\n' + '='.repeat(50));
console.log(`📊 Test Results: ${passed} passed, ${failed} failed`);
console.log('='.repeat(50));

if (failed > 0) {
  process.exit(1);
} else {
  console.log('\n✅ All tests passed!');
}
