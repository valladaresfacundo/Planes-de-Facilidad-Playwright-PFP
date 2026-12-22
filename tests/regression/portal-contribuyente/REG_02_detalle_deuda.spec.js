// tests/regression/portal-contribuyente/REG_02_detalle_deuda.spec.js
// Regresión Portal Contribuyente — Cuenta Corriente > Detalle de Deuda
// (planilla "Casos Regresión", pestaña Nacho, REGRESION-007 y 008; feature
// 02_debt_detail del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// Diferencias con la planilla (pantalla actual): el botón es "Plan de
// Facilidades" con un ícono "+" (no el texto "+ Plan de Facilidades"), y la
// cabecera del detalle tiene además "Total Retardo" en algunos impuestos.
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage, importe } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const MONEDA = /^\s*\$\s?-?\d{1,3}(\.\d{3})*,\d{2}\s*$/;
const IMPUESTO_DETALLE = 'IIBB - Contribuyentes Locales';

/** Textos visibles de los encabezados de la tabla visible (sin la columna de acciones). */
async function columnas(page) {
  const ths = await page.locator('main .v-window-item--active table thead th').allInnerTexts();
  return ths.map(t => t.trim()).filter(Boolean);
}

test.describe('Portal Contribuyente — Detalle de Deuda (REG-NACHO-007 y 008)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
    page = await pc.login(CUITS_REGRESION.conDeudaVariosImpuestos);
    await pc.irPorMenu('Cuenta Corriente > Detalle de Deuda');
    await expect(page.locator('.card-impuesto').first()).toBeVisible({ timeout: 60000 });
  });

  const tarjeta = nombre => page.locator('.card-impuesto').filter({ has: page.locator('.impuesto-nombre', { hasText: nombre }) });

  async function abrirDetalle(nombre = IMPUESTO_DETALLE) {
    await tarjeta(nombre).locator('button.v-btn--icon').click();
    await page.getByRole('menuitem', { name: 'Ver Detalle' }).click();
    await pc.esperarCarga();
    await expect(page.getByRole('tab', { name: 'Vencidos' })).toBeVisible();
  }

  test('REG-NACHO-007 — Lista una tarjeta por impuesto con "Saldo deudor" en rojo y dos decimales', async ({}, testInfo) => {
    expect(await pc.rutaActual()).toBe('/CuentaCorriente/DeudaDetallada');
    await expect(page.getByRole('heading', { name: 'Impuestos', level: 1 })).toBeVisible();
    const tarjetas = page.locator('.card-impuesto');
    const cantidad = await tarjetas.count();
    expect(cantidad).toBeGreaterThan(0);
    for (let i = 0; i < cantidad; i++) {
      const t = tarjetas.nth(i);
      const nombre = (await t.locator('.impuesto-nombre').innerText()).trim();
      await expect(t.locator('.title2'), nombre).toHaveText('Saldo deudor');
      const monto = t.locator('.colum-saldo-deudor .subtitle2');
      await expect(monto, nombre).toHaveText(MONEDA);
      expect(await pc.color(monto), `${nombre}: saldo deudor en rojo`).toBe('rojo');
    }
    await pc.evidencia(testInfo, 'detalle-deuda');
  });

  test('REG-NACHO-007 — Tarjetas consistentes con "Mis impuestos" del Inicio y sin el aviso "No tenés deudas a pagar."', async () => {
    // "una tarjeta por cada impuesto activo del contribuyente con saldo deudor":
    // los impuestos con "Total adeudado" > 0 en el Inicio deben estar acá.
    const enDetalle = (await page.locator('.card-impuesto .impuesto-nombre').allInnerTexts()).map(t => t.trim());
    await pc.ir('/inicio');
    const conDeuda = await page.locator('#card-impuestos .v-card').evaluateAll(cards => cards.map(c => ({
      nombre: c.querySelector('.cabecera2').textContent.trim(),
      adeudado: c.querySelector('strong').textContent.trim(),
    })));
    const normalizar = s => s.replace(/\bAg\. de\b/, 'Agente de').toLowerCase();
    const faltantes = conDeuda.filter(i => importe(i.adeudado) > 0 && !enDetalle.map(normalizar).includes(normalizar(i.nombre)));
    expect(faltantes, 'Impuestos con deuda en el Inicio que no aparecen en Detalle de Deuda').toEqual([]);

    await pc.irPorMenu('Cuenta Corriente > Detalle de Deuda');
    await expect(page.locator('.card-impuesto').first()).toBeVisible();
    await expect(page.getByText('No tenés deudas a pagar.'), 'Aviso de "sin deuda" junto a tarjetas con deuda').toBeHidden();
  });

  test('REG-NACHO-007 — Opción "Pagar" de la tarjeta lleva a /Operaciones/Pagar', async () => {
    await page.locator('.card-impuesto').first().locator('button.v-btn--icon').click();
    await expect(page.getByRole('menuitem')).toHaveText(['Pagar', 'Ver Detalle']);
    await page.getByRole('menuitem', { name: 'Pagar' }).click();
    await expect.poll(() => pc.rutaActual()).toBe('/Operaciones/Pagar');
  });

  test('REG-NACHO-008 — Cabecera del detalle: totales, "Pagar" y "Plan de Facilidades"', async ({}, testInfo) => {
    await abrirDetalle();
    expect(await pc.rutaActual(), 'La URL no cambia al ver el detalle').toBe('/CuentaCorriente/DeudaDetallada');
    await expect(page.locator('main').getByText(IMPUESTO_DETALLE).first()).toBeVisible();
    await expect(page.locator('main').getByRole('link', { name: 'Pagar' })).toHaveAttribute('href', '/Operaciones/Pagar');
    await expect(page.locator('main').getByRole('link', { name: 'Plan de Facilidades' })).toHaveAttribute('href', '/Operaciones/PlanesDePago');
    for (const total of ['Total Capital', 'Total Int. Resarcitorios', 'Total Int. Punitorios', 'Saldo Deudor']) {
      const card = page.locator('.card-total').filter({ has: page.locator('.v-card__title', { hasText: new RegExp(`^\\s*${total.replace('.', '\\.')}\\s*$`) }) }).first();
      await expect(card.locator('.v-card__text'), total).toHaveText(MONEDA);
    }
    await pc.evidencia(testInfo, 'detalle-cabecera');
  });

  test('REG-NACHO-008 — "Plan de Facilidades" lleva al alta de plan', async () => {
    await abrirDetalle();
    await page.locator('main').getByRole('link', { name: 'Plan de Facilidades' }).click();
    await expect.poll(() => pc.rutaActual()).toBe('/Operaciones/PlanesDePago');
  });

  test('REG-NACHO-008 — Pestaña "Vencidos" (IIBB): columnas y menú de cada fila', async () => {
    await abrirDetalle();
    await expect(page.getByRole('tab', { name: 'Vencidos' })).toHaveAttribute('aria-selected', 'true');
    expect(await columnas(page)).toEqual(['Año/Cuota', 'Vencimiento', 'Origen de Deuda', 'Importe Nominal', 'Int. Resarcitorios', 'Retardo', 'Int. Punitorios', 'Saldo Deudor', 'Tipo de Deuda']);
    await page.locator('main .v-window-item--active table tbody tr').first().getByRole('button').last().click();
    await expect(page.getByRole('menuitem')).toHaveText(['Pagar', 'Desglose de Intereses', 'Obl. por Período']);
  });

  test('REG-NACHO-008 — Pestaña "En curso": columnas y opción Pagar', async () => {
    await abrirDetalle();
    await page.getByRole('tab', { name: 'En curso' }).click();
    await expect(page.getByRole('tab', { name: 'En curso' })).toHaveAttribute('aria-selected', 'true');
    expect(await columnas(page)).toEqual(['Año/Cuota', 'Vencimiento', 'Importe Nominal']);
    await page.locator('main .v-window-item--active table tbody tr').first().getByRole('button').last().click();
    await expect(page.getByRole('menuitem', { name: 'Pagar' })).toBeVisible();
  });

  test('REG-NACHO-008 — Pop-up "Desglose de Intereses"', async ({}, testInfo) => {
    await abrirDetalle();
    const fila = page.locator('main .v-window-item--active table tbody tr').first();
    const periodo = (await fila.locator('td').first().innerText()).trim();
    await fila.getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Desglose de Intereses' }).click();
    const popup = page.getByRole('dialog').filter({ hasText: 'Desglose de Intereses' });
    await expect(popup).toBeVisible();
    await expect(popup).toContainText('Período');
    await expect(popup.locator('strong').first()).toHaveText(periodo);
    expect(periodo).toMatch(/^\d{4}\/\d{2}$/);
    const ths = (await popup.locator('thead th').allInnerTexts()).map(t => t.trim());
    expect(ths).toEqual(['Días de Int. Resarcitorios', 'Int. Resarcitorios', 'Fecha de Demanda', 'Días de Int. Punitorios', 'Int. Punitorios']);
    await pc.evidencia(testInfo, 'desglose-intereses');
    await popup.getByRole('button').first().click();
    await expect(popup).toBeHidden();
  });

  test('REG-NACHO-008 — "Obl. por Período" de una fila abre la obligación', async () => {
    await abrirDetalle();
    await page.locator('main .v-window-item--active table tbody tr').first().getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Obl. por Período' }).click();
    await expect.poll(() => pc.rutaActual()).toBe('/CuentaCorriente/ObligacionPorPeriodo');
  });

  test('REG-NACHO-008 — "Volver" regresa a las tarjetas de impuestos', async () => {
    await abrirDetalle();
    await page.getByRole('button', { name: /Volver/ }).click();
    await expect(page.getByRole('heading', { name: 'Impuestos', level: 1 })).toBeVisible();
    await expect(page.locator('.card-impuesto').first()).toBeVisible();
  });

  for (const { impuesto, titulo, clave } of [
    { impuesto: 'Inmobiliario/ABL', titulo: 'Partidas', clave: 'conPartidasABL' },
    { impuesto: 'Automotor', titulo: 'Patentes', clave: 'conPatentesAutomotor' },
  ]) {
    test(`REG-NACHO-008 — ${impuesto}: listado de ${titulo.toLowerCase()} antes del detalle`, async ({ page: inicial }) => {
      test.skip(!CUITS_REGRESION[clave], `Falta CUIT con deuda de ${impuesto} visible en Detalle de Deuda (REG_CUIT_${clave.replace(/[A-Z]/g, m => '_' + m).toUpperCase()})`);
      pc = new PortalContribuyentePage(inicial);
      page = await pc.login(CUITS_REGRESION[clave]);
      await pc.irPorMenu('Cuenta Corriente > Detalle de Deuda');
      await abrirDetalle(impuesto);
      await expect(page.getByText(titulo, { exact: true }).first()).toBeVisible();
      expect(await columnas(page)).toEqual(['Partida', 'Importe Nominal', 'Int. Resarcitorios', 'Boletas Vencidas', 'Saldo Deudor']);
      await page.getByText('Ver detalle').first().click();
      await expect(page.getByText(new RegExp(`${titulo} / `)).first()).toBeVisible();
      await page.getByRole('button', { name: /Listado De Partidas/i }).click();
      await expect(page.getByText(titulo, { exact: true }).first()).toBeVisible();
    });
  }
});
