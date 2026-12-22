// tests/regression/portal-contribuyente/REG_03_obligacion_periodo.spec.js
// Regresión Portal Contribuyente — Cuenta Corriente > Obligación por Período
// (planilla "Casos Regresión", pestaña Nacho, REGRESION-009; feature
// 03_obligation_by_period del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// Datos (CUIT 30686855860, QA_AV, 2026-12-22): las obligaciones de abajo se
// eligieron por su saldo. Si un pago o una DJ nueva les cambia el saldo, el
// escenario de colores lo va a marcar: buscar otro período y actualizar acá.
// Período "2026 / 50" aparece en la lista de IIBB CL (período anual).
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const CL = 'IIBB - Contribuyentes Locales';
const OBLIGACIONES = {
  conMovimientos: { impuesto: CL, periodo: '2026 / 07' },                         // DJ original + pago, Saldo Disponible $ 2.488.000
  saldoCero: { impuesto: CL, periodo: '2026 / 10', anticipo: 0 },                   // sin DJ, Saldo Deudor $ 0,00
  saldoAFavor: { impuesto: CL, periodo: '2026 / 07' },
  saldoDeudor: { impuesto: 'Sellos - AR Escribanos CABA', periodo: '2025 / 11' },   // Saldo Deudor $ 100.000
  regimenSimplificado: { impuesto: 'IIBB - Régimen Simplificado', periodo: 0 },
  sellos: { impuesto: 'Sellos - AR Escribanos CABA', periodo: '2025 / 11' },
};

