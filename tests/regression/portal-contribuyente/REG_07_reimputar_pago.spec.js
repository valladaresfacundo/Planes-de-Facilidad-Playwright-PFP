// tests/regression/portal-contribuyente/REG_07_reimputar_pago.spec.js
// Regresión Portal Contribuyente — Operaciones > Reimputar Pago (planilla
// "Casos Regresión", pestaña Jhorman, REG-JH-001 a 019; feature
// 07_payment_reallocation del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// Sólo lectura: llega hasta "04 Confirmación" y NO aprieta "Reimputar". Los
// casos que confirman (JH-015 a 019) consumen saldo a favor y quedan en skip
// salvo REG_REIMPUTAR_CONFIRMAR=1 (con datos preparados para eso).
//
// Diferencias con la planilla (pantalla actual):
// - El paso "01 Origen" no tiene botón "Cancelar" (sólo "Continuar").
// - Los orígenes son paneles por obligación (impuesto, saldo a favor, capital,
//   período/anticipo) con los pagos adentro; la columna extra es "Disponible".
// - Entre Destino y Confirmación hay un paso "03 Importe a Reimputar".
// - Si el saldo del origen no alcanza para los destinos elegidos, el paso no
//   avanza: "El saldo a Favor, no alcanza a cubrir todas las deudas destinos
//   seleccionadas, favor revise."
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage, importe } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const CUIT = CUITS_REGRESION.conDeudaYSaldoAFavor;       // AR CAP SRL: SAF en CL (2.488.000) y CM
const CUIT_SIN_SAF = CUITS_REGRESION.sinSaldoAFavor;
const ORIGEN = process.env.REG_REIMPUTAR_IMPUESTO || 'IIBB - Contribuyentes Locales';
const PASOS = ['Origen', 'Destino', 'Importe a Reimputar', 'Confirmación', 'Resultado'];
const NO_ALCANZA = 'El saldo a Favor, no alcanza a cubrir todas las deudas destinos seleccionadas, favor revise.';

