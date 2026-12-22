// tests/regression/portal-contribuyente/REG_10_consulta_planes.spec.js
// Regresión Portal Contribuyente — Cuenta Corriente > Planes de Facilidades
// (planilla "Casos Regresión", pestañas Facu y Flor: REG-FACU-001,
// REG-FLOR-001, 003, 004 y la parte "portal" de REG-FLOR-005 a 010; features
// 10_payment_plans_query y 12_payment_plan_status del doc Gherkin).
// Sólo lectura: no crea ni modifica planes. Relevado en QA_AV el 2026-12-22.
//
// Oráculo: Mongo (lib/fabricaPlanes.estadoPlan). Los estados de plan y cuota
// que muestra el portal se comparan contra el estado vigente en Mongo, así los
// casos de estado (Nulo, Cancelado, Caduco, Pagada, No Vencida...) se verifican
// con los planes que la suite PFP ya dejó en cada estado, sin fabricar nuevos.
//
// Diferencias con la planilla: la solapa es "Detalle de Cuotas"; el portal
// muestra el estado de la CUOTA (una cuota con el débito enviado figura "No
// Vencida", no "DEBITO_ENVIADO"); el PDF del plan sale del menú de la fila
// ("Ver comprobante"), no de un botón del detalle.
const { test, expect } = require('@playwright/test');
const { PortalContribuyentePage, importe } = require('../../../pages/PortalContribuyentePage');
const { estadoPlan } = require('../../../lib/fabricaPlanes');
const { withTracerInstance } = require('../../../lib/mongoAdmin');
const { PLANES_CONOCIDOS } = require('../../../fixtures/test-data');

const PLAN_461 = process.env.REG_PLAN_461 || PLANES_CONOCIDOS.paraNulidad || PLANES_CONOCIDOS.vigente;
const PLAN_890 = process.env.REG_PLAN_890 || PLANES_CONOCIDOS.plan890Alternativo;

/** "C.A. Enviada a Débito" → "CA_ENVIADA_DEBITO"; "No Vencida" → "NO_VENCIDA" (formato de Mongo). */
const aMongo = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/C\.A\./g, 'CA').split(/\s+/).filter(p => p && p !== 'A' && p !== 'DE').join('_');

