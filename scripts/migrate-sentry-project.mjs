#!/usr/bin/env node
/**
 * Exports Sentry issues (JSON backup) and clones project alert rules
 * from an old organization/project to a new one.
 *
 * Usage:
 *   SENTRY_OLD_TOKEN=... SENTRY_OLD_ORG=... SENTRY_OLD_PROJECT=... \
 *   SENTRY_NEW_TOKEN=... SENTRY_NEW_ORG=... SENTRY_NEW_PROJECT=... \
 *   node scripts/migrate-sentry-project.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const {
  SENTRY_OLD_TOKEN,
  SENTRY_OLD_ORG,
  SENTRY_OLD_PROJECT,
  SENTRY_NEW_TOKEN,
  SENTRY_NEW_ORG,
  SENTRY_NEW_PROJECT,
  SENTRY_BASE_URL = 'https://sentry.io/api/0',
} = process.env;

const required = {
  SENTRY_OLD_TOKEN,
  SENTRY_OLD_ORG,
  SENTRY_OLD_PROJECT,
  SENTRY_NEW_TOKEN,
  SENTRY_NEW_ORG,
  SENTRY_NEW_PROJECT,
};

const missing = Object.entries(required)
  .filter(([, v]) => !v)
  .map(([k]) => k);

if (missing.length > 0) {
  console.error(`Missing required env vars: ${missing.join(', ')}`);
  process.exit(1);
}

async function sentryFetch(endpoint, token, options = {}) {
  const res = await fetch(`${SENTRY_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${endpoint} -> ${res.status}: ${text}`);
  }
  return { data: text ? JSON.parse(text) : null, link: res.headers.get('link') };
}

function getNextCursor(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    if (part.includes('rel="next"') && part.includes('results="true"')) {
      const match = part.match(/cursor="([^"]+)"/);
      if (match) return match[1];
    }
  }
  return null;
}

async function exportIssues() {
  const issues = [];
  let cursor = null;

  do {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const { data, link } = await sentryFetch(
      `/projects/${SENTRY_OLD_ORG}/${SENTRY_OLD_PROJECT}/issues/${query}`,
      SENTRY_OLD_TOKEN
    );
    if (Array.isArray(data)) issues.push(...data);
    cursor = getNextCursor(link);
  } while (cursor);

  const outFile = path.resolve(`sentry-backup-${SENTRY_OLD_ORG}-${SENTRY_OLD_PROJECT}.json`);
  await fs.writeFile(outFile, JSON.stringify(issues, null, 2), 'utf8');
  console.log(`Exported ${issues.length} issues to ${outFile}`);
}

async function cloneAlertRules() {
  const { data: rules } = await sentryFetch(
    `/projects/${SENTRY_OLD_ORG}/${SENTRY_OLD_PROJECT}/rules/`,
    SENTRY_OLD_TOKEN
  );

  if (!Array.isArray(rules) || rules.length === 0) {
    console.log('No alert rules found to clone.');
    return;
  }

  for (const rule of rules) {
    const payload = {
      name: rule.name,
      actionMatch: rule.actionMatch,
      filterMatch: rule.filterMatch,
      frequency: rule.frequency,
      conditions: rule.conditions,
      filters: rule.filters,
      actions: rule.actions,
      environment: rule.environment ?? null,
    };

    try {
      await sentryFetch(
        `/projects/${SENTRY_NEW_ORG}/${SENTRY_NEW_PROJECT}/rules/`,
        SENTRY_NEW_TOKEN,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      console.log(`Cloned alert rule: ${rule.name}`);
    } catch (err) {
      console.warn(`Failed to clone rule "${rule.name}": ${err.message}`);
    }
  }
}

await exportIssues();
await cloneAlertRules();