test.describe('Portal Contribuyente — Reimputar Pago (REG-JH-001 a 019)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
  });

  const continuar = () => pc.main.getByRole('button', { name: 'Continuar' });
  const volver = () => pc.main.getByRole('button', { name: 'Volver' });
  const texto = async () => (await pc.main.innerText()).replace(/\s+/g, ' ');
  const filasVisibles = () => pc.main.locator('tbody tr').filter({ visible: true });
  /** Casilla de selección de una fila (input en el origen, v-simple-checkbox en el destino). */
  const casilla = fila => fila.locator('td').first().locator('input, .v-simple-checkbox, .v-input--selection-controls__ripple').first();
  /** Paso completado: el número se reemplaza por "✔". */
  const completado = async paso => (await texto()).includes(`✔ ${paso}`);

  async function abrir(cuit = CUIT) {
    page = await pc.login(cuit);
    await pc.irPorMenu('Operaciones > Reimputar Pago');
    expect(await pc.rutaActual()).toBe('/Operaciones/ReimputarPago');
  }

  /** Panel del origen (obligación con saldo a favor) del impuesto `impuesto`. */
  function panelOrigen(impuesto = ORIGEN) {
    return pc.main.locator('.v-expansion-panel').filter({ has: page.getByRole('button', { name: new RegExp(`^${impuesto} Saldo a favor`) }) }).first();
  }

  async function elegirOrigen(impuesto = ORIGEN) {
    const panel = panelOrigen(impuesto);
    const cabecera = panel.getByRole('button', { name: new RegExp(`^${impuesto} Saldo a favor`) });
    if ((await cabecera.getAttribute('aria-expanded')) !== 'true') await cabecera.click();
    const fila = panel.locator('tbody tr').filter({ visible: true }).first();
    await expect(fila).toBeVisible();
    await casilla(fila).click({ force: true });
    const datos = await fila.evaluate(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim()));
    return { panel, cabecera: (await cabecera.innerText()).replace(/\s+/g, ' '), comprobante: datos[1], fechaPago: datos[3], importePagado: datos[5] };
  }

  async function aDestino(impuesto = ORIGEN) {
    await abrir();
    const origen = await elegirOrigen(impuesto);
    await continuar().click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Destino: Obligaciones con deudas reimputables').filter({ visible: true }).first()).toBeVisible();
    return origen;
  }

  async function elegirDestinos(n) {
    const elegidas = [];
    for (let i = 0; i < n; i++) {
      const fila = filasVisibles().nth(i);
      elegidas.push(await fila.evaluate(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
      await casilla(fila).click({ force: true });
    }
    await page.waitForTimeout(400);
    return elegidas;
  }

  /** Origen CL + el destino más chico de la primera página → paso 3 → Confirmación. */
  async function aConfirmacion() {
    const origen = await aDestino();
    const filas = await filasVisibles().evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
    const indice = filas.findIndex(f => importe(f[5]) > 0);
    await casilla(filasVisibles().nth(indice)).click({ force: true });
    await continuar().click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Total a Reimputar').filter({ visible: true }).first()).toBeVisible();
    const paso3 = await texto();
    await continuar().click();
    await pc.esperarCarga();
    await expect(pc.main.getByRole('button', { name: 'Reimputar' })).toBeVisible();
    return { origen, destino: filas[indice], paso3 };
  }

  // ---------------------------------------------------------------- 001 a 006: origen
  test('REG-JH-001 — "Reimputar Pago" está en el menú "Operaciones"', async () => {
    page = await pc.login(CUIT);
    const nav = page.getByRole('navigation');
    await nav.getByRole('button', { name: 'Operaciones', exact: true }).click();
    await expect(nav.getByRole('link', { name: 'Reimputar Pago', exact: true })).toBeVisible();
  });

  test('REG-JH-002 — Paso "01 Origen": pasos del asistente y obligaciones con saldo a favor', async ({}, testInfo) => {
    await abrir();
    await expect(pc.main.getByRole('list').first()).toHaveText(/Operaciones\s*\/\s*Reimputar Pago/);
    const t = await texto();
    PASOS.forEach((paso, i) => expect(t, `Paso ${i + 1}`).toContain(`0${i + 1} ${paso}`));
    await expect(pc.main.getByText('Origen: Obligaciones con saldo a favor').filter({ visible: true }).first()).toBeVisible();
    const origenes = await pc.textosVisibles(pc.main.locator('.v-expansion-panel-header'));
    expect(origenes.length, 'Obligaciones con saldo a favor').toBeGreaterThan(0);
    for (const o of origenes) expect(o).toMatch(/^.+ Saldo a favor \$ [\d.]+,\d{2} Capital \$ [\d.]+,\d{2} Período \/ Anticipo \d{4}\/\d{2}-\d+$/);
    await expect(continuar()).toBeVisible();
    await pc.evidencia(testInfo, 'reimputar-origen');
  });

  test('REG-JH-003 — Sin saldo a favor: aviso en lugar de obligaciones', async ({}, testInfo) => {
    await abrir(CUIT_SIN_SAF);
    await expect(pc.main.getByText(/01\s*Origen/)).toBeVisible();
    expect(await pc.main.locator('.v-expansion-panel').count(), 'Sin obligaciones de origen').toBe(0);
    await expect(pc.main.getByRole('alert').first(), 'Aviso de que no hay saldo a favor').toBeVisible();
    await expect(continuar()).toBeHidden();
    await pc.evidencia(testInfo, 'reimputar-sin-saf');
  });

  for (const { caso, conOrigen } of [{ caso: 'REG-JH-004', conOrigen: false }, { caso: 'REG-JH-006', conOrigen: true }]) {
    test(`${caso} — "Cancelar" en el origen ${conOrigen ? 'con' : 'sin'} origen elegido vuelve al Inicio`, async () => {
      await abrir();
      if (conOrigen) await elegirOrigen();
      const cancelar = pc.main.getByRole('button', { name: 'Cancelar' });
      test.skip(!(await cancelar.count()), 'El paso "01 Origen" no tiene "Cancelar" (2026-12-22): confirmar si la planilla está desactualizada');
      await cancelar.click();
      await expect.poll(() => pc.rutaActual()).toMatch(/^\/inicio$/i);
    });
  }

  test('REG-JH-005 — Origen elegido: datos de la obligación y detalle del pago', async () => {
    await abrir();
    const origen = await elegirOrigen();
    expect(origen.cabecera).toMatch(new RegExp(`^${ORIGEN} Saldo a favor \\$ [\\d.]+,\\d{2} Capital \\$ [\\d.]+,\\d{2} Período / Anticipo \\d{4}/\\d{2}-\\d+$`));
    expect(await pc.textosVisibles(origen.panel.locator('thead th'))).toEqual(['Nº Comprobante', 'Operación', 'Fecha de Pago', 'Concepto', 'Importe Pagado', 'Disponible']);
    const pagos = await origen.panel.locator('tbody tr').filter({ visible: true }).evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
    for (const p of pagos) {
      expect(p[2], `Pago ${p[1]}: operación`).toBe('Pago');
      expect(p[3], `Pago ${p[1]}: fecha`).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(p[4], `Pago ${p[1]}: concepto`).toBe('Capital');
      expect(p[5], `Pago ${p[1]}: importe`).toMatch(/^\$ [\d.]+,\d{2}$/);
    }
    await expect(continuar()).toBeEnabled();
  });

  // ---------------------------------------------------------------- 007 a 011: destino
  test('REG-JH-007 — Paso "02 Destino": intereses a la fecha de pago, columnas y paginador', async ({}, testInfo) => {
    const origen = await aDestino();
    expect(await completado('Origen'), '"Origen" completado').toBe(true);
    await expect(pc.main.getByText(`Intereses actualizados hasta la fecha de pago: ${origen.fechaPago}`)).toBeVisible();
    await expect(pc.main.getByRole('button', { name: ORIGEN, exact: true })).toBeVisible();
    expect(await pc.textosVisibles(pc.main.locator('table').filter({ visible: true }).first().locator('thead th')))
      .toEqual(['Período-Anticipo', 'Capital', 'Intereses Resarcitorios', 'Intereses Punitorios', 'Saldo Deudor', 'Vencimiento']);
    const filas = await filasVisibles().evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
    expect(filas.length, 'Deudas reimputables').toBeGreaterThan(0);
    for (const f of filas) {
      expect(f[1], 'Período-Anticipo').toMatch(/^\d{4}\/\d{2}-\d+$/);
      expect(importe(f[5]), `${f[1]}: Saldo Deudor = Capital + Resarcitorios + Punitorios`).toBeCloseTo(importe(f[2]) + importe(f[3]) + importe(f[4]), 2);
    }
    expect.soft(filas.filter(f => importe(f[5]) === 0).map(f => f[1]), 'Deudas con saldo $ 0,00 ofrecidas como destino').toEqual([]);
    await expect(volver()).toBeVisible();
    await expect(continuar()).toBeVisible();
    await pc.evidencia(testInfo, 'reimputar-destino');
  });

  for (const { caso, deudas } of [{ caso: 'REG-JH-008', deudas: 0 }, { caso: 'REG-JH-010', deudas: 2 }]) {
    test(`${caso} — "Volver" desde el destino ${deudas ? 'con dos deudas elegidas' : 'sin elegir deudas'} vuelve al origen`, async () => {
      await aDestino();
      if (deudas) await elegirDestinos(deudas);
      await volver().click();
      await pc.esperarCarga();
      await expect(pc.main.getByText('Origen: Obligaciones con saldo a favor').filter({ visible: true }).first()).toBeVisible();
      expect(await completado('Origen'), '"Origen" vuelve a quedar activo').toBe(false);
    });
  }

  test('Destinos que superan el saldo a favor del origen: no avanza y avisa', async () => {
    // Origen de saldo chico (el primer panel de Convenio Multilateral) contra dos deudas
    test.skip(!(await (async () => { await abrir(); return panelOrigen('IIBB - Convenio Multilateral').count(); })()), 'Sin origen de Convenio Multilateral');
    const { cabecera } = await elegirOrigen('IIBB - Convenio Multilateral');
    const saldo = importe(cabecera.match(/Saldo a favor (\$ [\d.]+,\d{2})/)[1]);
    await continuar().click();
    await pc.esperarCarga();
    const elegidas = await elegirDestinos(2);
    test.skip(elegidas.reduce((s, f) => s + importe(f[5]), 0) <= saldo, 'El saldo del origen alcanza para las dos deudas');
    await continuar().click();
    await pc.esperarCarga();
    await expect(pc.main.getByText(NO_ALCANZA)).toBeVisible();
    expect(await completado('Destino'), 'No pasa al paso 3').toBe(false);
  });

  // ---------------------------------------------------------------- 012 a 014: importe y confirmación
  test('REG-JH-012 / 013 — "Importe a Reimputar" y "Confirmación": origen, destino y Total a Reimputar', async ({}, testInfo) => {
    const { origen, destino, paso3 } = await aConfirmacion();
    // Paso 3
    expect(paso3).toContain('Origen: Obligaciones con saldo a favor');
    expect(paso3).toContain(`${origen.comprobante} ${origen.fechaPago} Capital ${origen.importePagado}`);
    expect(paso3).toMatch(new RegExp(`${destino[1]} .*Total a Reimputar \\$ [\\d.]+,\\d{2}`));
    // Confirmación
    for (const paso of ['Origen', 'Destino', 'Importe a Reimputar']) expect(await completado(paso), `"${paso}" completado`).toBe(true);
    const t = await texto();
    expect(t).toContain('Destino: Obligaciones con deudas reimputables');
    expect(t).toContain('Su saldo a favor se aplicará de la siguiente manera:');
    const total = importe(t.match(/Total a Reimputar (\$ [\d.]+,\d{2})/)[1]);
    const saldoAFavor = importe(t.match(/Saldo a Favor [\d ]+\d{2}\/\d{2}\/\d{4} Capital \$ [\d.]+,\d{2} (\$ [\d.]+,\d{2})/)?.[1] ?? origen.cabecera.match(/Saldo a favor (\$ [\d.]+,\d{2})/)[1]);
    expect(total, 'Total a Reimputar = saldo deudor del destino').toBeCloseTo(importe(destino[5]), 2);
    expect(total, 'Total a Reimputar no supera el saldo a favor').toBeLessThanOrEqual(saldoAFavor);
    expect(t).toMatch(new RegExp(`${destino[1]} Total \\$ [\\d.]+,\\d{2} \\$ [\\d.]+,\\d{2} \\$ 0,00 Capital`));
    expect.soft(paso3, 'Período-Anticipo con el mismo formato en paso 3 y Confirmación (AAAA/MM-N)').not.toMatch(/Período-Anticipo \d{4}\/\d{2}\/\d+/);
    await expect(volver()).toBeVisible();
    await expect(pc.main.getByRole('button', { name: 'Reimputar' })).toBeEnabled();
    await pc.evidencia(testInfo, 'reimputar-confirmacion');
  });

  test('REG-JH-014 — "Volver" desde la Confirmación no reimputa', async () => {
    await aConfirmacion();
    await volver().click();
    await pc.esperarCarga();
    await expect(pc.main.getByRole('button', { name: 'Reimputar' })).toBeHidden();
    expect(await completado('Importe a Reimputar'), 'Vuelve a un paso anterior').toBe(false);
  });

  // ---------------------------------------------------------------- 015 a 019: confirmar (consume saldo)
  test('REG-JH-015 a 019 — Reimputar y resultado', async ({}, testInfo) => {
    test.skip(process.env.REG_REIMPUTAR_CONFIRMAR !== '1', 'Consume saldo a favor: correr con REG_REIMPUTAR_CONFIRMAR=1 y datos preparados');
    const { destino } = await aConfirmacion();
    await pc.main.getByRole('button', { name: 'Reimputar' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('¡Perfecto!')).toBeVisible();
    await expect(pc.main.getByText(new RegExp(`Reimputación\\s*\\|\\s*${ORIGEN}`))).toBeVisible();
    const t = await texto();
    for (const dato of ['Monto Reimputado', 'Saldo Deudor', 'Importe Reimputado', 'Capital', 'Interés Resarcitorio', 'Interés Punitorio']) expect(t, dato).toContain(dato);
    expect(t, `${destino[1]} queda sin deuda`).toMatch(/Saldo Deudor \$ 0,00/);
    await expect(pc.main.getByRole('button', { name: 'Ver Comprobante' })).toBeVisible();
    await pc.evidencia(testInfo, 'reimputar-resultado');
    await pc.main.getByRole('button', { name: 'Nueva Reimputación' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Origen: Obligaciones con saldo a favor').filter({ visible: true }).first()).toBeVisible();
  });
});
