// tests/regression/portal-contribuyente/REG_06_compensar_saldo.spec.js
// Regresión Portal Contribuyente — Operaciones > Compensar Saldo (planilla
// "Casos Regresión", pestaña Nacho, REGRESION-011 a 022; feature
// 06_balance_offset del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// Asistente: 01 Selección de origen > 02 Deuda Compensable > 03 Compensar >
// 04 Resultado. Estos tests NO confirman ninguna compensación (salvo 020-022,
// que están pendientes de datos): no consumen saldo.
//
// Diferencias con la planilla (pantalla actual): Antenas y Aviso publicitario
// son dos checks separados; la columna de destino es "Capital" (no "Nominal");
// "Cancelar" es un link a /Inicio. Elegir como origen un "Crédito Fiscal
// Microcentro" deshabilita Antenas y Aviso publicitario (regla a confirmar).
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage, importe } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const CHECKS = ['¿Desea compensar una deuda de ABL y/o Automotor?', '¿Desea compensar una deuda de Antenas?', '¿Desea compensar una deuda de Aviso publicitario?'];
const CM = 'IIBB - Convenio Multilateral';
const CL = 'IIBB - Contribuyentes Locales';

test.describe('Portal Contribuyente — Compensar Saldo (REG-NACHO-011 a 022)', () => {
  let pc;
  let page;

  async function entrar(cuit) {
    page = await pc.login(cuit);
    await pc.irPorMenu('Operaciones > Compensar Saldo');
    expect(await pc.rutaActual()).toBe('/Operaciones/CompensarSaldo');
  }

  test.beforeEach(async ({ page: inicial }) => { pc = new PortalContribuyentePage(inicial); });

  const panel = impuesto => page.locator('.v-expansion-panel').filter({ visible: true }).filter({ has: page.locator('.v-expansion-panel-header strong', { hasText: impuesto }) }).first();
  const continuar = () => pc.main.getByRole('button', { name: 'Continuar' });
  const origenVisible = () => expect(pc.main.getByText('Origen: Obligaciones con saldo a favor')).toBeVisible();
  const destinoVisible = () => expect(pc.main.getByText('Destino: Obligaciones con deudas compensables')).toBeVisible();

  /** Elige como origen el primer período "Saldo a favor" común (no un crédito fiscal). */
  async function elegirOrigen() {
    await origenVisible();
    const fila = pc.main.locator('tbody tr').filter({ visible: true }).filter({ has: page.locator('td', { hasText: /^\s*Saldo a favor\s*$/ }) }).first();
    await fila.locator('.v-simple-checkbox').click();
    await expect(continuar()).toBeEnabled();
  }

  async function irADestino() {
    await elegirOrigen();
    await continuar().click();
    await pc.esperarCarga();
    await destinoVisible();
  }

  async function elegirDestino() {
    await pc.main.locator('tbody tr').filter({ visible: true }).locator('.v-simple-checkbox').first().click();
    await expect(continuar()).toBeEnabled();
  }

  test('REG-NACHO-011 — Contribuyente sin saldo a favor no puede compensar', async () => {
    await entrar(CUITS_REGRESION.sinSaldoAFavor);
    await expect(pc.main.getByText('No tenés obligaciones con saldo a favor para Compensar.')).toBeVisible();
  });

  test('REG-NACHO-012 — Origen con saldo a favor: obligaciones, checks y botones', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await origenVisible();
    expect(await pc.main.locator('tbody tr').filter({ visible: true }).count()).toBeGreaterThan(0);
    for (const check of CHECKS) await expect(pc.main.getByText(check)).toBeVisible();
    await expect(pc.main.getByRole('link', { name: 'Cancelar' })).toBeVisible();
    await expect(continuar()).toBeDisabled();
    await pc.evidencia(testInfo, 'origen');
  });

  test('REG-NACHO-013 — Grilla de origen: título, saldo en verde igual a la suma, columnas y paginador', async () => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    const cl = panel(CL);
    const titulo = cl.locator('.v-expansion-panel-header strong').first();
    expect(await pc.negrita(titulo)).toBe(true);
    const saldo = cl.locator('.v-expansion-panel-header strong').filter({ hasText: '$' });
    expect(await pc.color(saldo), 'Saldo a favor en verde').toBe('verde');
    expect(await pc.negrita(saldo)).toBe(true);
    expect(await pc.textosVisibles(cl.locator('thead th'))).toEqual(['Periodo', 'Concepto', 'Subcuenta', 'Tipo de Saldo', 'Saldo a favor', 'Vencimiento']);
    const filas = await cl.locator('tbody tr').evaluateAll(trs => trs.map(tr => [...tr.cells].map(td => td.innerText.trim())));
    expect(filas.length, 'CL tiene hasta 5 períodos: entra en una página').toBeLessThanOrEqual(5);
    const suma = filas.reduce((s, f) => s + Number(f[5].replace(/[^\d,]/g, '').replace(',', '.')), 0);
    expect(importe(await saldo.innerText()), 'El subtítulo es la suma de los saldos de la grilla').toBeCloseTo(suma, 2);

    // CM tiene más de 5 períodos: paginador de 5 por página
    const cm = panel(CM);
    await expect(cm.getByText(/^1-5 of \d+$/)).toBeVisible();
    await expect(cm.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  test('REG-NACHO-013 — "Cancelar" sin elegir origen vuelve al Inicio', async () => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await pc.main.getByRole('link', { name: 'Cancelar' }).click();
    await expect.poll(async () => (await pc.rutaActual()).toLowerCase()).toBe('/inicio');
  });

  test('REG-NACHO-014 — Elegir un período de origen habilita "Continuar"', async () => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await expect(continuar()).toBeDisabled();
    await elegirOrigen();
  });

  test('REG-NACHO-015 — "Cancelar" con origen elegido vuelve al Inicio', async () => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await elegirOrigen();
    await pc.main.getByRole('link', { name: 'Cancelar' }).click();
    await expect.poll(async () => (await pc.rutaActual()).toLowerCase()).toBe('/inicio');
  });

  test('REG-NACHO-016 — Paso "Deuda Compensable": grilla, botones y "Volver" sin elegir destino', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await irADestino();
    await expect(pc.main.getByText('En estos períodos podés compensar tu deuda.')).toBeVisible();
    const primero = pc.main.locator('.v-expansion-panel').filter({ visible: true }).first();
    const saldo = primero.locator('.v-expansion-panel-header strong').filter({ hasText: '$' });
    await expect(primero.locator('.v-expansion-panel-header')).toContainText('Saldo deudor');
    expect(await pc.color(saldo), 'Saldo deudor en rojo').toBe('rojo');
    expect(await pc.negrita(saldo)).toBe(true);
    expect(await pc.textosVisibles(primero.locator('thead th'))).toEqual(['Periodo', 'Concepto', 'Capital', 'Sistema de control', 'Interés resarcitorio', 'Retardo', 'Vencimiento']);
    await expect(pc.main.getByRole('button', { name: 'Volver' })).toBeEnabled();
    await expect(continuar()).toBeDisabled();
    await pc.evidencia(testInfo, 'destino');
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await origenVisible();
  });

  test('REG-NACHO-017 — Elegir destino habilita "Continuar" y "Volver" regresa al origen', async () => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await irADestino();
    await elegirDestino();
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await origenVisible();
  });

  test('REG-NACHO-018 — Pantalla de confirmación: origen, destino, columnas y botones', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.conSaldoAFavor);
    await irADestino();
    await elegirDestino();
    await continuar().click();
    await pc.esperarCarga();
    await expect(pc.main.getByRole('alert').filter({ hasText: 'Su saldo a favor se aplicará a los períodos con deudas compensables' })).toBeVisible();
    for (const dato of ['Impuesto', 'Período', 'Saldo a favor', 'Saldo deudor']) await expect(pc.main.getByText(dato, { exact: true }).filter({ visible: true }).first(), dato).toBeVisible();
    expect(await pc.textosVisibles(pc.main.locator('thead th'))).toEqual(['Período', 'Capital', 'Int. Resarcitorios', 'Int. Punitorios', 'Saldo deudor', 'Vencimiento']);
    await expect(pc.main.getByRole('button', { name: 'Volver' })).toBeEnabled();
    await expect(pc.main.getByRole('button', { name: 'Confirmar' })).toBeEnabled();
    await pc.evidencia(testInfo, 'confirmacion');
    // No se confirma: volver al paso anterior
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await destinoVisible();
  });

  for (const { check, campo } of [{ check: CHECKS[0], campo: 'Partida/Patente' }, { check: CHECKS[1], campo: 'N° Antena' }]) {
    test(`REG-NACHO-019 — Tildar "${check}" pide "${campo}"`, async () => {
      await entrar(CUITS_REGRESION.conSaldoAFavor);
      await elegirOrigen();
      await expect(pc.main.getByRole('textbox', { name: campo })).toHaveCount(0);
      await pc.main.getByText(check).click();
      await expect(pc.main.getByRole('textbox', { name: campo })).toBeVisible();
    });
  }

  // Pendientes de datos: hace falta un contribuyente con saldo a favor y una
  // antena con deuda (N° de antena). 020-022 confirman la compensación y
  // consumen el saldo: correrlos sólo con REG_COMPENSAR=1 y datos preparados.
  test.fixme('REG-NACHO-019 — Antenas: deudas de la antena, columnas, paginado y "Volver" desde la confirmación', async () => {});
  test.fixme('REG-NACHO-020 — Compensación con saldo a favor menor que la deuda', async () => {});
  test.fixme('REG-NACHO-021 — Compensación con saldo a favor igual a la deuda', async () => {});
  test.fixme('REG-NACHO-022 — Compensación con saldo a favor mayor que la deuda', async () => {});
});
