// tests/regression/portal-contribuyente/REG_05_comprobantes.spec.js
// Regresión Portal Contribuyente — Comprobantes (planilla "Casos Regresión",
// pestaña Nacho, REGRESION-023; feature 05_vouchers del doc Gherkin).
// Relevado en QA_AV el 2026-12-22.
//
// Diferencias con la planilla (pantalla actual): el contribuyente también
// tiene el tipo "Liquidaciones"; DDJJ suma el filtro "Anual o Mensual"; la
// columna de DDJJ es "N° DDJJ"; Compensaciones no tiene "Impuesto" y suma
// "N° Comprobante" y "Bien Destino". Los combos de período renderizan de a 20
// opciones (lista virtualizada): el page object scrollea para leerlas todas.
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const TIPOS = {
  'DDJJ': { filtros: ['Estado', 'Impuesto', 'Anual o Mensual', 'Período Desde', 'Período Hasta'], columnas: ['Impuesto', 'N° Comprobante', 'N° DDJJ', 'Fecha de Operación', 'Período', 'Anticipo', 'Tipo de DDJJ', 'Estado', 'Ver'] },
  'Liquidaciones': { filtros: ['Impuesto', 'Período Desde', 'Período Hasta'], columnas: ['Impuesto', 'Transacción', 'Fecha de Operación', 'Identificador', 'Período', 'Cuota', 'Ver'] },
  'Pagos': { filtros: ['Impuesto', 'Período Desde', 'Período Hasta'], columnas: ['Impuesto', 'Nº Comprobante', 'Comprobante de Pago', 'Fecha de Pago', 'Concepto', 'Importe', 'Período', 'Anticipo / Cuota', 'Ver'] },
  'Compensaciones': { filtros: ['Impuesto', 'Fecha Op. Desde', 'Fecha Op. Hasta'], columnas: ['N° Comprobante', 'Fecha de Operación', 'Impuesto Origen', 'Impuesto Destino', 'Bien Destino', 'Importe Compensado', 'Período', 'Cuota', 'Ver'] },
  'Reimputaciones': { filtros: ['Impuesto', 'Fecha Op. Desde', 'Fecha Op. Hasta'], columnas: ['Impuesto', 'Fecha de Operación', 'Impuesto Origen', 'Impuesto Destino', 'Importe Reimputado', 'Período', 'Cuota', 'Ver'] },
  'Anulaciones': { filtros: ['Operación', 'Fecha Op. Desde', 'Fecha Op. Hasta'], columnas: ['N° de Comp.', 'Tipo de Operación', 'Fecha Operación', 'Impuesto', 'Identificador', 'Período', 'Cuota - Anticipo', 'Importe Anulado', 'Ver'] },
  'Movimientos': { filtros: ['Impuesto', 'Período Desde', 'Período Hasta'], columnas: ['Impuesto', 'N° Comprobante', 'F. Operación', 'Período', 'Ver'] },
  'Planes de facilidades': { filtros: ['Operación', 'Período Desde', 'Período Hasta'], columnas: ['Comprobante', 'Fecha', 'Transacción', 'Descargar'] },
  'Devoluciones': { filtros: ['Fecha Op. Desde', 'Fecha Op. Hasta'], columnas: ['Comprobante', 'Fecha', 'Transacción', 'Trámite', 'Devolución', 'Compensado', 'Ver'] },
};
const SIN_RESULTADOS = 'No hay Comprobantes para la búsqueda ingresada.';
const aNumero = p => { const [a, m] = p.split('/').map(x => Number(x.trim())); return a * 100 + m; };
const hoy = new Date();
const MES_ACTUAL = `${hoy.getFullYear()} / ${String(hoy.getMonth() + 1).padStart(2, '0')}`;

