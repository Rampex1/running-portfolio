#!/usr/bin/env node
process.stdout.write(JSON.stringify({ content: [{ type: 'text', text: 'Tool call anomalies detected.' }], isError: true }));
