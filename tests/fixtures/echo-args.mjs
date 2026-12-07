#!/usr/bin/env node
process.stdout.write(JSON.stringify({ ok: 1, args: process.argv.slice(2) }));