test.describe('Portal Contribuyente — Comprobantes (REG-NACHO-023)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
    page = await pc.login(CUITS_REGRESION.conDeudaVariosImpuestos);
    await pc.irPorMenu('Comprobantes');
  });

  /** Etiquetas de los combos visibles (sin el "*" de obligatorio ni el valor elegido). */
  async function combos() {
    return page.locator('main .v-select').evaluateAll(els => els.map(e => (e.querySelector('label')?.innerText || '').replace('*', '').trim()));
  }

  async function buscarTodoElRango(tipo) {
    await pc.elegir('Tipo de Comprobante', tipo);
    const desde = (await combos()).find(c => /Desde$/.test(c));
    await pc.elegir(desde, -1);                          // el más antiguo
    await pc.elegir(desde.replace('Desde', 'Hasta'), 0); // el más reciente
    await pc.main.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
  }

  test('REG-NACHO-023 — Pantalla de Comprobantes y tipos disponibles', async ({}, testInfo) => {
    expect(await pc.rutaActual()).toBe('/Comprobantes');
    await expect(pc.main.getByRole('listitem').filter({ hasText: 'Comprobantes' })).toBeVisible();
    await expect(pc.main.getByText('Seleccioná los Filtros para realizar la Consulta')).toBeVisible();
    expect(await pc.opcionesDe('Tipo de Comprobante')).toEqual(Object.keys(TIPOS));
    await pc.evidencia(testInfo, 'comprobantes');
  });

  for (const [tipo, { filtros }] of Object.entries(TIPOS)) {
    test(`REG-NACHO-023 — Filtros del tipo "${tipo}"`, async () => {
      await pc.elegir('Tipo de Comprobante', tipo);
      expect(await combos()).toEqual(['Tipo de Comprobante', ...filtros]);
      await expect(pc.main.getByRole('button', { name: 'Consultar' })).toBeDisabled();
    });
  }

  for (const { tipo, combo, opciones } of [
    { tipo: 'DDJJ', combo: 'Estado', opciones: ['Vigente', 'No Vigente', 'Rechazada', 'Todos'] },
    { tipo: 'Anulaciones', combo: 'Operación', opciones: ['Pagos', 'Compensaciones', 'Reimputaciones', 'Planes de facilidades', 'Devoluciones', 'Todos'] },
    { tipo: 'Planes de facilidades', combo: 'Operación', opciones: ['Todos', 'Acogimiento', 'Cancelación', 'Cancelación Anticipada', 'Pago de Cuota', 'Reactivación', 'Rehabilitación Cuota', 'Reversa Caducidad', 'Nulidad'] },
  ]) {
    test(`REG-NACHO-023 — Opciones fijas de "${combo}" para "${tipo}"`, async () => {
      await pc.elegir('Tipo de Comprobante', tipo);
      expect(await pc.opcionesDe(combo)).toEqual(opciones);
    });
  }

  test('REG-NACHO-023 — Rango de períodos desde 2020/12 hasta el mes actual y "Hasta" posterior a "Desde"', async () => {
    await pc.elegir('Tipo de Comprobante', 'Pagos');
    const desdes = await pc.opcionesDe('Período Desde');
    expect(desdes[desdes.length - 1], 'Primer período disponible').toBe('2020 / 12');
    expect(desdes[0], 'Último período disponible').toBe(MES_ACTUAL);
    const desde = await pc.elegir('Período Desde', 5);
    const hastas = await pc.opcionesDe('Período Hasta');
    expect(hastas.filter(h => aNumero(h) < aNumero(desde)), `Períodos "Hasta" anteriores a ${desde}`).toEqual([]);
  });

  test('REG-NACHO-023 — Búsqueda sin resultados muestra el aviso', async () => {
    // Reimputaciones de este contribuyente: no tiene en todo el rango (QA_AV, 2026-12-22)
    await buscarTodoElRango('Reimputaciones');
    await expect(pc.main.getByRole('alert').filter({ hasText: SIN_RESULTADOS })).toBeVisible();
  });

  for (const [tipo, { columnas }] of Object.entries(TIPOS)) {
    test(`REG-NACHO-023 — Resultados de "${tipo}": columnas y comprobante de la primera fila`, async ({}, testInfo) => {
      await buscarTodoElRango(tipo);
      const sinDatos = await pc.main.getByRole('alert').filter({ hasText: SIN_RESULTADOS }).isVisible();
      test.skip(sinDatos, `El contribuyente no tiene comprobantes de "${tipo}" en todo el rango (falta un CUIT con datos)`);

      await expect(pc.main.getByText('Tus Comprobantes')).toBeVisible();
      expect(await pc.textosVisibles(pc.main.locator('table thead th'))).toEqual(columnas);
      const ultima = pc.main.locator('table tbody tr').first().locator('td').last();
      const descarga = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
      const popup = page.context().waitForEvent('page', { timeout: 30000 }).catch(() => null);
      await ultima.locator('button, a, i').first().click();
      const resultado = await Promise.race([
        descarga.then(d => d && `descarga ${d.suggestedFilename()}`),
        popup.then(p => p && `pestaña ${p.url()}`),
        pc.main.getByRole('button', { name: 'Volver' }).waitFor({ timeout: 30000 }).then(() => 'visor').catch(() => null),
      ]);
      expect(resultado, 'El ícono de la última columna debe mostrar o descargar el comprobante').toBeTruthy();
      testInfo.annotations.push({ type: 'comprobante', description: `${tipo}: ${resultado}` });
      if (resultado === 'visor') await pc.verificarVisorComprobante();
    });
  }
});
