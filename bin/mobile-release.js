#!/usr/bin/env node
'use strict';

// Check Node.js version
const [major] = process.versions.node.split('.').map(Number);
if (major < 18) {
  console.error('\x1b[31m✗ MobileReleaseX requires Node.js 18+. Current: v' + process.versions.node + '\x1b[0m');
  process.exit(1);
}

require('../dist/index.js');
