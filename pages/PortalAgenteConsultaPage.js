// pages/PortalAgenteConsultaPage.js
// Regresión Portal Agente — Consultas > Contribuyentes (casos REG-NACHO-024 a
// 030). Reutiliza la base del Portal Contribuyente (espera de carga por pedidos
// a la API, combos de Vuetify, colores) y cambia sólo el login.
const { expect } = require('@playwright/test');
const { PortalContribuyentePage } = require('./PortalContribuyentePage');
const { LoginAgentePage } = require('./LoginAgentePage');
const { AMBIENTE, AMBIENTES_AGENTE, AGENTE, SIGN_AGENTE } = require('../fixtures/test-data');

class PortalAgenteConsultaPage extends PortalContribuyentePage {
  async login(perfil = AGENTE.perfiles.AgenteRec) {
    const login = new LoginAgentePage(this.inicial);
    await login.login(AMBIENTES_AGENTE[AMBIENTE], AGENTE.usuario, perfil, SIGN_AGENTE);
    this.page = login.obtenerPagina();
    this.base = new URL(this.page.url()).origin;
    this.seguirPedidos();
    await expect(this.page.getByRole('navigation')).toBeVisible({ timeout: 60000 });
    await this.esperarCarga();
    return this.page;
  }

  /** Consultas > Contribuyentes, CUIT y "Consultar". */
  async consultarContribuyente(cuit) {
    // Las vistas (Detalle de Deuda, VEP...) no cambian la URL y el menú no hace nada si ya
    // estamos en /Contribuyentes; recargar cierra la sesión del Agente. Se pasa por Inicio.
    if ((await this.rutaActual()) === '/Contribuyentes') await this.irPorMenu('Inicio');
    await this.irPorMenu('Consultas > Contribuyentes');
    await expect(this.campoCuit()).toBeEditable();
    await this.campoCuit().fill(cuit);
    await this.campoCuit().press('Tab');
    await this.main.getByRole('button', { name: 'Consultar' }).click();
    await this.esperarCarga();
  }

  campoCuit() { return this.main.getByRole('textbox', { name: /CUIT/ }).first(); }
}

module.exports = { PortalAgenteConsultaPage };
