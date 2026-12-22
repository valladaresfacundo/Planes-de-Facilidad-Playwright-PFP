// tests/regression/portal-agente/REG_14_vistas_contribuyente.spec.js
// Regresión Portal Agente — vistas del contribuyente consultado (planilla
// "Casos Regresión", pestaña Nacho, REGRESION-025 a 028; feature
// 14_agent_taxpayer_views del doc Gherkin). Perfil AgenteRec. Relevado en
// QA_AV el 2026-12-22.
//
// Diferencias con la planilla (pantalla actual del Agente):
// - Detalle de Deuda: "Ver Detalle" de un impuesto abre directamente los
//   paneles por categoría ("Vencidos"...), sin la tabla intermedia por
//   categoría ni el botón "Ver Listado". La primera columna es "Período".
// - Obligación por Período: el tercer combo se llama "Cuota" hasta elegir un
//   impuesto mensual (pasa a "Anticipo"); "Consultar" está visible pero
//   deshabilitado hasta completar los filtros.
// - Al 2026-12-22, api-agente-qa-av/api/CuentaCorriente/ObtenerObligacionesPorImpuesto
//   responde 404: Obligación por Período ("No hay períodos registrados") y
//   Cuenta Contable ("No hay períodos disponibles") quedan sin períodos.
const { test, expect } = require('@playwright/test');
const { PortalAgenteConsultaPage } = require('../../../pages/PortalAgenteConsultaPage');
const { nombreColor } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const CUIT = CUITS_REGRESION.conDeudaVariosImpuestos;
const IMPUESTO = 'IIBB - Contribuyentes Locales';
const CUIT_FORMATEADO = CUIT.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3');

