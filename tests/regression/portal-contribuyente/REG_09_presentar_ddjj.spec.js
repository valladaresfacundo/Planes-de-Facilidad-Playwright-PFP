// tests/regression/portal-contribuyente/REG_09_presentar_ddjj.spec.js
// Regresión Portal Contribuyente — Operaciones > Presentar DDJJ (planilla
// "Casos Regresión", pestaña Nacho, REGRESION-031 a 036; feature
// 09_file_tax_return del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// CUITs de la planilla: 30-65511651-2 (EDESUR, al día, Compañías Eléctricas)
// y 20-93894285-5 (con faltas mensuales). Ningún test presenta ni guarda una
// DJ: sólo abren el formulario.
//
// Diferencias con la planilla (pantalla actual): la entrada de Compañías
// Eléctricas es "Presentar DJ Mensual Compañías Eléctricas"; en RECTIFICAR el
// botón es "Rectificar DJ"; "Período Fiscal" de NUEVA DJ deshabilita los
// períodos ya presentados.
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const ELECTRICAS = 'Presentar DJ Mensual Compañías Eléctricas';

test.describe('Portal Contribuyente — Presentar DDJJ (REG-NACHO-031 a 036)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => { pc = new PortalContribuyentePage(inicial); });

  async function entrar(cuit) {
    page = await pc.login(cuit);
    await pc.irPorMenu('Operaciones > Presentar DDJJ');
    await expect(pc.main.getByText('Nueva Presentación de DDJJ')).toBeVisible({ timeout: 60000 });
  }

  /** Cambia de solapa y espera el fin de la transición (mientras dura, los dos combos son visibles). */
  async function cambiarSolapa(tab) {
    const pestaña = page.getByRole('tab', { name: tab });
    if ((await pestaña.getAttribute('aria-selected')) === 'true') return; // re-clickear la activa re-monta el formulario
    await pestaña.click();
    await expect(pestaña).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.v-window__container--is-active')).toHaveCount(0);
    await page.waitForTimeout(500);
  }

  const entradasPresentar = () => pc.main.getByText(/^\s*Presentar /).filter({ visible: true });

  async function tablaDetalle() {
    await pc.elegir('Impuesto', 0);
    await expect(pc.main.locator('tbody tr').filter({ visible: true }).first()).toBeVisible();
  }

  test('REG-NACHO-031 — Pantalla: título, dos columnas e "Ir a Inicio"', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.ddjjConFaltas);
    expect(await pc.rutaActual()).toBe('/Operaciones/PresentarDDJJ');
    await expect(pc.main.getByRole('listitem').filter({ hasText: 'Operaciones' })).toBeVisible();
    await expect(pc.main.getByRole('listitem').filter({ hasText: 'Presentar DDJJ' })).toBeVisible();
    await expect(pc.main.getByText('Detalle de Presentaciones de DDJJ')).toBeVisible();
    await pc.evidencia(testInfo, 'presentar-ddjj');
    await pc.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(async () => (await pc.rutaActual()).toLowerCase()).toBe('/inicio');
  });

  test('REG-NACHO-031 — El breadcrumb "Presentar DDJJ" apunta a /Operaciones/PresentarDDJJ', async () => {
    // Relevado 2026-12-22: el href es "/Operaciones%20/%20PresentarDDJJ" (ruta inexistente)
    await entrar(CUITS_REGRESION.ddjjConFaltas);
    await expect(pc.main.getByRole('listitem').getByRole('link', { name: 'Presentar DDJJ' })).toHaveAttribute('href', '/Operaciones/PresentarDDJJ');
  });

  for (const { situacion, clave, titulo, texto } of [
    { situacion: 'al día', clave: 'ddjjAlDia', titulo: /Presentaciones al día/, texto: 'Realice las proximas presentaciones para evitar caer en incumplimiento' },
    { situacion: 'con faltas mensuales', clave: 'ddjjConFaltas', titulo: /\d+\s*Faltas Mensuales/, texto: 'Realizá las Presentaciones Faltantes para evitar incurrir en Incumplimiento' },
  ]) {
    test(`REG-NACHO-032/033 — Tarjeta de estado para un contribuyente ${situacion}`, async () => {
      await entrar(CUITS_REGRESION[clave]);
      const cuerpo = (await pc.main.innerText()).replace(/\s+/g, ' ');
      expect(cuerpo).toMatch(titulo);
      await expect(pc.main.getByText(texto)).toBeVisible();
      expect(await entradasPresentar().count(), 'Una entrada "Presentar ..." por impuesto que admite DJ').toBeGreaterThan(0);
    });
  }

  test('REG-NACHO-033 — "Faltas Mensuales" coincide con las presentaciones vencidas', async () => {
    await entrar(CUITS_REGRESION.ddjjConFaltas);
    const faltas = Number((await pc.main.innerText()).match(/(\d+)\s*Faltas Mensuales/)[1]);
    await tablaDetalle();
    const vencidas = await pc.main.locator('tbody tr').filter({ visible: true }).filter({ hasText: 'Vencida' }).count();
    expect(vencidas, 'Filas "Vencida" del único impuesto con DJ mensual').toBe(faltas);
  });

  test('REG-NACHO-034 — Detalle de presentaciones: filtros, columnas y colores de estado', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.ddjjConFaltas);
    await expect(pc.selectDe('Año Fiscal')).toContainText('Todos');
    await expect(pc.selectDe('Impuesto')).toContainText('*');
    await tablaDetalle();
    expect(await pc.textosVisibles(pc.main.locator('thead th'))).toEqual(['Impuesto', 'Régimen', 'Origen de presentación', 'Período', 'Vencimiento Presentación', 'Estado']);
    const colores = { Presentada: 'verde', Vencida: 'rojo', '-': 'negro' };
    for (const [estado, color] of Object.entries(colores)) {
      const celda = pc.main.locator('tbody tr').filter({ visible: true }).locator('td:nth-child(6) span').filter({ hasText: new RegExp(`^\\s*${estado}\\s*$`) }).first();
      if (!(await celda.count())) continue;
      expect(await pc.color(celda), `Estado "${estado}"`).toBe(color);
    }
    await pc.evidencia(testInfo, 'detalle-presentaciones');
  });

  test('REG-NACHO-034 — "Obl. por Período" sólo para filas "Presentada" y abre la obligación de la fila', async () => {
    await entrar(CUITS_REGRESION.ddjjConFaltas);
    await tablaDetalle();
    const filas = pc.main.locator('tbody tr').filter({ visible: true });

    const vencida = filas.filter({ hasText: 'Vencida' }).first();
    await vencida.locator('td').last().getByRole('button').click();
    const itemVencida = page.getByRole('menuitem').filter({ hasText: 'Obl. por Período' });
    if (await itemVencida.count()) await expect(itemVencida, 'En una fila "Vencida" no debe estar habilitado').toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');

    const presentada = filas.filter({ hasText: 'Presentada' }).first();
    const periodo = (await presentada.locator('td').nth(3).innerText()).trim(); // "2026/02"
    await presentada.locator('td').last().getByRole('button').click();
    await page.getByRole('menuitem').filter({ hasText: 'Obl. por Período' }).click();
    await expect.poll(() => pc.rutaActual()).toBe('/CuentaCorriente/ObligacionPorPeriodo');
    const params = new URL(page.url()).searchParams;
    expect(params.get('periodo')).toBe(periodo.replace('/', '') + '00');
    expect(params.get('cuota')).toBeTruthy();
    expect(params.get('impuesto')).toBeTruthy();
    await pc.esperarCarga();
    await pc.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(async () => (await pc.rutaActual()).toLowerCase()).toBe('/inicio');
  });

  test('REG-NACHO-035 — Los impuestos distintos de Compañías Eléctricas se presentan en Clave Ciudad', async () => {
    await entrar(CUITS_REGRESION.ddjjConFaltas);
    const popup = page.context().waitForEvent('page', { timeout: 30000 });
    await pc.main.getByText('Presentar Sellos AR Escribanos CABA').click();
    const claveCiudad = await popup;
    expect(claveCiudad.url()).toMatch(/^https:\/\/claveciudad\.agip\.gob\.ar\//);
    await claveCiudad.close();
  });

  test('REG-NACHO-036 — Compañías Eléctricas: formulario con solapas NUEVA DJ y RECTIFICAR', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.ddjjAlDia);
    await pc.main.getByText(ELECTRICAS).click();
    await pc.esperarCarga();
    expect(await pc.rutaActual()).toBe('/Operaciones/PresentarDDJJ/CompaniasElectricas');
    await expect(pc.main.getByText('Compañías Eléctricas/Presentar DJ')).toBeVisible();
    for (const tab of ['NUEVA DJ', 'RECTIFICAR']) await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    await pc.evidencia(testInfo, 'companias-electricas');
  });

  for (const { tab, seccion } of [{ tab: 'NUEVA DJ', seccion: 'Original' }, { tab: 'RECTIFICAR', seccion: 'Rectificativa' }]) {
    test(`REG-NACHO-036 — Solapa "${tab}": cabecera "${seccion}" y elección de período`, async () => {
      await entrar(CUITS_REGRESION.ddjjAlDia);
      await pc.main.getByText(ELECTRICAS).click();
      await pc.esperarCarga();
      await cambiarSolapa(tab);
      const solapa = page.locator('.v-window-item--active');
      await expect(solapa.getByText(seccion, { exact: true })).toBeVisible();
      for (const dato of ['Nº CUIT:', 'Razón Social:', 'Domicilio Fiscal:', 'Puerta:']) await expect(solapa.getByText(dato).first(), dato).toBeVisible();
      const consultar = solapa.getByRole('button', { name: 'Consultar' });
      await expect(consultar).toBeDisabled();
      await pc.elegir('Período Fiscal', 0);
      await expect(solapa.filter({ visible: true }).first()).toContainText(/Fecha de Vencimiento:\s*\d{2}\/\d{2}\/\d{4}/);
      await expect(consultar).toBeEnabled();
    });
  }

  // Fila del rubro N: el h4 "N. ..." y su campo comparten el div.row más cercano
  const rubro = (solapa, n) => solapa.locator('h4.rubro', { hasText: new RegExp(`^\\s*${n}\\. `) }).locator('xpath=ancestor::div[contains(@class,"row")][1]');

  test('REG-NACHO-036 — NUEVA DJ: formulario vacío con sus validaciones', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.ddjjAlDia);
    await pc.main.getByText(ELECTRICAS).click();
    await pc.esperarCarga();
    const solapa = page.locator('.v-window-item--active');
    await pc.elegir('Período Fiscal', 0); // primer período sin presentar
    await solapa.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await expect(solapa.getByText('DECLARACIÓN JURADA MENSUAL')).toBeVisible();
    await expect(solapa.getByText('CONTRIBUCIÓN ÚNICA SOBRE LAS COMPAÑÍAS DE ELECTRICIDAD')).toBeVisible();
    for (const n of [1, 2, 3, 5]) await expect(rubro(solapa, n), `Rubro ${n}`).toContainText('Valor no puede ser menor o igual a 0.');
    for (const n of [4, 8]) {
      await expect(rubro(solapa, n).locator('input'), `Rubro ${n} deshabilitado`).toBeDisabled();
      await expect(rubro(solapa, n).locator('.v-text-field__prefix')).toHaveText(/\$\s?0,00/);
    }
    const total = solapa.locator('h5.rubro', { hasText: 'TOTAL A PAGAR' }).locator('xpath=ancestor::div[contains(@class,"row")][1]');
    await expect(total.locator('input')).toBeDisabled();
    await expect(total.locator('.v-text-field__prefix')).toHaveText(/\$\s?0,00/);
    await expect(solapa.getByText('Debe adjuntar un archivo')).toBeVisible();
    await expect(solapa.getByRole('button', { name: 'Eliminar Borrador' })).toBeDisabled();
    await expect(solapa.getByRole('button', { name: 'Guardar Borrador' })).toBeEnabled();
    await expect(solapa.getByRole('button', { name: 'Presentar DJ' })).toBeDisabled();
    await pc.evidencia(testInfo, 'nueva-dj');
  });

  test('REG-NACHO-036 — Los rubros 9 y 10 no muestran el texto de relleno "$ xxxxxxxxxxxxx"', async () => {
    // Relevado 2026-12-22: "9. Gravamen del Período" y "10. Menos: Importe total
    // facturado al G.C.B.A" muestran "$ xxxxxxxxxxxxx" en el formulario.
    await entrar(CUITS_REGRESION.ddjjAlDia);
    await pc.main.getByText(ELECTRICAS).click();
    await pc.esperarCarga();
    const solapa = page.locator('.v-window-item--active');
    await pc.elegir('Período Fiscal', 0);
    await solapa.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await expect(solapa.getByText('DECLARACIÓN JURADA MENSUAL')).toBeVisible();
    await expect(solapa.getByText(/x{5,}/)).toHaveCount(0);
  });

  test('REG-NACHO-036 — RECTIFICAR: formulario precargado con la DJ que se rectifica', async ({}, testInfo) => {
    await entrar(CUITS_REGRESION.ddjjAlDia);
    await pc.main.getByText(ELECTRICAS).click();
    await pc.esperarCarga();
    await cambiarSolapa('RECTIFICAR');
    const solapa = page.locator('.v-window-item--active');
    await pc.elegir('Período Fiscal', 0);
    await solapa.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await expect(solapa.getByText('DECLARACIÓN JURADA MENSUAL')).toBeVisible();
    // Rubro 4 (calculado) trae el valor de la DJ original
    await expect(rubro(solapa, 4).locator('.v-text-field__prefix')).not.toHaveText(/^\s*\$\s?0,00\s*$/);
    await expect(solapa.getByText('Debe adjuntar un archivo')).toBeVisible();
    await expect(solapa.getByRole('button', { name: /^(Presentar|Rectificar) DJ$/ })).toBeDisabled();
    await pc.evidencia(testInfo, 'rectificar-dj');
  });
});