test.describe('Portal Contribuyente — Planes de Facilidades (REG-FACU-001, REG-FLOR-001 a 010)', () => {
  let pc;
  let page;

  test.beforeEach(async ({ page: inicial }) => {
    pc = new PortalContribuyentePage(inicial);
  });

  const filas = () => pc.main.locator('tbody tr').filter({ visible: true });
  const encabezados = () => pc.textosVisibles(pc.main.locator('table').filter({ visible: true }).first().locator('thead th'));

  /** Login con el CUIT del plan, Planes de Facilidades y filtro por Nro. de solicitud (prueba los años hasta encontrarlo). */
  async function buscarPlan(solicitud) {
    const mongo = await estadoPlan(solicitud);
    expect(mongo, `El plan ${solicitud} existe en Mongo`).toBeTruthy();
    page = await pc.login(mongo.cuit);
    await pc.irPorMenu('Cuenta Corriente > Planes de Facilidades');
    await page.getByRole('textbox', { name: 'Nro. de solicitud' }).fill(solicitud);
    const anios = (await pc.opcionesDe('Año')).reverse();
    for (const anio of anios) {
      await pc.elegir('Año', anio);
      await pc.main.getByRole('button', { name: 'Consultar' }).click();
      await pc.esperarCarga();
      if (await filas().filter({ hasText: solicitud }).count()) break;
    }
    return mongo;
  }

  async function abrirDetalle(solicitud) {
    await pc.main.getByText(solicitud, { exact: true }).first().click();
    await pc.esperarCarga();
    await expect(page.getByRole('tab', { name: 'Detalle de Cuotas' })).toBeVisible();
  }

  async function solapa(nombre) {
    const tab = page.getByRole('tab', { name: nombre });
    if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await pc.esperarCarga();
    await page.waitForTimeout(500);
  }

  // ---------------------------------------------------------------- pantalla
  test('REG-FLOR-001 — Pantalla de consulta: filtros, "nuevo plan" y columnas del historial', async ({}, testInfo) => {
    await buscarPlan(PLAN_461);
    expect(await pc.rutaActual()).toBe('/CuentaCorriente/PlanesDePago');
    await expect(pc.main.getByRole('list').first()).toHaveText(/Cuenta Corriente\s*\/\s*Planes de Facilidades/);
    for (const combo of ['Impuesto', 'Año', 'Estado']) await expect(pc.selectDe(combo), `${combo} obligatorio`).toContainText('*');
    await expect(page.getByRole('textbox', { name: 'Nro. de solicitud' })).toBeVisible();
    await expect(pc.main.getByRole('link', { name: 'nuevo plan de facilidades' })).toBeVisible();
    await expect(pc.main.getByText('Historial de planes de facilidades solicitados')).toBeVisible();
    expect(await encabezados()).toEqual(['Nº Solicitud', 'Norma del plan', 'Fecha de alta del plan', 'Impuesto', 'Identificador', 'Imp. deuda Incluída', 'Cuotas', 'Estado', 'Imp. total del plan', 'Intereses financieros']);
    await pc.evidencia(testInfo, 'planes-de-facilidades');
  });

  // ---------------------------------------------------------------- búsqueda por solicitud
  for (const { norma, plan } of [{ norma: '461/AGIP/25', plan: PLAN_461 }, { norma: '890/MHFGC/20', plan: PLAN_890 }]) {
    test(`REG-FACU-001 / REG-FLOR-001 y 004 — Plan ${norma} por Nro. de solicitud: estado y cuotas iguales a Mongo`, async ({}, testInfo) => {
      test.skip(!plan, `Falta un plan ${norma} conocido para ${process.env.AMBIENTE || 'QA_AV'}`);
      const mongo = await buscarPlan(plan);
      await expect(filas(), 'Sólo el plan buscado').toHaveCount(1);
      const fila = filas().first();
      await expect(fila.locator('td').nth(0)).toHaveText(plan);
      await expect(fila.locator('td').nth(1)).toHaveText(norma);
      expect(aMongo(await fila.locator('td').nth(7).innerText()), 'Estado del plan en la lista').toBe(mongo.estado);
      await expect(fila.locator('td').nth(6)).toHaveText(String(mongo.cuotas.length));
      await abrirDetalle(plan);
      const cuotas = await filas().evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
      expect(cuotas.length, 'Cuotas en la primera página').toBe(Math.min(mongo.cuotas.length, cuotas.length));
      for (const c of cuotas) {
        const nro = Number(c[0]);
        const enMongo = mongo.cuotas.find(x => Number(x.nro) === nro);
        expect(c[1], `Cuota ${nro}: importe`).toMatch(/^\$ [\d.]+,\d{2}$/);
        expect(c[2], `Cuota ${nro}: primer vencimiento`).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
        expect(aMongo(c[6]), `Cuota ${nro}: estado igual a Mongo`).toBe(enMongo?.estado);
        if (enMongo?.estado === 'PAGADA') expect(importe(c[4]), `Cuota ${nro} pagada: importe pagado`).toBeGreaterThan(0);
        if (enMongo?.estado === 'NO_VENCIDA') expect(c[5], `Cuota ${nro} no vencida: sin fecha de pago`).toBe('-');
      }
      await pc.evidencia(testInfo, `plan-${plan}`);
    });
  }

  // ---------------------------------------------------------------- detalle
  test('REG-FLOR-003 — Detalle del plan: cabecera y solapas "Detalle de Cuotas", "Deuda Incluida en el Plan" y "Movimientos"', async ({}, testInfo) => {
    const mongo = await buscarPlan(PLAN_461);
    await abrirDetalle(PLAN_461);
    for (const dato of ['CBU asociado', 'Fecha de alta', `Solicitud Nº ${PLAN_461}`, 'Importe incluído', 'Imp. total de intereses financieros', 'Importe total del plan']) {
      await expect(pc.main.getByText(dato).first(), dato).toBeVisible();
    }
    await expect(pc.main.getByRole('heading', { name: 'Detalle de Cuotas' })).toBeVisible();
    expect(await encabezados()).toEqual(['Nro. de cuota', 'Importe de cuota', 'Primer Vencimiento', 'Segundo Vencimiento', 'Imp. pagado', 'Fecha de pago', 'Estado']);
    for (const b of ['Cambiar CBU', 'Cancelación Anticipada']) await expect(pc.main.getByRole('button', { name: b }), b).toBeVisible();
    await expect(pc.main.getByRole('navigation', { name: 'Pagination Navigation' })).toBeVisible();

    await solapa('Deuda Incluida en el Plan');
    expect(await encabezados()).toEqual(['Período', 'Origen', 'Fecha de Vto.', 'Importe', 'Int. Resarcitorios']);
    const deuda = await filas().evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
    expect(deuda.length, 'Períodos incluidos').toBeGreaterThan(0);
    for (const d of deuda) {
      expect(d[0], 'Período AAAA/MM').toMatch(/^\d{4}\/\d{2}$/);
      expect(d[1], 'Origen').toMatch(/^(NCCT|SGIT|SCCT)$/);
    }

    await solapa('Movimientos');
    const movimientos = (await pc.main.innerText()).replace(/\s+/g, ' ');
    expect(movimientos, 'El historial empieza con el acogimiento').toMatch(new RegExp(`Acogimiento al plan de facilidades.*Número de solicitud ${PLAN_461}`));
    expect(movimientos).toContain(`Cantidad de cuotas x${String(mongo.cuotas.length).padStart(2, '0')}`);
    await pc.evidencia(testInfo, 'movimientos');
  });

  test('REG-FLOR-003 — Importes de la lista iguales a los del detalle', async () => {
    await buscarPlan(PLAN_461);
    const fila = await filas().first().evaluate(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim()));
    await abrirDetalle(PLAN_461);
    const cabecera = (await pc.main.innerText()).replace(/\s+/g, ' ');
    const de = rotulo => importe((cabecera.match(new RegExp(`${rotulo} (\\$ [\\d.]+,\\d{2})`)) || [])[1]);
    // Al 2026-12-22 difieren en ~$ 11 (1523073237, 1523073238): el detalle muestra capital + resarcitorios
    // de Mongo y la lista, Total_Plan − intereses financieros; Total_Plan supera la suma de sus partes. Duda funcional.
    expect.soft(de('Importe incluído'), 'Importe incluído (detalle) = Imp. deuda Incluída (lista)').toBe(importe(fila[5]));
    expect.soft(de('Importe total del plan'), 'Importe total del plan (detalle) = Imp. total del plan (lista)').toBe(importe(fila[8]));
    expect.soft(de('Imp. total de intereses financieros'), 'Intereses financieros (detalle) = (lista)').toBe(importe(fila[9]));
  });

  test('REG-FLOR-003 — "Volver" lleva a la lista e "Ir a Inicio" al inicio', async () => {
    await buscarPlan(PLAN_461);
    await abrirDetalle(PLAN_461);
    await pc.main.getByRole('button', { name: 'Volver' }).click();
    await pc.esperarCarga();
    await expect(pc.main.getByText('Historial de planes de facilidades solicitados')).toBeVisible();
    await pc.main.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    await abrirDetalle(PLAN_461);
    await pc.main.getByRole('link', { name: 'Ir a Inicio' }).click();
    await expect.poll(() => pc.rutaActual()).toMatch(/^\/inicio$/i);
  });

  test('REG-FLOR-003 — Menú de la fila y comprobante del plan', async ({}, testInfo) => {
    await buscarPlan(PLAN_461);
    await filas().first().getByRole('button').last().click();
    const opciones = page.getByRole('menuitem');
    await expect(opciones.first()).toBeVisible();
    expect(await opciones.allInnerTexts()).toEqual(expect.arrayContaining(['Ver detalle', 'Ver comprobante']));
    // El comprobante puede bajarse, abrirse en otra pestaña o mostrarse en un visor del portal: vale lo primero que pase
    const visor = pc.main.getByRole('button', { name: /Descargar/ }).first();
    const resultado = Promise.race([
      page.waitForEvent('download', { timeout: 60000 }).then(d => ({ tipo: 'descarga', d })),
      page.context().waitForEvent('page', { timeout: 60000 }).then(p => ({ tipo: 'pestaña', p })),
      visor.waitFor({ state: 'visible', timeout: 60000 }).then(() => ({ tipo: 'visor' })),
    ]).catch(() => ({ tipo: 'nada' }));
    await opciones.filter({ hasText: 'Ver comprobante' }).click();
    const r = await resultado;
    testInfo.annotations.push({ type: 'comprobante', description: r.tipo });
    expect(r.tipo, 'El comprobante del plan se descarga o se muestra').not.toBe('nada');
    if (r.tipo === 'descarga') expect(r.d.suggestedFilename(), 'Comprobante en PDF').toMatch(/\.pdf$/i);
    if (r.tipo === 'pestaña') { await r.p.waitForLoadState(); testInfo.annotations.push({ type: 'url', description: r.p.url() }); }
    await pc.esperarCarga();
    await pc.evidencia(testInfo, 'comprobante-plan');
  });

  // ---------------------------------------------------------------- estados (oráculo Mongo)
  test('REG-FLOR-005 a 010 — El estado de cada plan del CUIT es igual al de Mongo', async ({}, testInfo) => {
    test.setTimeout(600000);
    await buscarPlan(PLAN_461);
    await page.getByRole('textbox', { name: 'Nro. de solicitud' }).fill('');
    await pc.main.getByRole('button', { name: 'Consultar' }).click();
    await pc.esperarCarga();
    const lista = await filas().evaluateAll(es => es.map(e => [...e.querySelectorAll('td')].map(td => td.innerText.trim())));
    expect(lista.length, 'Planes del año').toBeGreaterThan(0);
    const distintos = [];
    const vistos = {};
    for (const [solicitud, , , , , , , estado] of lista) {
      const mongo = await estadoPlan(solicitud);
      vistos[mongo?.estado] = (vistos[mongo?.estado] || 0) + 1;
      if (aMongo(estado) !== mongo?.estado) distintos.push(`${solicitud}: portal "${estado}" / Mongo ${mongo?.estado}`);
    }
    testInfo.annotations.push({ type: 'estados', description: JSON.stringify(vistos) });
    expect(distintos, 'Planes con estado distinto al de Mongo').toEqual([]);
  });

  for (const { caso, estado, anterior, nuevo } of [
    { caso: 'REG-FLOR-005', estado: 'NULO', anterior: 'Vigente', nuevo: 'Nulo' },
    { caso: 'REG-FLOR-006', estado: 'CANCELADO', anterior: 'Vigente', nuevo: 'Cancelado' },
    { caso: 'REG-FLOR-007', estado: 'CADUCO', anterior: 'Vigente', nuevo: 'Caduco' },
  ]) {
    test(`${caso} — Plan ${nuevo}: estado y cambio "${anterior} → ${nuevo}" en Movimientos`, async () => {
      const solicitud = process.env[`REG_PLAN_${estado}`] || await planEnEstado(estado);
      test.skip(!solicitud, `No hay un plan ${estado} conocido (REG_PLAN_${estado})`);
      const mongo = await buscarPlan(solicitud);
      expect(aMongo(await filas().first().locator('td').nth(7).innerText())).toBe(estado);
      await abrirDetalle(solicitud);
      await solapa('Movimientos');
      const texto = (await pc.main.innerText()).replace(/\s+/g, ' ');
      expect(texto).toMatch(new RegExp(`Estado anterior ${anterior} Nuevo estado ${nuevo}`));
      for (const c of mongo.cuotas.filter(c => c.estado === 'RECHAZADA')) {
        expect(texto, `Rechazo de la cuota ${c.nro} en Movimientos`).toContain(`Pago rechazado de cuota N° ${String(c.nro).padStart(2, '0')}`);
      }
    });
  }

  test('REG-FACU-006 — Plan con reversa de nulidad: "Nulo → Vigente" en Movimientos del contribuyente', async () => {
    // La reversa en sí (Portal Agente, F3013) está en tests/regression/pfp/F3013_reversa_nulidad.spec.js
    const solicitud = process.env.REG_PLAN_REVERSA_NULIDAD || await planEnEstado('VIGENTE', 'NULO');
    test.skip(!solicitud, 'No hay un plan VIGENTE que haya pasado por NULO');
    await buscarPlan(solicitud);
    await abrirDetalle(solicitud);
    await solapa('Movimientos');
    const texto = (await pc.main.innerText()).replace(/\s+/g, ' ');
    expect(texto).toMatch(/Estado anterior Vigente Nuevo estado Nulo/);
    expect(texto).toMatch(/Estado anterior Nulo Nuevo estado Vigente/);
  });
});

/**
 * Primer plan en `estado`: primero los conocidos (PLANES_CONOCIDOS) y, si
 * ninguno está así, los más recientes de Mongo que alguna vez pasaron por ese
 * estado (sólo lectura), confirmando el estado actual con estadoPlan.
 */
async function planEnEstado(estado, paso = estado) {
  const conocidos = Object.values(PLANES_CONOCIDOS).filter(v => /^\d{10}$/.test(String(v))).map(String);
  const recientes = await withTracerInstance(col => col.find(
    { quota: 0, states: { $elemMatch: { statechart: 'PFP', state: paso } } },
    { projection: { 'content.IDSolicitud': 1 } }).sort({ _id: -1 }).limit(30).toArray())
    .then(docs => docs.map(d => String(d.content.IDSolicitud))).catch(() => []);
  for (const solicitud of new Set([...conocidos, ...recientes])) {
    const e = await estadoPlan(solicitud).catch(() => null);
    if (e?.estado === estado) return solicitud;
  }
  return null;
}
