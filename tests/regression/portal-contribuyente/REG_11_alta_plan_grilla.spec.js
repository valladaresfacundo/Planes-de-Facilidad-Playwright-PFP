// tests/regression/portal-contribuyente/REG_11_alta_plan_grilla.spec.js
// Regresión Portal Contribuyente — Operaciones > Planes / Moratoria, paso 1
// "Seleccionar Deuda" (planilla "Casos Regresión", pestañas Facu y Flor:
// REG-FACU-002, 003, 005 y REG-FLOR-002; feature 11_payment_plan_creation).
// Sólo lectura: llega hasta la grilla y la selección de períodos, sin pasar al
// paso 2 ni confirmar. El alta completa (1, 6, 12 y máx. cuotas, 890,
// reformulación, PDF) ya está en tests/regression/pfp/F3001_*.spec.js.
// Relevado en QA_AV el 2026-12-22.
//
// Diferencias con la planilla: el menú es "Operaciones > Planes / Moratoria"
// (no "Nuevo Plan"); los filtros son Tipo de plan / Operación / Impuesto y las
// cuotas se eligen en el paso 2; la pantalla no muestra el universo
// (Masivo/Grande). Automotor pide "N° Patente" (falta un dominio con deuda SGIT).
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage, importe } = require('../../../pages/PortalContribuyentePage');
const { CUITS_EJECUCION } = require('../../../fixtures/test-data');

const IMPUESTO = 'IIBB - Convenio Multilateral';
const PATENTE = process.env.REG_PATENTE_AUTOMOTOR || '';

