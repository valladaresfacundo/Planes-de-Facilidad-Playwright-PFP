// tests/regression/portal-contribuyente/REG_04_cuenta_contable.spec.js
// Regresión Portal Contribuyente — Cuenta Corriente > Cuenta Contable
// (planilla "Casos Regresión", pestaña Nacho, REGRESION-010; feature
// 04_accounting_account del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// Datos (CUIT 30686855860, QA_AV, 2026-12-22): rangos elegidos por su saldo.
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage, importe } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const CL = 'IIBB - Contribuyentes Locales';
const RANGOS = {
  conMovimientos: { impuesto: CL, desde: '2026 / 07', hasta: '2026 / 07' },                 // DJ + pago, Total $ 2.488.000 a favor
  saldoCero: { impuesto: CL, desde: '2026 / 10', hasta: '2026 / 10' },                      // sin movimientos
  saldoDeudor: { impuesto: 'Sellos - AR Escribanos CABA', desde: '2025 / 11', hasta: '2025 / 11' }, // DJ impaga $ 100.000
};
const aNumero = p => { const [a, m] = p.split('/').map(x => Number(x.trim())); return a * 100 + m; };

test.describe('Portal Contribuyente — Cuenta Contable (REG-NACHO-010)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
    page = await pc.login(CUITS_REGRESION.conDDJJPresentadas);
  });

  const consultar = r => pc.consultarCuentaContable(r.impuesto, r.desde, r.hasta);
  const tarjetaTotal = nombre => page.locator('main .v-card').filter({ has: page.getByText(nombre, { exact: true }) }).last();

  test('REG-NACHO-010 — Pantalla con filtros obligatorios e "Ir a Inicio"', async () => {
    await pc.irPorMenu('Cuenta Corriente > Cuenta Contable');
    expect(await pc.rutaActual()).toBe('/CuentaCorriente/CuentaContable');
    await expect(pc.main.getByRole('listitem').filter({ hasText: 'Cuenta Corriente' })).toBeVisible();
    await expect(pc.main.getByRole('listitem').filter({ hasText: 'Cuenta Contable' })).toBeVisible();
    await expect(pc.main.getByText('Consultá tus Cuentas Contables')).toBeVisible();
    for (const combo of ['Impuesto', 'Período Desde', 'Período Hasta']) await expect(pc.selectDe(combo)).toContainText('*');
    await expect(pc.main.getByRole('button', { name: 'Consultar' })).toBeDisabled();
    await pc.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(async () => (await pc.rutaActual()).toLowerCase()).toBe('/inicio');
  });

  test('REG-NACHO-010 — "Período Hasta" no ofrece períodos anteriores a "Período Desde"', async () => {
    await pc.irPorMenu('Cuenta Corriente > Cuenta Contable');
    await pc.elegir('Impuesto', CL);
    const desdes = await pc.opcionesDe('Período Desde');
    expect(desdes.length).toBeGreaterThan(3);
    const desde = await pc.elegir('Período Desde', 3);
    const hastas = await pc.opcionesDe('Período Hasta');
    expect(hastas.length).toBeGreaterThan(0);
    const anteriores = hastas.filter(h => aNumero(h) < aNumero(desde));
    expect(anteriores, `Períodos "Hasta" anteriores a ${desde}`).toEqual([]);
    expect(hastas).toContain(desde);
  });

  test('REG-NACHO-010 — Resultado: columnas, paginador y tarjetas de totales', async ({}, testInfo) => {
    await consultar(RANGOS.conMovimientos);
    expect(await pc.textosVisibles(pc.main.locator('table thead th'))).toEqual(['Período - Anticipo', 'Cuenta', 'F. Vto.', 'F. Operación', 'Débito', 'Crédito', 'Saldo', 'Nº Comprobante']);
    expect(await pc.main.locator('table tbody tr').count()).toBeGreaterThan(0);
    await expect(pc.main.getByRole('navigation', { name: 'Pagination Navigation' })).toBeVisible();
    for (const boton of ['Descargar', 'Imprimir']) await expect(pc.main.getByRole('button', { name: boton })).toBeVisible();
    for (const total of ['Deuda Vencida', 'Deuda Vigente', 'Saldo Disponible', 'Saldo Restringido', 'Total']) {
      await expect(tarjetaTotal(total), total).toContainText(/\$\s?-?[\d.]+,\d{2}/);
    }
    const vencida = tarjetaTotal('Deuda Vencida').getByText(/\$/);
    expect(await pc.color(vencida), '"Deuda Vencida" en rojo').toBe('rojo');
    await pc.evidencia(testInfo, 'cuenta-contable');
  });

  for (const { caso, rango, color } of [
    { caso: 'cero', rango: RANGOS.saldoCero, color: 'verde' },
    { caso: 'a favor', rango: RANGOS.conMovimientos, color: 'verde' },
    { caso: 'deudor', rango: RANGOS.saldoDeudor, color: 'rojo' },
  ]) {
    test(`REG-NACHO-010 — Tarjeta "Total" con saldo ${caso} va en ${color}`, async () => {
      await consultar(rango);
      const monto = tarjetaTotal('Total').getByText(/\$/);
      const valor = importe(await monto.innerText());
      if (caso === 'cero') expect(valor).toBe(0);
      if (caso === 'deudor') expect(valor).not.toBe(0);
      expect(await pc.color(monto)).toBe(color);
    });
  }

  test('REG-NACHO-010 — El N° de comprobante abre el comprobante', async ({}, testInfo) => {
    await consultar(RANGOS.conMovimientos);
    await pc.main.locator('table tbody tr td:last-child a').first().click();
    await pc.verificarVisorComprobante();
    await pc.evidencia(testInfo, 'comprobante');
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await expect(pc.main.getByText('Consultá tus Cuentas Contables')).toBeVisible();
  });
});
