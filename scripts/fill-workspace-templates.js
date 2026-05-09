#!/usr/bin/env node
// Simple helper to ensure workspace templates AGENTS.md exist in user workspace.
const fs = require('fs');
const path = require('path');

function copyIfMissing(src, dst) {
  try {
    if (!fs.existsSync(dst)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
      console.log(`Copied template to ${dst}`);
    } else {
      // optional: verify content length > 0
      const stat = fs.statSync(dst);
      if (stat.size < 10) {
        fs.copyFileSync(src, dst);
        console.log(`Replaced empty template at ${dst}`);
      }
    }
  } catch (e) {
    console.error('Failed to copy workspace template AGENTS.md:', e);
  }
}

const repoRoot = path.resolve(__dirname, '..');
const templateSrc = path.join(repoRoot, 'docs', 'reference', 'templates', 'AGENTS.md');
const homeDir = process.env[(process.platform === 'win32') ? 'USERPROFILE' : 'HOME'];
const dest = path.join(homeDir, '.openclaw', 'docs', 'reference', 'templates', 'AGENTS.md');

if (fs.existsSync(templateSrc)) {
  copyIfMissing(templateSrc, dest);
} else {
  console.warn('Template AGENTS.md not found in repo template path:', templateSrc);
}