test.describe('Portal Agente — Vistas del contribuyente (REG-NACHO-025 a 028)', () => {
  let pa;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pa = new PortalAgenteConsultaPage(inicial);
    page = await pa.login();
  });

  async function abrirVista(boton) {
    await pa.consultarContribuyente(CUIT);
    await pa.main.getByRole('button', { name: boton, exact: true }).click();
    await pa.esperarCarga();
  }
  const migas = () => pa.main.getByRole('list').first();
  const encabezados = tabla => pa.textosVisibles(tabla.locator('thead th'));

  /** Detalle de Deuda > menú del impuesto > "Ver Detalle" > panel "Vencidos". */
  async function abrirVencidos() {
    await abrirVista('Detalle de Deuda');
    await pa.main.getByText(IMPUESTO, { exact: true }).locator('xpath=ancestor::*[.//button][1]').getByRole('button').last().click();
    await page.getByRole('menuitem').filter({ hasText: 'Ver Detalle' }).click();
    await pa.esperarCarga();
    await pa.main.getByRole('button', { name: /^Vencidos/ }).click();
    await pa.esperarCarga();
    const tabla = pa.main.locator('table').filter({ visible: true }).first();
    await expect(tabla.locator('tbody tr').first()).toBeVisible();
    return tabla;
  }

  async function menuDeFila(fila, opcion) {
    await fila.getByRole('button').last().click();
    const item = page.getByRole('menuitem').filter({ hasText: opcion });
    await expect(item, `Opción "${opcion}" del menú de la fila`).toBeVisible();
    await item.click();
    await pa.esperarCarga();
  }

  // ---------------------------------------------------------------- 025
  test('REG-NACHO-025 — Detalle de Deuda: una tarjeta por impuesto con Saldo Deudor y "Ver Detalle"', async ({}, testInfo) => {
    await abrirVista('Detalle de Deuda');
    await expect(migas()).toHaveText(/Consultar Contribuyente\s*\/\s*Detalle de Deuda/);
    await expect(pa.main.getByText('Impuestos', { exact: true })).toBeVisible();
    await expect(pa.main.getByText(CUIT_FORMATEADO)).toBeVisible();
    const texto = (await pa.main.innerText()).replace(/\s+/g, ' ');
    const saldos = texto.match(/Saldo Deudor \$ [\d.]+,\d{2}/g) || [];
    expect(saldos.length, 'Tarjetas de impuestos con Saldo Deudor').toBeGreaterThan(1);
    expect(saldos.length, 'Un Saldo Deudor por tarjeta').toBe((texto.match(/Saldo Deudor/g) || []).length);
    await pa.main.getByText(IMPUESTO, { exact: true }).locator('xpath=ancestor::*[.//button][1]').getByRole('button').last().click();
    await expect(page.getByRole('menuitem'), 'El Agente sólo puede ver el detalle (no pagar)').toHaveText(['Ver Detalle']);
    await pa.evidencia(testInfo, 'detalle-de-deuda');
  });

  test('REG-NACHO-025 — Detalle de Deuda del impuesto: totales, panel "Vencidos", columnas y paginador', async ({}, testInfo) => {
    const tabla = await abrirVencidos();
    for (const total of ['Total Capital', 'Total Intereses Resarcitorios', 'Total Intereses Punitorios']) {
      await expect(pa.main.getByText(total, { exact: true }).first(), total).toBeVisible();
    }
    const panel = pa.main.getByRole('button', { name: /^Vencidos/ });
    for (const total of [/Total Capital/, /Total Int\.\s*Resarcitorios/, /Total Int\.\s*Punitorios/, /Total Saldo\s*Deudor/]) {
      await expect(panel, `Panel "Vencidos": ${total}`).toContainText(total);
    }
    expect(await encabezados(tabla)).toEqual(['Período', 'Vencimiento', 'Capital', 'Origen de Deuda', 'Intereses Resarcitorios', 'Intereses Punitorios', 'Saldo Deudor', 'Tipo de Deuda']);
    await expect(pa.main.getByRole('spinbutton')).toHaveValue('1');
    await expect(pa.main.getByText(/^de \d+$/)).toBeVisible();
    await pa.evidencia(testInfo, 'vencidos');
  });

  test('REG-NACHO-025 — "Desglose de Intereses" de la primera fila', async () => {
    const tabla = await abrirVencidos();
    const fila = tabla.locator('tbody tr').first();
    const periodo = (await fila.locator('td').first().innerText()).trim();
    const resarcitorios = (await fila.locator('td').nth(4).innerText()).trim();
    await menuDeFila(fila, 'Desglose de Intereses');
    const dialogo = page.getByRole('dialog').filter({ visible: true });
    await expect(dialogo).toContainText('Desglose de Intereses');
    await expect(dialogo).toContainText(new RegExp(`Período\\s*${periodo}`));
    expect(await pa.textosVisibles(dialogo.locator('thead th'))).toEqual(['Días de Intereses Resarcitorios', 'Intereses Resarcitorios', 'Fecha de Demanda', 'Días de Intereses Punitorios', 'Intereses Punitorios']);
    await expect(dialogo.locator('tbody tr').first().locator('td').nth(1), 'Resarcitorios del desglose = los de la fila').toHaveText(resarcitorios);
    await dialogo.getByRole('button').first().click();
    await expect(dialogo).toBeHidden();
  });

  test('REG-NACHO-025 — "Obl. por Período" de la primera fila lleva a la obligación del impuesto', async () => {
    const tabla = await abrirVencidos();
    await menuDeFila(tabla.locator('tbody tr').first(), 'Obl. por Período');
    expect(await pa.rutaActual()).toBe('/CuentaCorriente/ObligacionPorPeriodo');
    await expect(pa.selectDe('Impuesto')).toContainText(IMPUESTO);
  });

  test('REG-NACHO-025 — "Obl. por Período" precarga el período de la fila', async () => {
    const tabla = await abrirVencidos();
    const periodo = (await tabla.locator('tbody tr').first().locator('td').first().innerText()).trim(); // "2024/12"
    await menuDeFila(tabla.locator('tbody tr').first(), 'Obl. por Período');
    // Falla mientras ObtenerObligacionesPorImpuesto dé 404: la URL trae ?periodo= pero el combo queda vacío
    await expect(pa.selectDe('Período'), 'Período precargado').toContainText(periodo.replace('/', ' / '));
  });

  // ---------------------------------------------------------------- 026
  test('REG-NACHO-026 — Obligación por Período: filtros, consulta y comprobante', async ({}, testInfo) => {
    await abrirVista('Obligación por Período');
    await expect(migas()).toHaveText(/Consultar Contribuyente\s*\/\s*Obligación por Período/);
    for (const combo of ['Impuesto', 'Período', 'Cuota']) await expect(pa.selectDe(combo), combo).toContainText('*');
    const consultar = pa.main.getByRole('button', { name: 'Consultar' });
    await expect(consultar).toBeDisabled();
    await pa.elegir('Impuesto', IMPUESTO);
    const periodos = await pa.opcionesDe('Período');
    expect(periodos, `Períodos de ${IMPUESTO} (ObtenerObligacionesPorImpuesto)`).not.toContain('No hay períodos registrados');
    await pa.elegir('Período', 0);
    await pa.elegir('Anticipo', 0);
    await expect(consultar).toBeEnabled();
    await consultar.click();
    await pa.esperarCarga();
    for (const tab of ['Detalle de la Obligación', 'Cuenta Contable', 'Movimientos']) await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    await page.getByRole('tab', { name: 'Cuenta Contable' }).click();
    await pa.esperarCarga();
    await pa.main.locator('.v-window-item--active tbody tr td:last-child a').filter({ visible: true }).first().click();
    await pa.verificarVisorComprobante();
    await pa.evidencia(testInfo, 'obligacion-comprobante');
  });

  // ---------------------------------------------------------------- 027
  for (const { reporte, rectificativas } of [
    { reporte: 'Vista Consolidada', rectificativas: false },
    { reporte: 'Cuenta Analítica', rectificativas: true },
  ]) {
    test(`REG-NACHO-027 — Cuenta Contable "${reporte}"`, async ({}, testInfo) => {
      await abrirVista('Cuenta Contable');
      await expect(migas()).toHaveText(/Consultar Contribuyente\s*\/\s*Cuenta Contable/);
      for (const combo of ['Impuesto', 'Reporte', 'Período Desde', 'Período Hasta']) await expect(pa.selectDe(combo), combo).toContainText('*');
      expect(await pa.opcionesDe('Reporte')).toEqual(['Vista Consolidada', 'Cuenta Analítica']);
      await pa.elegir('Impuesto', IMPUESTO);
      await pa.elegir('Reporte', reporte);
      const desdes = await pa.opcionesDe('Período Desde');
      expect(desdes, `Períodos de ${IMPUESTO} (ObtenerObligacionesPorImpuesto)`).not.toContain('No hay períodos disponibles');
      await pa.elegir('Período Desde', -1);
      await pa.elegir('Período Hasta', 0);
      await pa.main.getByRole('button', { name: 'Consultar' }).click();
      await pa.esperarCarga();
      for (const b of ['Descargar', 'Imprimir']) await expect(pa.main.getByRole('button', { name: b })).toBeVisible();
      const tabla = pa.main.locator('table').filter({ visible: true }).first();
      expect(await encabezados(tabla)).toEqual(['Período - Anticipo', 'Cuenta', 'F. Vto.', 'F. Operación', 'Débito', 'Crédito', 'Saldo', 'N° Comprobante']);
      const anulaciones = await pa.main.getByText(/Anulación: Impuesto Determinado/).filter({ visible: true }).count();
      if (rectificativas) expect(anulaciones, 'Rectificativas visibles en Cuenta Analítica').toBeGreaterThan(0);
      else expect(anulaciones, 'Rectificativas ocultas en Vista Consolidada').toBe(0);
      for (const card of ['Deuda Vencida', 'Deuda Vigente', 'Saldo Disponible', 'Saldo Restringido', 'Total']) {
        await expect(pa.main.getByText(card, { exact: true }).first(), card).toBeVisible();
      }
      await pa.evidencia(testInfo, `cuenta-contable-${reporte}`);
    });
  }

  // ---------------------------------------------------------------- 028
  test('REG-NACHO-028 — Ver Presentaciones: faltas, filtros y columnas', async ({}, testInfo) => {
    await abrirVista('Ver Presentaciones');
    await expect(migas()).toHaveText(/Consultar Contribuyente\s*\/\s*Presentaciones/);
    await expect(pa.main.getByText(CUIT_FORMATEADO)).toBeVisible();
    await expect(pa.main.getByText('Faltas Mensuales')).toBeVisible();
    const contador = pa.main.locator('#FaltaDePresentacion .texto-avatar');
    await expect(contador).toHaveText(/^\d+$/);
    expect(nombreColor(await contador.evaluate(el => getComputedStyle(el).color)), 'Contador de faltas en rojo').toBe('rojo');
    await expect(pa.main.getByText('Detalle de Presentaciones de DDJJ')).toBeVisible();
    await expect(pa.selectDe('Año Fiscal')).toContainText('Todos');
    await expect(pa.selectDe('Impuesto')).toBeVisible();
    const tabla = pa.main.locator('table').filter({ visible: true }).first();
    expect(await encabezados(tabla)).toEqual(['Impuesto', 'Régimen', 'Origen de presentación', 'Período', 'Fecha Vto. Presentación', 'Estado']);
    await pa.evidencia(testInfo, 'presentaciones');
  });

  test('REG-NACHO-028 — "Obl. por Período" desde la primera presentación', async () => {
    await abrirVista('Ver Presentaciones');
    const fila = pa.main.locator('tbody tr').filter({ visible: true }).first();
    // Al 2026-12-22 el menú de la fila (presentación Vencida) abre vacío
    await menuDeFila(fila, 'Obl. por Período');
    expect(await pa.rutaActual()).toBe('/CuentaCorriente/ObligacionPorPeriodo');
  });
});
