// tests/regression/portal-contribuyente/REG_08_devolucion_saf.spec.js
// Regresión Portal Contribuyente — Operaciones > Devolución SAF (planilla
// "Casos Regresión", pestaña Jhorman, REG-JH-020 a 036; feature 08_saf_refund
// del doc Gherkin). Relevado en QA_AV el 2026-12-22.
//
// Sólo lectura hasta "03 Confirmación": NO acepta las declaraciones ni
// confirma. JH-033 a 036 generan el trámite de devolución y quedan en skip
// salvo REG_SAF_CONFIRMAR=1.
//
// Datos: falta un CUIT habilitado (REG_CUIT_CON_DEVOLUCION_SAF): saldo a favor
// de IIBB, sin planes vigentes y sin crédito Microcentro. Validaciones vistas:
// - sin saldo: "No registra saldo a favor disponible para devolver."
// - AR CAP SRL: "No puede solicitar devolución de saldo a favor mientras tenga
//   crédito microcentro otorgado."
// - 20938942855 (saldo $ 127.946, 27 planes VIGENTES en Mongo): "Existen
//   Planes de pago vigentes para la persona ... Nro de solicitud: ...".
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const HABILITADO = CUITS_REGRESION.conDevolucionSaf;
const CBU_VALIDO = process.env.REG_CBU_VALIDO || '0110599520000001234567';
const PASOS = ['Detalle de saldo', 'Ingreso CBU', 'Confirmación', 'Resultado'];

