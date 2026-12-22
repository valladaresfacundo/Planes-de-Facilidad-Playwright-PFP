// pages/PortalContribuyentePage.js
// Base de la regresión del Portal Contribuyente (casos REG-NACHO de la planilla
// "Casos Regresión"): login, navegación y helpers de Vuetify.
//
// Espera de carga: los skeletons de Vuetify no alcanzan como señal (la pantalla
// se pinta antes de que salgan los pedidos y los skeletons aparecen después),
// así que se cuentan los pedidos pendientes a la API y se espera a que no quede
// ninguno durante un rato. Notificaciones/ObtenerNotificaciones tarda ~60 s en
// QA y no alimenta ninguna pantalla de la regresión: se ignora.
const { expect } = require('@playwright/test');
const { LoginPage } = require('./LoginPage');
const { AMBIENTE, AMBIENTES, SIGN_CCT } = require('../fixtures/test-data');

const IGNORAR = [/Notificaciones\/ObtenerNotificaciones/, /DFE\/Mensajes/];

/** Color CSS "rgb(r, g, b)" → nombre aproximado (rojo / verde / negro / otro). */
function nombreColor(rgb) {
  const [r, g, b] = (rgb.match(/\d+/g) || []).map(Number);
  if ([r, g, b].some(v => v === undefined)) return `otro (${rgb})`;
  if (r < 90 && g < 90 && b < 90) return 'negro';
  if (r > 180 && r - g > 80 && r - b > 60) return 'rojo'; // incluye el rojo rosado del portal rgb(234, 99, 135)
  if (g > r + 40 && g > b) return 'verde';
  return `otro (${rgb})`;
}

/** "$ 1.234,56" → 1234.56 */
function importe(texto) {
  const m = String(texto).match(/-?\s*\$?\s*-?[\d.]+,\d{2}/);
  if (!m) return NaN;
  const negativo = m[0].includes('-');
  const n = Number(m[0].replace(/[^\d,]/g, '').replace(',', '.'));
  return negativo ? -n : n;
}

class PortalContribuyentePage {
  constructor(page) {
    this.inicial = page;
    this.page = null;
    this.pendientes = new Set();
  }

  async login(cuit) {
    const login = new LoginPage(this.inicial);
    await login.login(AMBIENTES[AMBIENTE], cuit, SIGN_CCT);
    this.page = login.obtenerPagina();
    this.base = new URL(this.page.url()).origin;
    this.seguirPedidos();
    await expect(this.page, 'El login debe terminar en /inicio').toHaveURL(/\/inicio/i, { timeout: 60000 });
    await this.esperarCarga();
    return this.page;
  }

  /** Registra los pedidos a la API en curso (base de esperarCarga). */
  seguirPedidos() {
    const seguir = r => /\/api\//.test(r.url()) && !IGNORAR.some(x => x.test(r.url()));
    this.page.on('request', r => { if (seguir(r)) this.pendientes.add(r); });
    const fin = r => this.pendientes.delete(r);
    this.page.on('requestfinished', fin);
    this.page.on('requestfailed', fin);
  }

  /** Espera a que no haya pedidos a la API pendientes durante `quieto` ms (máx. `max`). */
  async esperarCarga({ quieto = 1500, max = 90000 } = {}) {
    const limite = Date.now() + max;
    let desde = Date.now();
    await this.page.waitForTimeout(300);
    while (Date.now() < limite) {
      if (this.pendientes.size) desde = Date.now();
      else if (Date.now() - desde >= quieto) break;
      await this.page.waitForTimeout(200);
    }
    // Sólo los visibles: Reimputar Pago deja un skeleton oculto que nunca termina
    await expect(this.page.locator('.v-skeleton-loader--is-loading').filter({ visible: true }))
      .toHaveCount(0, { timeout: Math.max(1000, limite - Date.now()) }).catch(() => {});
  }

  async ir(ruta) {
    await this.page.goto(this.base + ruta, { waitUntil: 'domcontentloaded' });
    await this.esperarCarga();
  }

  get main() { return this.page.locator('main'); }

  /** Menú lateral: "Cuenta Corriente > Detalle de Deuda" o "Comprobantes". */
  async irPorMenu(ruta) {
    const [grupo, opcion] = ruta.split('>').map(s => s.trim());
    const nav = this.page.getByRole('navigation');
    if (!opcion) {
      await nav.getByRole('link', { name: grupo, exact: true }).click();
    } else {
      await nav.getByRole('button', { name: grupo, exact: true }).click();
      await nav.getByRole('link', { name: opcion, exact: true }).click();
    }
    await this.esperarCarga();
  }

  async rutaActual() { return decodeURIComponent(new URL(this.page.url()).pathname); }

  /** Abre un v-select por su etiqueta y devuelve los textos de las opciones. */
  async opcionesDe(etiqueta) {
    await this.abrirSelect(etiqueta);
    const menu = this.page.locator('.v-menu__content.menuable__content__active');
    await expect(menu).toBeVisible();
    await this.scrollHastaElFinal(menu);
    const textos = (await menu.locator('.v-list-item__title, .v-list-item').allInnerTexts())
      .map(t => t.trim()).filter(Boolean);
    await this.cerrarMenu(menu);
    return [...new Set(textos)];
  }