test.describe('Portal Contribuyente — Obligación por Período (REG-NACHO-009)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
    page = await pc.login(CUITS_REGRESION.conDDJJPresentadas);
  });

  const consultar = o => pc.consultarObligacion(o.impuesto, o.periodo, o.anticipo);
  const filaDetalle = etiqueta => page.locator('.v-expansion-panel--active .row').filter({ has: page.locator('.col', { hasText: new RegExp(`^\\s*${etiqueta}\\s*$`) }) }).first();

  test('REG-NACHO-009 — Panel de filtros: obligatorios y "Consultar" se habilita al completarlos', async () => {
    await pc.irPorMenu('Cuenta Corriente > Obligación por Período');
    expect(await pc.rutaActual()).toBe('/CuentaCorriente/ObligacionPorPeriodo');
    await expect(page.getByRole('heading', { name: 'Seleccioná los Filtros para realizar la Consulta' })).toBeVisible();
    for (const combo of ['Impuesto', 'Período']) await expect(pc.selectDe(combo)).toContainText('*');
    const aviso = page.getByText('* Campo obligatorio');
    await expect(aviso).toBeVisible();
    expect(await pc.color(aviso)).toBe('rojo');
    const consultarBtn = pc.main.getByRole('button', { name: 'Consultar' });
    await expect(consultarBtn).toBeDisabled();

    await pc.elegir('Impuesto', CL);
    await pc.elegir('Período', 1);
    await expect(pc.selectDe('Anticipo'), 'IIBB CL pide Anticipo').toBeVisible();
    await expect(pc.selectDe('Anticipo')).toContainText('*');
    await pc.elegir('Anticipo', 0);
    await expect(consultarBtn).toBeEnabled();
  });

  test('REG-NACHO-009 — Con la URL directa (o F5) el combo "Impuesto" carga los impuestos', async () => {
    // Entrando por el menú el combo lista los impuestos; abriendo la URL o
    // recargando la página muestra "No data available".
    await pc.ir('/CuentaCorriente/ObligacionPorPeriodo');
    const opciones = await pc.opcionesDe('Impuesto');
    expect(opciones, 'Impuestos del combo con la URL directa').not.toContain('No data available');
    expect(opciones.length).toBeGreaterThan(0);
  });

  for (const impuesto of ['IIBB - Agente de Recaudación', 'Sellos - AR Escribanos CABA']) {
    test(`REG-NACHO-009 — "Anticipo" no se muestra para ${impuesto}`, async () => {
      await pc.irPorMenu('Cuenta Corriente > Obligación por Período');
      await pc.elegir('Impuesto', impuesto);
      await pc.elegir('Período', 0);
      await expect(pc.selectDe('Anticipo')).toHaveCount(0);
      await expect(pc.main.getByRole('button', { name: 'Consultar' })).toBeEnabled();
    });
  }

  test('REG-NACHO-009 — Resultado: solapas y "Detalle de la Obligación" de una DJ mensual', async ({}, testInfo) => {
    await consultar(OBLIGACIONES.conMovimientos);
    for (const tab of ['Detalle de la Obligación', 'Cuenta Contable', 'Movimientos']) {
      await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    }
    await expect(page.getByRole('tab', { name: 'Actos y Bienes' }), 'Actos y Bienes es sólo de Sellos').toHaveCount(0);
    for (const seccion of ['Declaración Jurada Mensual', 'Cargos por Incumplimiento', 'Otros Detalles']) {
      await expect(page.locator('.v-expansion-panel-header').filter({ hasText: seccion })).toBeVisible();
    }
    await expect(page.locator('.v-expansion-panel-header').filter({ hasText: 'Declaración Jurada Mensual' })).toContainText(/En Término|Fuera de Término/);
    for (const dato of ['Fecha de Presentación Original', 'Impuesto Determinado', 'Percepciones', 'Retenciones', 'Pagos', 'Otros Créditos', 'Otros Débitos']) {
      await expect(filaDetalle(dato), dato).toBeVisible();
    }
    await expect(filaDetalle('Fecha de Presentación Original')).toContainText(/\d{2}\/\d{2}\/\d{4}/);
    await pc.evidencia(testInfo, 'obligacion-detalle');
  });

  for (const { caso, obligacion, etiqueta, color } of [
    { caso: 'cero', obligacion: OBLIGACIONES.saldoCero, etiqueta: 'Saldo Deudor', color: 'negro' },
    { caso: 'a favor', obligacion: OBLIGACIONES.saldoAFavor, etiqueta: 'Saldo Disponible', color: 'verde' },
    { caso: 'deudor', obligacion: OBLIGACIONES.saldoDeudor, etiqueta: 'Saldo Deudor', color: 'rojo' },
  ]) {
    test(`REG-NACHO-009 — Saldo ${caso}: se rotula "${etiqueta}" y va en ${color}`, async () => {
      await consultar(obligacion);
      const fila = filaDetalle(etiqueta);
      await expect(fila).toBeVisible();
      expect(await pc.color(fila.locator('.text-right'))).toBe(color);
    });
  }

  test('REG-NACHO-009 — Régimen Simplificado muestra la sección "Liquidación"', async () => {
    await consultar(OBLIGACIONES.regimenSimplificado);
    await expect(page.locator('.v-expansion-panel-header').filter({ hasText: 'Liquidación' })).toBeVisible();
    for (const dato of ['Fecha de Liquidación', 'Categoría', 'Cuota a Pagar']) await expect(filaDetalle(dato), dato).toBeVisible();
  });

  test('REG-NACHO-009 — Sellos: solapa "Actos y Bienes" con filtros, "Personalizar campos" y columnas', async () => {
    await consultar(OBLIGACIONES.sellos);
    await page.getByRole('tab', { name: 'Actos y Bienes' }).click();
    await pc.esperarCarga();
    const solapa = page.locator('.v-window-item--active');
    for (const campo of ['Acto', 'CUIT Interviniente']) await expect(solapa.getByRole('textbox', { name: campo })).toBeVisible();
    await expect(solapa.getByRole('button', { name: 'Personalizar campos' })).toBeVisible();
    await expect(solapa.getByRole('button', { name: 'Descargar' })).toBeVisible();
    const ths = await pc.textosVisibles(solapa.locator('thead th'));
    expect(ths).toEqual(['ID', 'Acto', 'Porcentaje', 'Base Imponible', 'Alícuota', 'Saldo Declarado', 'Pago Declarado', 'Monto', 'Fecha Operación', 'Cuit Interviniente', 'Exención', 'Porcentaje Titularidad', 'Razon Social', 'Tipo']);
  });

  test('REG-NACHO-009 — "Cuenta Contable": columnas y el N° de comprobante abre el comprobante', async ({}, testInfo) => {
    await consultar(OBLIGACIONES.conMovimientos);
    await page.getByRole('tab', { name: 'Cuenta Contable' }).click();
    await pc.esperarCarga();
    const solapa = page.locator('.v-window-item--active');
    const ths = await pc.textosVisibles(solapa.locator('thead th'));
    expect(ths).toEqual(['Período - Anticipo', 'Cuenta', 'F. Vto.', 'F. Operación', 'Débito', 'Crédito', 'Saldo', 'Nº Comprobante']);
    await solapa.locator('tbody tr td:last-child a').first().click();
    await pc.verificarVisorComprobante();
    await pc.evidencia(testInfo, 'comprobante-desde-cuenta-contable');
  });

  test('REG-NACHO-009 — "Movimientos": línea de tiempo ascendente y "Ver Comprobante" sobre el N° DJ', async ({}, testInfo) => {
    await consultar(OBLIGACIONES.conMovimientos);
    await page.getByRole('tab', { name: 'Movimientos' }).click();
    await pc.esperarCarga();
    const solapa = page.locator('.v-window-item--active');
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const fechas = (await pc.textosVisibles(solapa.locator('.date-movimiento'))).map(t => {
      const m = t.match(/(\d{1,2}) de (\w+) del (\d{4})/);
      return new Date(Number(m[3]), MESES.indexOf(m[2].toLowerCase()), Number(m[1])).getTime();
    });
    expect(fechas.length).toBeGreaterThan(0);
    expect(fechas, 'Movimientos en orden creciente de fecha').toEqual([...fechas].sort((a, b) => a - b));
    await expect(solapa.getByText('N° DJ').filter({ visible: true }).first()).toBeVisible();

    await solapa.locator('.color-comprobante').filter({ visible: true }).first().hover();
    await page.getByText('Ver Comprobante', { exact: true }).click();
    await pc.verificarVisorComprobante();
    await pc.evidencia(testInfo, 'comprobante-desde-movimientos');
  });
});
