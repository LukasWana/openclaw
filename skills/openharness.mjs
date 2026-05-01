#!/usr/bin/env node
/**
 * OpenClaw skill for OpenHarness integration
 * Používá openharness CLI pro specializované úlohy
 */

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const OPENHARNESS_CMD = 'openharness';
const GLM_CLI = path.join(process.cwd(), 'scripts', 'glm-cli.py');

export async function runOpenHarness(prompt, options = {}) {
  const { model = 'glm-4.6', timeout = 30000 } = options;

  console.log(`[OpenHarness] Running ${model}...`);

  return new Promise((resolve, reject) => {
    const python = spawn('python', [GLM_CLI, prompt], {
      cwd: process.cwd(),
      env: { ...process.env }
    });

    let output = '';
    let error = '';

    python.stdout.on('data', (data) => {
      output += data.toString();
    });

    python.stderr.on('data', (data) => {
      error += data.toString();
    });

    setTimeout(() => {
      python.kill();
      reject(new Error('OpenHarness timeout'));
    }, timeout);

    python.on('close', (code) => {
      if (code === 0) {
        resolve(output.trim());
      } else {
        reject(new Error(`OpenHarness error: ${error || output}`));
      }
    });
  });
}

// Skill metadata
export const skill = {
  name: 'openharness',
  description: 'OpenHarness integration for GLM-4.6 coding tasks',
  version: '1.0.0',
  author: 'OpenClaw',

  async execute(prompt, options) {
    try {
      const result = await runOpenHarness(prompt, options);
      return {
        success: true,
        result,
        model: options.model || 'glm-4.6'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
};

export default skill;