test.describe('Portal Contribuyente — Alta de plan: Seleccionar Deuda (REG-FACU-002/003/005, REG-FLOR-002)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
  });

  const grilla = () => pc.main.locator('table').filter({ visible: true }).first();
  const filas = () => grilla().locator('tbody tr');
  const leerFilas = () => filas().evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));

  async function consultar(cuit, impuesto, { tipoPlan = '461/AGIP/25', operacion = 'Nuevo plan de facilidades' } = {}) {
    page = await pc.login(cuit);
    await pc.irPorMenu('Operaciones > Planes / Moratoria');
    await pc.elegir('Tipo de plan', tipoPlan);
    await pc.elegir('Operación', operacion);
    await pc.elegir('Impuesto', impuesto);
    await pc.main.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await page.getByText('Procesando...').waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {});
    await pc.esperarCarga();
    return pc.main.getByText('Períodos a incluir en el plan').isVisible();
  }

  /** Primer CUIT del pool de ejecución con deuda en `impuesto` (globalSetup la carga). */
  async function conDeuda(impuesto) {
    for (const cuit of CUITS_EJECUCION) {
      if (await consultar(cuit, impuesto)) return cuit;
      await pc.page.context().clearCookies();
    }
    return null;
  }

  /** Todas las filas de la grilla, recorriendo el paginador. */
  async function todasLasFilas() {
    const todas = [...await leerFilas()];
    for (let n = 2; n < 50; n++) {
      const boton = pc.main.getByRole('button', { name: new RegExp(`^(Goto Page ${n}|Page ${n}|${n})$`) });
      if (!(await boton.count())) break;
      await boton.first().click();
      await page.waitForTimeout(500);
      todas.push(...await leerFilas());
    }
    return todas;
  }

  test('REG-FACU-002 — Pantalla de alta: pasos, tipos de plan y operaciones', async ({}, testInfo) => {
    page = await pc.login(CUITS_EJECUCION[0]);
    await pc.irPorMenu('Operaciones > Planes / Moratoria');
    for (const paso of ['01 Seleccionar Deuda', '02 Simulación de Cuotas', '03 Ingreso de CBU', '04 Confirmación', '05 Resultado']) {
      await expect(pc.main.getByText(paso.slice(3)).first(), paso).toBeVisible();
    }
    expect(await pc.opcionesDe('Tipo de plan')).toEqual(expect.arrayContaining(['461/AGIP/25', '890/MHFGC/20']));
    await pc.elegir('Tipo de plan', '461/AGIP/25');
    expect(await pc.opcionesDe('Operación')).toEqual(['Nuevo plan de facilidades', 'Reformular plan de facilidades']);
    await pc.elegir('Operación', 'Nuevo plan de facilidades');
    const impuestos = await pc.opcionesDe('Impuesto');
    for (const imp of ['IIBB - Contribuyentes Locales', 'IIBB - Convenio Multilateral', 'Automotor']) expect(impuestos, imp).toContain(imp);
    await pc.evidencia(testInfo, 'alta-plan');
  });

  test('REG-FACU-002 / REG-FLOR-002 — Grilla de deuda: columnas, origen, concepto Capital y sin períodos repetidos', async ({}, testInfo) => {
    const cuit = await conDeuda(IMPUESTO);
    test.skip(!cuit, `Ningún CUIT de CUITS_EJECUCION tiene deuda de ${IMPUESTO}`);
    await expect(pc.main.getByText(`Períodos a incluir en el plan ${IMPUESTO}`)).toBeVisible();
    expect(await pc.textosVisibles(grilla().locator('thead th'))).toEqual(['Período', 'Fecha de Vto.', 'Origen', 'Concepto', 'Total Capital', 'Total Intereses Resarcitorios']);
    const todas = await todasLasFilas();
    expect(todas.length, 'Períodos ofrecidos').toBeGreaterThan(0);
    for (const [, periodo, vto, origen, concepto, capital, resarc] of todas) {
      expect(periodo, 'Período AAAA/MM').toMatch(/^\d{4}\/\d{2}$/);
      expect(vto, `${periodo}: vencimiento`).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(origen, `${periodo}: origen`).toMatch(/^(NCCT|SGIT)$/);
      expect(concepto, `${periodo}: concepto`).toBe('CAPITAL');
      expect(capital, `${periodo}: capital`).toMatch(/^\$ [\d.]+,\d{2}$/);
      expect(resarc, `${periodo}: resarcitorios`).toMatch(/^\$ [\d.]+,\d{2}$/);
    }
    const periodos = todas.map(f => f[1]);
    expect(periodos.filter((p, i) => periodos.indexOf(p) !== i), 'Períodos repetidos').toEqual([]);
    expect.soft(todas.filter(f => importe(f[5]) === 0).map(f => f[1]), 'Períodos con capital $ 0,00 ofrecidos para el plan').toEqual([]);
    await pc.evidencia(testInfo, 'grilla-deuda');
  });

  test('REG-FACU-002 — "Total de la deuda a regularizar" suma los períodos elegidos', async () => {
    const cuit = await conDeuda(IMPUESTO);
    test.skip(!cuit, `Ningún CUIT de CUITS_EJECUCION tiene deuda de ${IMPUESTO}`);
    const total = async () => importe(((await pc.main.innerText()).replace(/\s+/g, ' ').match(/Total de la deuda a regularizar (\$ [\d.]+,\d{2})/) || [])[1]);
    expect(await total(), 'Total sin períodos elegidos').toBe(0);
    const elegidas = await leerFilas().then(f => f.slice(0, 2));
    for (let i = 0; i < elegidas.length; i++) await filas().nth(i).locator('td').first().locator('input, .v-input--selection-controls__ripple, .v-simple-checkbox').first().click();
    await page.waitForTimeout(500);
    const esperado = elegidas.reduce((s, f) => s + importe(f[5]) + importe(f[6]), 0);
    await expect.poll(total, 'Total = capital + resarcitorios de los períodos elegidos').toBeCloseTo(esperado, 2);
  });

  test('REG-FACU-005 — Automotor pide el N° de patente y lista la deuda SGIT', async () => {
    page = await pc.login(CUITS_EJECUCION[0]);
    await pc.irPorMenu('Operaciones > Planes / Moratoria');
    await pc.elegir('Tipo de plan', '461/AGIP/25');
    await pc.elegir('Operación', 'Nuevo plan de facilidades');
    await pc.elegir('Impuesto', 'Automotor');
    await expect(page.getByRole('textbox', { name: /Patente/ })).toBeVisible();
    await pc.main.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('DEBE INGRESAR EL IDENTIFICADOR DEL IMPUESTO SELECCIONADO')).toBeVisible();
    test.skip(!PATENTE, 'Falta una patente con deuda SGIT (REG_PATENTE_AUTOMOTOR) para ver la grilla');
    await page.getByRole('textbox', { name: /Patente/ }).fill(PATENTE);
    await pc.main.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Períodos a incluir en el plan')).toBeVisible();
    for (const f of await leerFilas()) expect(f[3], `${f[1]}: origen`).toBe('SGIT');
  });

  test('REG-FACU-002 — Impuesto sin deuda: aviso claro', async () => {
    // Al 2026-12-22 el backend responde un texto cortado ("...CONSULTA O BUSQUE") cuando el CUIT no tiene deuda en el impuesto
    await consultar(CUITS_EJECUCION[0], 'IIBB - Contribuyentes Locales');
    test.skip(await pc.main.getByText('Períodos a incluir en el plan').isVisible(), 'El CUIT tiene deuda en Contribuyentes Locales');
    const aviso = pc.main.getByText(/NO EXISTE LA CUIT|no tiene deuda|No se encontr/i).first();
    await expect(aviso).toBeVisible();
    expect.soft(await aviso.innerText(), 'Mensaje completo, no cortado').not.toMatch(/BUSQUE\s*$/);
  });
});
