#!/usr/bin/env node
// Verify routing, the public settings contract, and credentialed CORS together.
const base = (process.env.NAIRACLOUD_API_URL || 'https://api.nairacloud.xyz').replace(/\/$/, '');
const origin = process.env.NAIRACLOUD_WEB_ORIGIN || 'https://www.nairacloud.xyz';

async function check() {
  const response = await fetch(`${base}/v1/settings/public`, {
    headers: { Origin: origin },
    signal: AbortSignal.timeout(10000),
    redirect: 'manual',
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success !== true || typeof body?.data?.provisioningNoticeEnabled !== 'boolean') {
    throw new Error(`Public settings returned an unexpected response (HTTP ${response.status}); check the API upstream and deployment.`);
  }
  if (response.headers.get('access-control-allow-origin') !== origin ||
      response.headers.get('access-control-allow-credentials') !== 'true') {
    throw new Error('Public settings did not allow the configured frontend origin with credentials.');
  }
  const preflight = await fetch(`${base}/v1/auth/login`, {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-csrf-token,x-workspace-id' },
    signal: AbortSignal.timeout(10000),
    redirect: 'manual',
  });
  const allowed = (preflight.headers.get('access-control-allow-headers') || '').toLowerCase().split(',').map((header) => header.trim());
  if (!preflight.ok || preflight.headers.get('access-control-allow-origin') !== origin ||
      preflight.headers.get('access-control-allow-credentials') !== 'true' ||
      !['content-type', 'x-csrf-token', 'x-workspace-id'].every((header) => allowed.includes(header))) {
    throw new Error(`Login preflight failed (HTTP ${preflight.status}); check the API CORS configuration.`);
  }
  console.log('Public settings and login CORS checks passed.');
}

check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
