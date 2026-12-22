// tests/regression/portal-contribuyente/REG_01_inicio.spec.js
// Regresión Portal Contribuyente — Inicio (planilla "Casos Regresión", pestaña
// Nacho, REGRESION-001 a 006; feature 01_home del doc Gherkin).
//
// Relevado en QA_AV el 2026-12-22. El Inicio actual difiere de la planilla
// (escrita contra DEV20): tiene un selector "Opción A / Opción B" (A por
// defecto), la tarjeta "Saldo deudor" tiene el botón "Ver detalle" en vez del
// menú de 3 puntos, y "Saldo a favor" se muestra en verde con los botones
// "Compensar Saldo" y "Reimputar pago". Los tests validan la pantalla actual.
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage } = require('../../../pages/PortalContribuyentePage');
const { CUITS_REGRESION } = require('../../../fixtures/test-data');

const MONEDA = /^\s*\$\s?-?\d{1,3}(\.\d{3})*,\d{2}\s*$/;
const FECHA = /^\d{2}\/\d{2}\/\d{4}$/;

/** Pares etiqueta → valor de la solapa activa del panel derecho (Opción A). */
async function datosDeSolapa(page) {
  return page.locator('.v-window-item--active p.infoRow').evaluateAll(ps => ps.map(p => {
    const valor = p.querySelector('span');
    return {
      etiqueta: p.childNodes[0].textContent.trim(),
      valor: valor ? valor.textContent.trim() : '',
      negrita: valor ? (getComputedStyle(valor).fontWeight === 'bold' || Number(getComputedStyle(valor).fontWeight) >= 600) : false,
    };
  }));
}

