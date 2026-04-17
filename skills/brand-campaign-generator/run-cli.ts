#!/usr/bin/env node
/**
 * Wrapper skript pro spuštění CLI
 */
import { main } from './cli.ts';

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});