  /** Escape no siempre cierra los v-select: si sigue abierto, click fuera (esquina del main). */
  async cerrarMenu(menu) {
    await this.page.keyboard.press('Escape');
    if (await menu.isVisible().catch(() => false)) {
      await this.page.waitForTimeout(300);
      if (await menu.isVisible().catch(() => false)) await this.main.click({ position: { x: 5, y: 5 } });
    }
    await expect(menu).toBeHidden();
  }

  /** Los v-select largos renderizan de a 20 opciones: scrollea el menú hasta que no aparezcan más. */
  async scrollHastaElFinal(menu) {
    let antes = -1;
    for (let i = 0; i < 50; i++) {
      const ahora = await menu.locator('.v-list-item').count();
      if (ahora === antes) break;
      antes = ahora;
      await menu.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await this.page.waitForTimeout(250);
    }
  }

  selectDe(etiqueta) {
    return this.main.getByRole('button', { name: new RegExp(`^\\*?\\s*${etiqueta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`) }).filter({ visible: true }).first();
  }

  async abrirSelect(etiqueta) {
    await this.selectDe(etiqueta).click();
  }

  /** Elige la opción `texto` (string exacto, RegExp o índice) del v-select `etiqueta`. */
  async elegir(etiqueta, texto) {
    await this.abrirSelect(etiqueta);
    const menu = this.page.locator('.v-menu__content.menuable__content__active');
    await expect(menu).toBeVisible();
    const items = menu.locator('.v-list-item:not(.v-list-item--disabled)');
    // Índice negativo (-1 = última) u opción que todavía no se renderizó: scrollear primero
    if ((typeof texto === 'number' && texto < 0) || (typeof texto !== 'number' && !(await items.filter({ hasText: texto }).count()))) {
      await this.scrollHastaElFinal(menu);
    }
    if (typeof texto === 'number' && texto < 0) texto = (await items.count()) + texto;
    const item = typeof texto === 'number'
      ? items.nth(texto)
      : items.filter({ hasText: texto instanceof RegExp ? texto : new RegExp(`^\\s*${texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first();
    const elegido = (await item.innerText()).trim();
    // Si el clic cae durante una transición (p. ej. al cambiar de solapa) el menú queda abierto sin elegir: reintentar
    for (let intento = 0; intento < 4; intento++) {
      if (intento) await this.page.waitForTimeout(500);
      if (await item.isVisible().catch(() => false)) await item.click({ timeout: 5000 }).catch(() => {});
      if (await menu.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true).catch(() => false)) break;
    }
    await expect(menu).toBeHidden();
    await this.esperarCarga();
    return elegido;
  }

  /**
   * Obligación por Período: entra por el menú (con la URL directa el combo
   * Impuesto queda vacío), elige impuesto/período/anticipo y consulta.
   * `periodo` y `anticipo` aceptan texto exacto o índice; sin anticipo, el primero.
   */
  async consultarObligacion(impuesto, periodo, anticipo = 0) {
    await this.irPorMenu('Cuenta Corriente > Obligación por Período');
    await this.elegir('Impuesto', impuesto);
    await this.elegir('Período', periodo);
    if (await this.selectDe('Anticipo').count()) await this.elegir('Anticipo', anticipo);
    await this.main.getByRole('button', { name: 'Consultar' }).click();
    await this.esperarCarga();
    await expect(this.page.getByRole('tab', { name: 'Detalle de la Obligación' })).toBeVisible();
  }

  /** Cuenta Contable: entra por el menú, elige impuesto y rango y consulta. */
  async consultarCuentaContable(impuesto, desde, hasta) {
    await this.irPorMenu('Cuenta Corriente > Cuenta Contable');
    await this.elegir('Impuesto', impuesto);
    await this.elegir('Período Desde', desde);
    await this.elegir('Período Hasta', hasta);
    await this.main.getByRole('button', { name: 'Consultar' }).click();
    await this.esperarCarga();
  }

  /** Visor de comprobante (DJ, pago...): "Descargar" e "Imprimir" arriba, "Volver" abajo. */
  async verificarVisorComprobante() {
    await this.esperarCarga();
    for (const boton of ['Descargar', 'Imprimir', 'Volver']) {
      await expect(this.main.getByRole('button', { name: boton }), `Botón "${boton}" del comprobante`).toBeVisible();
    }
    await expect(this.main.getByText('Este archivo no corresponde a un comprobante original emitido por AGIP.')).toBeVisible();
  }

  /** Textos visibles (descarta columnas/nodos ocultos y duplicados responsive). */
  async textosVisibles(locator) {
    return locator.evaluateAll(els => els
      .filter(e => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden')
      .map(e => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
  }

  async color(locator) {
    return nombreColor(await locator.evaluate(el => getComputedStyle(el).color));
  }

  async negrita(locator) {
    return locator.evaluate(el => {
      const peso = getComputedStyle(el).fontWeight;
      return peso === 'bold' || Number(peso) >= 600;
    });
  }

  async evidencia(testInfo, nombre) {
    await testInfo.attach(nombre, { body: await this.page.screenshot({ fullPage: true }), contentType: 'image/png' });
  }
}

module.exports = { PortalContribuyentePage, nombreColor, importe };
