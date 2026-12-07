#!/usr/bin/env node
process.stdout.write(JSON.stringify({ blob: 'x'.repeat(2 * 1024 * 1024) }));
