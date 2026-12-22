// playwright.config.qa-av.js
// Configuración para correr la regresión completa contra QA_AV (NodeJS 20.3+)
// (renombrado de playwright.config.dev20.js el 2026-08-19 — DEV20 ya no se
// prueba más, ver memoria pfp-roadmap-fases del proyecto)
// AMBIENTE=QA_HOMO corre la misma suite contra Homologación (portal-cct-qa / api-*-qa).
require('dotenv').config();
const { defineConfig, devices } = require('@playwright/test');
const { AMBIENTE, AMBIENTES } = require('./fixtures/test-data');
const SALIDA = process.env.REPORTE_DIR || `reports/${AMBIENTE.toLowerCase().replace('_', '-')}`;

module.exports = defineConfig({
  testDir: './tests',
  testIgnore: ['**/_tmp_*', '**/example.spec.js'],
  // Carga deuda a los CUITS_EJECUCION si les quedan pocos períodos (SIN_CARGA_DEUDA=1 lo saltea)
  globalSetup: require.resolve('./lib/globalSetupDeuda.js'),
  retries: 2,
  workers: 1,
  use: {
    baseURL: AMBIENTES[AMBIENTE].replace(/\/login$/, ''),
    actionTimeout: 30000,
    navigationTimeout: 60000,
    video: 'on-first-retry',
    screenshot: process.env.SCREENSHOT || 'only-on-failure', // SCREENSHOT=on: captura de todos los tests (evidencia)
    headless: false,
    // CHROMIUM_HOST_RESOLVER (en .env): fija la IP de *.agip.gob.ar cuando Chromium
    // no resuelve el DNS de la VPN (ERR_NAME_NOT_RESOLVED intermitente en algunas PCs),
    // p. ej. "MAP *.apps.ocp-test-hc.agip.gob.ar 10.33.150.6".
    launchOptions: process.env.CHROMIUM_HOST_RESOLVER
      ? { args: [`--host-resolver-rules=${process.env.CHROMIUM_HOST_RESOLVER}`] }
      : {},
  },
  timeout: 120000,
  reporter: [
    ['html', { outputFolder: SALIDA, open: 'never' }],
    ['json', { outputFile: `${SALIDA}/resultados.json` }],
    ['list'],
  ],
  projects: [
    {
      name: `chromium-${AMBIENTE}`,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