test.describe('Portal Contribuyente — Devolución SAF (REG-JH-020 a 036)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
  });

  const texto = async () => (await pc.main.innerText()).replace(/\s+/g, ' ');
  const dialogo = () => page.getByRole('dialog').filter({ hasText: 'Validación de datos' }).filter({ visible: true }).last();
  const continuar = () => pc.main.getByRole('button', { name: 'Continuar' });
  const campoCbu = () => pc.main.getByRole('textbox', { name: /CBU/ }).first();

  /**
   * Entra por el menú sin esperarCarga: con la validación previa la pantalla deja la
   * carga a medias detrás del aviso. Espera el aviso, la tabla de saldos o la vuelta a Inicio.
   */
  async function abrir(cuit) {
    page = await pc.login(cuit);
    const nav = page.getByRole('navigation');
    await nav.getByRole('button', { name: 'Operaciones', exact: true }).click();
    await nav.getByRole('link', { name: 'Devolución SAF', exact: true }).click();
    await expect.poll(async () => (await dialogo().isVisible())
      || (await pc.main.getByText('Obligaciones con Saldo a Favor de Ingresos Brutos').isVisible() && !(await pc.main.locator('.v-skeleton-loader--is-loading').filter({ visible: true }).count()))
      || /^\/inicio$/i.test(await pc.rutaActual()), { timeout: 60000 }).toBe(true);
    await page.waitForTimeout(1500); // el aviso puede aparecer después de la tabla
  }

  async function aIngresoCbu() {
    await abrir(HABILITADO);
    await continuar().click();
    await pc.esperarCarga();
    await expect(campoCbu()).toBeVisible();
  }

  async function aConfirmacion() {
    await aIngresoCbu();
    await campoCbu().fill(CBU_VALIDO);
    await campoCbu().press('Tab');
    await continuar().click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Confirmar Solicitud')).toBeVisible();
  }

  // ---------------------------------------------------------------- 020 a 022: acceso y validaciones previas
  test('REG-JH-020 — "Devolución SAF" está en el menú "Operaciones"', async () => {
    page = await pc.login(CUITS_REGRESION.conSaldoAFavor);
    const nav = page.getByRole('navigation');
    await nav.getByRole('button', { name: 'Operaciones', exact: true }).click();
    await expect(nav.getByRole('link', { name: 'Devolución SAF', exact: true })).toBeVisible();
  });

  for (const { caso, cuit, motivo } of [
    { caso: 'sin saldo a favor', cuit: CUITS_REGRESION.sinSaldoAFavor, motivo: 'No registra saldo a favor disponible para devolver.' },
    { caso: 'con crédito Microcentro', cuit: CUITS_REGRESION.conCreditoMicrocentro, motivo: 'No puede solicitar devolución de saldo a favor mientras tenga crédito microcentro otorgado.' },
  ]) {
    test(`REG-JH-022 — Contribuyente ${caso}: la validación previa bloquea la devolución`, async ({}, testInfo) => {
      test.skip(!cuit, `Falta CUIT ${caso}`);
      await abrir(cuit);
      await expect(dialogo()).toBeVisible();
      await expect(dialogo().getByRole('alert')).toHaveText('No es posible realizar la devolución');
      await expect(dialogo()).toContainText(motivo);
      await expect(continuar()).toBeDisabled();
      await pc.evidencia(testInfo, `saf-bloqueo-${caso}`);
      await dialogo().getByRole('link', { name: 'Confirmar' }).click();
      await expect.poll(() => pc.rutaActual()).toMatch(/^\/inicio$/i);
    });
  }

  test('REG-JH-022 — Contribuyente con planes vigentes: la validación previa bloquea la devolución', async ({}, testInfo) => {
    const cuit = CUITS_REGRESION.safConPlanesVigentes;
    test.skip(!cuit, 'Falta CUIT con saldo a favor y planes vigentes');
    await abrir(cuit);
    await pc.evidencia(testInfo, 'saf-con-planes');
    await expect(dialogo(), 'Aviso "No es posible realizar la devolución" con el motivo').toBeVisible();
    const motivo = (await dialogo().innerText()).replace(/\s+/g, ' ');
    testInfo.annotations.push({ type: 'motivo', description: motivo });
    await expect(dialogo().getByRole('alert')).toHaveText('No es posible realizar la devolución');
    expect(motivo).toMatch(/Existen Planes de pago vigentes para la persona [\d.]+\. Plan de pagos Nro de solicitud: [\d.]+/);
  });

  // ---------------------------------------------------------------- 021, 023 a 026: detalle de saldo
  test('REG-JH-021 / 023 a 025 — "01 Detalle de saldo": saldos a favor, deudas y totales', async ({}, testInfo) => {
    test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
    await abrir(HABILITADO);
    await expect(dialogo()).toBeHidden();
    expect(await pc.rutaActual()).toBe('/Operaciones/DevolucionSAF');
    await expect(pc.main.getByRole('list').first()).toHaveText(/Operaciones\s*\/\s*Devolución SAF/);
    const t = await texto();
    PASOS.forEach((paso, i) => expect(t, `Paso ${i + 1}`).toContain(`${i + 1} ${paso}`));
    const tablas = pc.main.locator('table').filter({ visible: true });
    await expect(pc.main.getByText('Obligaciones con Saldo a Favor de Ingresos Brutos')).toBeVisible();
    expect(await pc.textosVisibles(tablas.nth(0).locator('thead th'))).toEqual(['IMPUESTO', 'ORIGEN', 'PERÍODO', 'SALDO']);
    expect(t).toMatch(/Total \$ [\d.]+,\d{2}/);
    await expect(pc.main.getByText('Obligaciones con Deuda de Ingresos Brutos')).toBeVisible();
    const sinDeuda = await pc.main.getByText('No posee Deudas').isVisible();
    if (!sinDeuda) expect(await pc.textosVisibles(tablas.nth(1).locator('thead th'))).toEqual(['IMPUESTO', 'ORIGEN', 'PERÍODO', 'VENCIMIENTO', 'CAPITAL']);
    testInfo.annotations.push({ type: 'deudas', description: sinDeuda ? 'No posee Deudas' : 'con deudas' });
    await expect(continuar()).toBeEnabled();
    await expect(pc.main.getByRole('link', { name: 'Ir a Inicio' })).toBeVisible();
    await pc.evidencia(testInfo, 'saf-detalle');
  });

  test('REG-JH-026 — "Ir a Inicio" desde el detalle de saldo', async () => {
    test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
    await abrir(HABILITADO);
    await pc.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(() => pc.rutaActual()).toMatch(/^\/inicio$/i);
  });

  // ---------------------------------------------------------------- 027 a 029: CBU
  test('REG-JH-027 / 028 — "02 Ingreso CBU": formulario, contador 22/22 y datos del titular', async ({}, testInfo) => {
    test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
    await aIngresoCbu();
    await expect(pc.main.getByText('Ingresá los datos de tu cuenta y CBU')).toBeVisible();
    await campoCbu().fill(CBU_VALIDO);
    await campoCbu().press('Tab');
    await expect(pc.main.getByText('22 / 22')).toBeVisible();
    await expect(pc.main.getByRole('textbox', { name: /Titular de Cuenta/ })).not.toHaveValue('');
    await expect(pc.main.getByRole('textbox', { name: /^CUIT/ })).toHaveValue(new RegExp(HABILITADO.replace(/^(\d{2})(\d{8})(\d)$/, '$1-?$2-?$3')));
    for (const b of ['Volver', 'Continuar']) await expect(pc.main.getByRole('button', { name: b })).toBeVisible();
    await expect(continuar()).toBeEnabled();
    await pc.evidencia(testInfo, 'saf-cbu');
  });

  for (const cbu of ['123', 'ABCDEFGHIJKLMNOPQRSTUV']) {
    test(`REG-JH-028 — CBU inválido "${cbu}" no deja continuar`, async () => {
      test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
      await aIngresoCbu();
      await campoCbu().fill(cbu);
      await campoCbu().press('Tab');
      await expect(continuar()).toBeDisabled();
    });
  }

  test('REG-JH-029 — "Volver" desde el CBU vuelve al detalle de saldo', async () => {
    test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
    await aIngresoCbu();
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Obligaciones con Saldo a Favor de Ingresos Brutos')).toBeVisible();
  });

  // ---------------------------------------------------------------- 030 a 032: confirmación
  test('REG-JH-030 / 031 — "03 Confirmación": secciones y declaraciones', async ({}, testInfo) => {
    test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
    await aConfirmacion();
    const t = await texto();
    for (const seccion of ['DEVOLUCIÓN SAF', 'DESTINO', 'DETALLE', 'COMPENSACIONES']) expect(t, seccion).toContain(seccion);
    for (const dato of ['Fecha', 'Hora', 'N° Transacción', 'Impuesto', 'Concepto', 'Período', 'Titular de cuenta', 'Saldo a favor total', 'Saldo Deudor total', 'Total a devolver', 'Total compensado']) expect(t, dato).toContain(dato);
    expect(t).toContain(CBU_VALIDO);
    expect(t).toContain('Devolución SAF');
    await expect(pc.main.getByRole('button', { name: 'Confirmar' }), 'Confirmar deshabilitado sin aceptar las declaraciones').toBeDisabled();
    await pc.evidencia(testInfo, 'saf-confirmacion');
  });

  test('REG-JH-032 — "Volver" desde la Confirmación vuelve al CBU', async () => {
    test.skip(!HABILITADO, 'Falta un CUIT habilitado para Devolución SAF (REG_CUIT_CON_DEVOLUCION_SAF)');
    await aConfirmacion();
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await pc.esperarCarga();
    await expect(campoCbu()).toBeVisible();
  });

  // ---------------------------------------------------------------- 033 a 036: confirmar (genera trámite)
  test('REG-JH-033 a 036 — Confirmar la devolución, comprobante e "Ir a Inicio"', async ({}, testInfo) => {
    test.skip(!HABILITADO || process.env.REG_SAF_CONFIRMAR !== '1', 'Genera un trámite de devolución: correr con REG_SAF_CONFIRMAR=1 y un CUIT habilitado');
    await aConfirmacion();
    for (const check of await pc.main.getByRole('checkbox').all()) await check.check({ force: true });
    await pc.main.getByRole('button', { name: 'Confirmar' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('¡Perfecto!')).toBeVisible();
    await expect(pc.main.getByText(/La devolución SAF se realizó con éxito/)).toBeVisible();
    const t = await texto();
    for (const dato of ['N° transacción', 'Fecha de generación', 'Titular de cuenta', 'CBU', 'N° Trámite', 'Importe compensado', 'Fecha de pago aproximada', 'Saldo a devolver']) expect(t, dato).toContain(dato);
    const descarga = page.waitForEvent('download', { timeout: 60000 });
    await pc.main.getByRole('button', { name: 'Descargar' }).click();
    expect((await descarga).suggestedFilename()).toMatch(/\.pdf$/i);
    await pc.evidencia(testInfo, 'saf-resultado');
    await pc.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(() => pc.rutaActual()).toMatch(/^\/inicio$/i);
  });
});
