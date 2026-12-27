import { createServer } from 'node:http';
import { handler } from './app.js';
import { createSentry } from './sentry.js';

const sentry = createSentry({});
process.on('uncaughtException', (err) => { sentry.captureException(err).catch(() => {}); console.error(err); });
process.on('unhandledRejection', (err) => { sentry.captureException(err).catch(() => {}); console.error(err); });

const port = Number(process.env.PORT || 8080);
createServer(handler).listen(port, () => {
  console.log(`TriNetra backend (phase 4) listening on http://localhost:${port}`);
  console.log('GET /api/health  GET /api/plans  POST /api/entitlement');
  console.log('POST /api/auth/register|login  GET /api/auth/me  POST /api/auth/logout');
  console.log('GET|PUT /api/profile  (Appwrite env na ho to saaf 503 milega)');
  console.log('Phase 4: /api/messenger/* /api/calls/token /api/wallet /api/payments/* /api/ads/config /api/ai/* /api/translate /api/disaster/alerts');
});
