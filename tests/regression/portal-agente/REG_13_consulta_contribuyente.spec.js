// tests/regression/portal-agente/REG_13_consulta_contribuyente.spec.js
// Regresión Portal Agente — Consultas > Contribuyentes (planilla "Casos
// Regresión", pestaña Nacho, REGRESION-024; feature 13_agent_taxpayer_search
// del doc Gherkin). Perfil AgenteRec. Relevado en QA_AV el 2026-12-22.
//
// Datos: el CUIT 20000000001 de la planilla ya existe en el padrón de QA
// ("PRUEBA DE SISTEMAS"); para "no está en el padrón" se usa 20999999809
// (dígito verificador válido), que responde "no es administrado por la Cuenta
// Corriente Tributaria" en vez de "no es válido".
const { test, expect } = require('@playwright/test');
const { PortalAgenteConsultaPage } = require('../../../pages/PortalAgenteConsultaPage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');
const { importe } = require('../../../pages/PortalContribuyentePage');

const CUIT = CUITS_REGRESION.conDeudaVariosImpuestos;
// AR CAP SRL no tiene domicilio fiscal cargado (la solapa queda vacía, sin aviso):
// las etiquetas del domicilio se verifican con un CUIT que sí lo tiene.
const CUIT_CON_DOMICILIO = CUITS_REGRESION.sinSaldoAFavor;

