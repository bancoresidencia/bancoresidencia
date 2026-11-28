#!/usr/bin/env node
import { runWebRescue } from './web_rescue_engine.mjs';

const limitArg = process.argv.find(a => a.startsWith('--limit='));
const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : 5;
const all = process.argv.includes('--all');
const urlsArg = process.argv.find(a => a.startsWith('--urls-file='));
const urlsFile = urlsArg ? urlsArg.split('=')[1] : null;

runWebRescue({ wordCount: 50, limit: all ? 9999 : limit, onlyMissing: !process.argv.includes('--force'), urlsFile })
  .catch(err => { console.error(err); process.exit(1); });
