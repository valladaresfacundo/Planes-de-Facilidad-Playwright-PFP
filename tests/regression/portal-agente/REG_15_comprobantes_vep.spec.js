// tests/regression/portal-agente/REG_15_comprobantes_vep.spec.js
// Regresión Portal Agente — Documentos del contribuyente consultado:
// Comprobantes y VEP (planilla "Casos Regresión", pestaña Nacho, REGRESION-029
// y 030; feature 15_agent_vouchers_vep del doc Gherkin). Perfil AgenteRec.
// Relevado en QA_AV el 2026-12-22.
//
// Diferencias con la planilla: el Portal Contribuyente también tiene
// "Liquidaciones", así que las dos listas de tipos son iguales; en el Agente la
// columna se llama "Fecha Operación" (en el contribuyente, "Fecha de Operación").
// VEP: AR CAP SRL no tiene VEP en QA_AV; la tabla de resultados se verifica sólo
// con REG_CUIT_CON_VEP.
const { test, expect } = require('@playwright/test');
const { PortalAgenteConsultaPage } = require('../../../pages/PortalAgenteConsultaPage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const CUIT = CUITS_REGRESION.conDeudaVariosImpuestos;
// Los mismos tipos que el Portal Contribuyente (REG_05)
const TIPOS = ['DDJJ', 'Liquidaciones', 'Pagos', 'Compensaciones', 'Reimputaciones', 'Anulaciones', 'Movimientos', 'Planes de facilidades', 'Devoluciones'];
const NO_ABL_AUTOMOTOR = /Inmobiliario|ABL|Automotor/i;
const LIQUIDABLES = /Régimen Simplificado|Inmobiliario|ABL|Automotor/i;

test.describe('Portal Agente — Comprobantes y VEP (REG-NACHO-029 y 030)', () => {
  let pa;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pa = new PortalAgenteConsultaPage(inicial);
    page = await pa.login();
  });

  async function abrirVista(boton, cuit = CUIT) {
    await pa.consultarContribuyente(cuit);
    await pa.main.getByRole('button', { name: boton, exact: true }).click();
    await pa.esperarCarga();
  }
  const migas = () => pa.main.getByRole('list').first();

  async function buscarTodoElRango(tipo) {
    await pa.elegir('Tipo de Comprobante', tipo);
    const desde = (await pa.selectDe('Fecha Op. Desde').count()) ? 'Fecha Op. Desde' : 'Período Desde';
    await pa.elegir(desde, -1);
    await pa.elegir(desde.replace('Desde', 'Hasta'), 0);
    await pa.main.getByRole('button', { name: 'Consultar' }).click();
    await pa.esperarCarga();
  }

  // ---------------------------------------------------------------- 029
  test('REG-NACHO-029 — Comprobantes: los tipos del Portal Contribuyente (con "Liquidaciones")', async ({}, testInfo) => {
    await abrirVista('Comprobantes');
    await expect(migas()).toHaveText(/Consultar Contribuyente\s*\/\s*Comprobantes/);
    await expect(pa.main.getByRole('heading', { name: 'Seleccioná los filtros para realizar la consulta' })).toBeVisible();
    expect(await pa.opcionesDe('Tipo de Comprobante')).toEqual(TIPOS);
    await pa.evidencia(testInfo, 'comprobantes');
  });

  test('REG-NACHO-029 — DDJJ: el filtro Impuesto excluye Inmobiliario/ABL y Automotor', async () => {
    await abrirVista('Comprobantes');
    await pa.elegir('Tipo de Comprobante', 'DDJJ');
    const impuestos = (await pa.opcionesDe('Impuesto')).filter(i => i !== 'Todos');
    expect(impuestos.length, 'Impuestos con DDJJ').toBeGreaterThan(1);
    expect(impuestos.filter(i => NO_ABL_AUTOMOTOR.test(i)), 'Impuestos que no presentan DDJJ').toEqual([]);
  });

  test('REG-NACHO-029 — Liquidaciones: el filtro Impuesto sólo ofrece RS, Inmobiliario/ABL y Automotor', async () => {
    await abrirVista('Comprobantes');
    await pa.elegir('Tipo de Comprobante', 'Liquidaciones');
    const impuestos = (await pa.opcionesDe('Impuesto')).filter(i => i !== 'Todos');
    expect(impuestos.length, 'Impuestos liquidables').toBeGreaterThan(0);
    expect(impuestos.filter(i => !LIQUIDABLES.test(i)), 'Impuestos que no se liquidan').toEqual([]);
  });

  test('REG-NACHO-029 — Liquidaciones: columnas de resultados', async ({}, testInfo) => {
    await abrirVista('Comprobantes');
    await buscarTodoElRango('Liquidaciones');
    const tabla = pa.main.locator('table').filter({ visible: true }).first();
    await expect(tabla.locator('tbody tr').first()).toBeVisible();
    expect(await pa.textosVisibles(tabla.locator('thead th'))).toEqual(['Impuesto', 'Transacción', 'Fecha Operación', 'Identificador', 'Período', 'Cuota', 'Ver']);
    await pa.evidencia(testInfo, 'liquidaciones');
  });

  test('REG-NACHO-029 — Búsqueda sin resultados muestra el aviso', async () => {
    await abrirVista('Comprobantes');
    // Reimputaciones: AR CAP SRL no tiene en todo el rango (QA_AV, 2026-12-22)
    await buscarTodoElRango('Reimputaciones');
    await expect(pa.main.getByRole('alert').filter({ hasText: /No se encontraron datos para los filtros de búsqueda|No hay Comprobantes para la búsqueda/ })).toBeVisible();
  });

  // ---------------------------------------------------------------- 030
  test('REG-NACHO-030 — VEP: filtros obligatorios y opcionales', async ({}, testInfo) => {
    await abrirVista('VEP');
    await expect(migas()).toHaveText(/Consultar Contribuyente\s*\/\s*VEP/);
    for (const combo of ['Impuesto', 'Fecha Op. Desde', 'Fecha Op. Hasta']) await expect(pa.selectDe(combo), `${combo} obligatorio`).toContainText('*');
    for (const combo of ['Canal de Pago', 'Estado']) await expect(pa.selectDe(combo), `${combo} opcional`).not.toContainText('*');
    expect(await pa.opcionesDe('Canal de Pago')).toEqual(expect.arrayContaining(['Red Link', 'Banelco', 'Interbanking']));
    expect(await pa.opcionesDe('Estado')).toEqual(expect.arrayContaining(['Acreditado', 'Expirado', 'Generado']));
    await pa.elegir('Impuesto', 'Todos');
    await pa.elegir('Fecha Op. Desde', -1);
    await pa.elegir('Fecha Op. Hasta', 0);
    await expect(pa.main.getByRole('button', { name: 'Consultar' })).toBeEnabled();
    await pa.evidencia(testInfo, 'vep-filtros');
  });

  test('REG-NACHO-030 — VEP: resultados y aviso de acreditación', async ({}, testInfo) => {
    test.skip(!CUITS_REGRESION.conVep, 'Falta un CUIT con VEP generados (REG_CUIT_CON_VEP): AR CAP SRL no tiene en QA_AV');
    await abrirVista('VEP', CUITS_REGRESION.conVep);
    await pa.elegir('Impuesto', 'Todos');
    await pa.elegir('Fecha Op. Desde', -1);
    await pa.elegir('Fecha Op. Hasta', 0);
    await pa.main.getByRole('button', { name: 'Consultar' }).click();
    await pa.esperarCarga();
    await expect(pa.main.getByText(/Los VEP generados tienen un plazo de acreditación aproximado de 72 horas hábiles/)).toBeVisible();
    const tabla = pa.main.locator('table').filter({ visible: true }).first();
    expect(await pa.textosVisibles(tabla.locator('thead th'))).toEqual(['N° VEP', 'Fecha de operación', 'Canal de Pago', 'Impuesto', 'Período', 'Fecha Expiración VEP', 'Estado', 'Importe', 'Comprobante de Pago']);
    await pa.evidencia(testInfo, 'vep-resultados');
  });

  test('REG-NACHO-030 — VEP sin datos muestra el aviso', async () => {
    // AR CAP SRL no tiene VEP en QA_AV (2026-12-22)
    await abrirVista('VEP');
    await pa.elegir('Impuesto', 'Todos');
    await pa.elegir('Fecha Op. Desde', -1);
    await pa.elegir('Fecha Op. Hasta', 0);
    await pa.main.getByRole('button', { name: 'Consultar' }).click();
    await pa.esperarCarga();
    await expect(pa.main.getByRole('alert').filter({ hasText: 'No se encontraron datos para los filtros de búsqueda seleccionados' })).toBeVisible();
  });
});