test.describe('Portal Contribuyente — Inicio (REG-NACHO-001 a 006)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
    page = await pc.login(CUITS_REGRESION.conDeudaYSaldoAFavor);
  });

  test('REG-NACHO-001 — Estado de Cuenta Corriente Tributaria muestra sus tres componentes', async ({}, testInfo) => {
    await expect(page.getByText('Estado de Cuenta Corriente Tributaria').first()).toBeVisible();
    await expect(page.locator('#card-saldo-deudor')).toContainText('Saldo deudor');
    await expect(page.locator('#card-saldo-favor')).toContainText('Saldo a favor');
    for (const solapa of ['Mis datos', 'Marca', 'Domicilio fiscal']) {
      await expect(page.getByRole('tab', { name: solapa })).toBeVisible();
    }
    await pc.evidencia(testInfo, 'inicio');
  });

  test('REG-NACHO-002 — Tarjeta "Saldo deudor": monto en rojo, nominal e intereses, "Ver detalle"', async () => {
    const tarjeta = page.locator('#card-saldo-deudor');
    const monto = tarjeta.locator('.monto-saldo-deudor');
    await expect(monto).toHaveText(MONEDA);
    expect(await pc.color(monto), 'El monto deudor va en rojo').toBe('rojo');

    for (const etiqueta of ['Importe nominal', 'Intereses']) {
      const fila = tarjeta.locator('.info-row').filter({ hasText: etiqueta });
      await expect(fila.locator('span').nth(1)).toHaveText(MONEDA);
    }

    await tarjeta.getByRole('link', { name: 'Ver detalle' }).click();
    await expect(page).toHaveURL(/\/CuentaCorriente\/DeudaDetallada$/);
  });

  test('REG-NACHO-003 — Tarjeta "Saldo a favor": monto, texto y accesos a Compensar / Reimputar', async () => {
    const tarjeta = page.locator('#card-saldo-favor');
    await expect(tarjeta.locator('.monto-saldo-favor')).toHaveText(MONEDA);
    await expect(tarjeta).toContainText('Saldo disponible para compensar obligaciones o solicitar devolución de excedentes.');
    await expect(tarjeta.getByRole('link', { name: 'Compensar Saldo' })).toHaveAttribute('href', '/Operaciones/CompensarSaldo');
    await expect(tarjeta.getByRole('link', { name: 'Reimputar pago' })).toHaveAttribute('href', '/Operaciones/ReimputarPago');

    await tarjeta.getByRole('link', { name: 'Compensar Saldo' }).click();
    await expect(page).toHaveURL(/\/Operaciones\/CompensarSaldo$/);
  });

  test('REG-NACHO-003 — Crédito Promoción Microcentro junto al saldo a favor', async ({ page: inicial }) => {
    test.skip(!CUITS_REGRESION.conCreditoMicrocentro, 'Falta CUIT con crédito Microcentro (REG_CUIT_CON_CREDITO_MICROCENTRO)');
    pc = new PortalContribuyentePage(inicial);
    page = await pc.login(CUITS_REGRESION.conCreditoMicrocentro);
    // AR CAP SRL: la Devolución SAF lo rechaza por "crédito microcentro otorgado", pero al 2026-12-22 el
    // Inicio no muestra el crédito. Una de las dos pantallas está mal: a confirmar con el funcional.
    const micro = page.locator('#card-saldo-favor').getByText(/Créditos Promoción Microcentro/);
    await expect(micro).toBeVisible();
    expect(await pc.color(micro)).toBe('verde');
  });

  const SOLAPAS = {
    'Mis datos': ['Nombre y apellido', 'Número de documento', 'Nacionalidad', 'Tipo de documento', 'Fecha de nacimiento', 'Sexo'],
    'Marca': ['Domicilio Fiscal Electrónico', 'Registro Domicilio de Explotación', 'Agente ARCIBA-Percepción/Retención', 'Adherido a mail de cortesía', 'Fecha última DDJJ', 'Estado del contribuyente'],
    'Domicilio fiscal': ['Calle', 'Puerta Alfa', 'Piso', 'Oficina', 'Localidad', 'Monoblock', 'Tira', 'Nro. de puerta', 'Código postal', 'Departamento', 'Torre', 'Provincia', 'Nudo', 'Escalera'],
  };

  for (const [solapa, etiquetas] of Object.entries(SOLAPAS)) {
    test(`REG-NACHO-004 — Solapa "${solapa}" muestra sus datos en negrita`, async () => {
      await page.getByRole('tab', { name: solapa }).click();
      await expect(page.getByRole('tab', { name: solapa })).toHaveAttribute('aria-selected', 'true');
      const datos = await datosDeSolapa(page);
      const presentes = datos.map(d => d.etiqueta);
      for (const etiqueta of etiquetas) expect(presentes, `Falta "${etiqueta}" en "${solapa}"`).toContain(etiqueta);
      for (const d of datos) expect(d.negrita, `"${d.etiqueta}" debe mostrar el valor en negrita`).toBe(true);
      if (solapa === 'Mis datos') {
        const nacimiento = datos.find(d => d.etiqueta === 'Fecha de nacimiento').valor;
        if (nacimiento !== '-') expect(nacimiento).toMatch(FECHA);
      }
    });
  }

  test('REG-NACHO-004 — "Fecha de fallecimiento" sólo se muestra si tiene valor', async () => {
    // La planilla: "se muestra sólo si el valor no es nulo". Una fecha 01/01/1970
    // es el valor por defecto de una fecha nula (época Unix), no un dato real.
    const datos = await datosDeSolapa(page);
    const fallecimiento = datos.find(d => d.etiqueta === 'Fecha de fallecimiento');
    if (fallecimiento) {
      expect(fallecimiento.valor, 'Fecha de fallecimiento mostrada con un valor nulo').not.toMatch(/^(-|01\/01\/1970)?$/);
    }
  });

  const NOTIFICACIONES = [
    { tarjeta: 'Presentación de DDJJ', ruta: '/Operaciones/PresentarDDJJ' },
    { tarjeta: 'Obligaciones Vencidas', ruta: '/Operaciones/Pagar' },
    { tarjeta: 'Bandeja de entrada', ruta: '/DFE' },
  ];
  for (const { tarjeta, ruta } of NOTIFICACIONES) {
    test(`REG-NACHO-005 — "Mis notificaciones": "${tarjeta}" muestra un contador y "Ver" lleva a ${ruta}`, async () => {
      await expect(page.getByRole('heading', { name: 'Mis notificaciones' })).toBeVisible();
      const card = page.locator('.v-card').filter({ has: page.locator(`span[title="${tarjeta}"]`) });
      // El contador de la Bandeja depende de DFE/Mensajes, que puede tardar más que el resto
      await expect(card.locator('.v-avatar')).toHaveText(/^\s*\d+\s*$/, { timeout: 60000 });
      await card.getByRole('link', { name: 'Ver' }).click();
      await expect.poll(() => pc.rutaActual()).toBe(ruta);
    });
  }

  test('REG-NACHO-006 — "Mis impuestos": una tarjeta por impuesto con importes de dos decimales', async ({}, testInfo) => {
    await expect(page.getByRole('heading', { name: 'Mis impuestos' })).toBeVisible();
    const tarjetas = page.locator('#card-impuestos .v-card');
    const cantidad = await tarjetas.count();
    expect(cantidad, 'Debe haber al menos un impuesto activo').toBeGreaterThan(0);
    for (let i = 0; i < cantidad; i++) {
      const t = tarjetas.nth(i);
      const nombre = (await t.locator('.cabecera2').innerText()).trim();
      await expect(t, nombre).toContainText('Total adeudado');
      await expect(t, nombre).toContainText(/Saldo a favor \/ (Disponible|Restringido)/);
      const importes = await t.locator('strong').allInnerTexts();
      expect(importes, `${nombre}: Total adeudado y Saldo a favor`).toHaveLength(2);
      for (const imp of importes) expect(imp.trim(), nombre).toMatch(MONEDA);
      await expect(t.getByRole('link', { name: 'Detalle' })).toHaveAttribute('href', '/CuentaCorriente/DeudaDetallada');
      await expect(t.getByRole('link', { name: 'Pagar' })).toHaveAttribute('href', '/Operaciones/Pagar');
    }
    await pc.evidencia(testInfo, 'mis-impuestos');
  });

  test('REG-NACHO-006 — Menú de 3 puntos de un impuesto ofrece Compensar Saldo y Reimputar Pago', async () => {
    const primera = page.locator('#card-impuestos .v-card').first();
    await primera.locator('button.v-btn--icon').click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem')).toHaveText(['Compensar Saldo', 'Reimputar Pago']);
  });

  for (const { boton, ruta } of [{ boton: 'Detalle', ruta: '/CuentaCorriente/DeudaDetallada' }, { boton: 'Pagar', ruta: '/Operaciones/Pagar' }]) {
    test(`REG-NACHO-006 — Botón "${boton}" de un impuesto lleva a ${ruta}`, async () => {
      await page.locator('#card-impuestos .v-card').first().getByRole('link', { name: boton }).click();
      await expect.poll(() => pc.rutaActual()).toBe(ruta);
    });
  }

  test('Inicio — "Opción B" muestra los mismos saldos y los datos en acordeones', async () => {
    const deudor = (await page.locator('#card-saldo-deudor .monto-saldo-deudor').innerText()).trim();
    const favor = (await page.locator('#card-saldo-favor .monto-saldo-favor').innerText()).trim();
    await page.getByRole('button', { name: 'Opción B' }).click();
    await expect(page.locator('#card-saldo-deudor .monto-saldo-deudor')).toHaveText(deudor);
    await expect(page.locator('#card-saldo-favor .monto-saldo-favor')).toHaveText(favor);
    for (const seccion of ['Mis datos', 'Marca', 'Domicilio fiscal']) {
      await expect(page.getByRole('button', { name: seccion, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Marca', exact: true }).click();
    await expect(page.getByText('Estado del contribuyente', { exact: false }).first()).toBeVisible();
  });
});