test.describe('Portal Agente — Consultar Contribuyente (REG-NACHO-024)', () => {
  let pa;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pa = new PortalAgenteConsultaPage(inicial);
    page = await pa.login();
  });

  const consultar = () => pa.main.getByRole('button', { name: 'Consultar' });

  test('REG-NACHO-024 — Pantalla de búsqueda e "Ir a Inicio"', async ({}, testInfo) => {
    await pa.irPorMenu('Consultas > Contribuyentes');
    expect(await pa.rutaActual()).toBe('/Contribuyentes');
    await expect(pa.main.getByRole('listitem').filter({ hasText: 'Consultar Contribuyente' })).toBeVisible();
    await expect(pa.campoCuit()).toBeVisible();
    await expect(pa.main.getByRole('combobox')).toContainText('Razón social');
    await expect(consultar()).toBeDisabled();
    await pa.evidencia(testInfo, 'consultar-contribuyente');
    await pa.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(() => pa.rutaActual()).toBe('/Inicio');
  });

  test('REG-NACHO-024 — "Razón social" sin CUIT sólo ofrece "Sin resultados"', async () => {
    await pa.irPorMenu('Consultas > Contribuyentes');
    await pa.main.getByRole('combobox').click();
    const menu = page.locator('.v-menu__content.menuable__content__active');
    await expect(menu).toHaveText(/^\s*Sin resultados\s*$/);
    await pa.cerrarMenu(menu);
    await expect(consultar()).toBeDisabled();
  });

  for (const { entrada, queda, habilitado } of [
    { entrada: 'a', queda: '', habilitado: false },
    { entrada: '20ab123', queda: '20123', habilitado: true },
  ]) {
    test(`REG-NACHO-024 — El CUIT descarta las letras al salir del campo ("${entrada}")`, async () => {
      await pa.irPorMenu('Consultas > Contribuyentes');
      await pa.campoCuit().pressSequentially(entrada);
      await expect(consultar()).toBeEnabled();
      await pa.campoCuit().press('Tab');
      await expect(pa.campoCuit()).toHaveValue(queda);
      if (habilitado) await expect(consultar()).toBeEnabled();
      else await expect(consultar()).toBeDisabled();
    });
  }

  // "No válido" es un aviso naranja (warning); "no administrado" sale en rojo (error).
  for (const { caso, cuit, mensaje, color, borde: esperado } of [
    { caso: 'un solo dígito', cuit: '2', mensaje: 'El CUIT ingresado no es válido.', color: 'naranja', borde: 'rgb(251, 140, 0)' },
    { caso: 'fuera de la Cuenta Corriente Tributaria', cuit: '20999999809', mensaje: 'El CUIT ingresado no es administrado por la Cuenta Corriente Tributaria.', color: 'rojo', borde: 'rgb(201, 59, 59)' },
  ]) {
    test(`REG-NACHO-024 — CUIT inválido (${caso}) muestra el aviso con borde ${color}`, async () => {
      await pa.irPorMenu('Consultas > Contribuyentes');
      await pa.campoCuit().pressSequentially(cuit);
      await pa.campoCuit().press('Tab');
      await consultar().click();
      await pa.esperarCarga();
      const aviso = pa.main.locator('.v-alert').filter({ hasText: mensaje });
      await expect(aviso).toBeVisible();
      const borde = await aviso.evaluate(el => getComputedStyle(el).borderTopColor);
      expect(borde, `Borde ${color}`).toBe(esperado);
    });
  }

  test('REG-NACHO-024 — CUIT válido: impuestos con saldos, accesos, datos y documentos', async ({}, testInfo) => {
    await pa.consultarContribuyente(CUIT);
    const impuestos = page.getByRole('tablist').first().getByRole('tab');
    expect(await impuestos.count(), 'Una solapa por impuesto').toBeGreaterThan(1);
    const deudor = pa.main.locator('.monto-saldo-deudor').filter({ visible: true });
    const favor = pa.main.locator('.card-saldo-favor').filter({ visible: true }).locator('[class*=monto]');
    await expect(pa.main.locator('.titulo-saldo-deudor').filter({ visible: true })).toHaveText('Saldo Deudor');
    await expect(pa.main.locator('.titulo-saldo-favor').filter({ visible: true })).toHaveText('Saldo a Favor');
    expect(await pa.color(deudor), 'Saldo Deudor en rojo').toBe('rojo');
    // Verde sólo con saldo; en $ 0,00 el portal lo pinta en negro (AR CAP SRL tiene 0 en la primera solapa)
    expect(await pa.color(favor), 'Color del Saldo a Favor').toBe(importe(await favor.innerText()) > 0 ? 'verde' : 'negro');
    for (const acceso of ['Detalle de Deuda', 'Obligación por Período', 'Cuenta Contable', 'Ver Presentaciones', 'Planes de Facilidades']) {
      await expect(pa.main.getByRole('button', { name: acceso, exact: true }), acceso).toBeVisible();
    }
    for (const tab of ['Datos del contribuyente', 'Marca', 'Domicilio fiscal']) await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    for (const doc of ['Comprobantes', 'VEP']) await expect(pa.main.getByRole('button', { name: doc, exact: true })).toBeVisible();
    await pa.evidencia(testInfo, 'contribuyente');
  });

  const SOLAPAS = {
    'Datos del contribuyente': ['Razón social', 'Tipo y nro. de documento', 'Fecha de nacimiento', 'Nacionalidad', 'Sexo', 'Fecha de fallecimiento'],
    'Marca': ['Domicilio Fiscal Electrónico', 'Adherido a mail de cortesía', 'Registro Domicilio de Explotación', 'Fecha última DDJJ', 'Agente ARCIBA-Percepción/Retención', 'Estado del contribuyente', 'Fecha de último estado', 'Tipo Contribuyente'],
    'Domicilio fiscal': ['Calle', 'Nro. de puerta', 'Puerta Alfa', 'Codigo postal', 'Piso', 'Departamento', 'Oficina', 'Torre', 'Localidad', 'Provincia', 'Monoblock', 'Nudo', 'Tira', 'Escalera'],
  };
  for (const [solapa, etiquetas] of Object.entries(SOLAPAS)) {
    test(`REG-NACHO-024 — Solapa "${solapa}" con sus etiquetas en negrita`, async () => {
      await pa.consultarContribuyente(solapa === 'Domicilio fiscal' ? CUIT_CON_DOMICILIO : CUIT);
      await page.getByRole('tab', { name: solapa }).click();
      await page.waitForTimeout(500);
      const visibles = (await pa.textosVisibles(pa.main.locator('p strong'))).map(t => t.replace(/:$/, '').trim());
      const faltan = etiquetas.filter(e => !visibles.some(v => v.toLowerCase() === e.toLowerCase()));
      expect(faltan, `Etiquetas que faltan en "${solapa}"`).toEqual([]);
    });
  }
});
