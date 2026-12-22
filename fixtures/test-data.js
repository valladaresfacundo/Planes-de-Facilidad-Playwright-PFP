// fixtures/test-data.js
// Datos de prueba basados en la parametría real de AGIP

// ─── Ambientes ────────────────────────────────────────────────────────────────
const AMBIENTES = {
  QA_HOMO: 'http://portal-cct-qa.apps.ocp-test-hc.agip.gob.ar/login',
  QA_AV:   'http://portal-cct-qa-av.apps.ocp-test-hc.agip.gob.ar/login', // NodeJS 20.3+ — reemplaza a DEV20 (2026-08-19)
  // DEV20 ya NO se prueba más (confirmado por el usuario 2026-08-19) — se deja
  // definido solo por si hace falta acceder manualmente, ningún test lo usa.
  DEV20:   'http://portal-cct20-dev.apps.ocp-test-hc.agip.gob.ar/login',
};

// Ambiente de ejecución de la suite: AMBIENTE=QA_HOMO para Homologación (QA_AV por defecto).
// Portal contribuyente/agente usan AMBIENTES[AMBIENTE]; las APIs usan AMBIENTE_API
// ("qa-av" o "qa"). QA_AV y QA_HOMO comparten la base Mongo (mismos planes).
const AMBIENTE = process.env.AMBIENTE || 'QA_AV';
if (!['QA_AV', 'QA_HOMO'].includes(AMBIENTE)) throw new Error(`AMBIENTE desconocido: "${AMBIENTE}". Usar QA_AV o QA_HOMO.`);
const AMBIENTE_API = AMBIENTE === 'QA_HOMO' ? 'qa' : 'qa-av';

const AMBIENTES_AGENTE = {
  QA_HOMO: 'http://portal-agente-qa.apps.ocp-test-hc.agip.gob.ar/',
  QA_AV:   'http://portal-agente-qa-av.apps.ocp-test-hc.agip.gob.ar/', // NodeJS 20.3+ — reemplaza a DEV20 (2026-08-19)
  // Ídem — sin uso en ningún test, se deja solo de referencia.
  DEV20:   'http://portal-agente20-dev.apps.ocp-test-hc.agip.gob.ar/',
};

// ─── CUITs de ejecución ───────────────────────────────────────────────────────
// Los tests que GENERAN planes (F3001, fábrica de planes, BUG_REDONDEO) consumen
// un período de deuda por plan. Usan este pool en orden: lib/deudaEjecucion.js
// les carga deuda (DJ 5866) cuando les quedan pocos períodos y pasa al siguiente
// cuando uno agota la ventana de la 5866 (2020/01–2022/07, 31 períodos).
// 2026-11-12: elegidos de GET api-publicador /publicador/PlanEspecial/cuits, sin
// planes PFP previos (20245605677 GUSTAVO MITELMAN, 27191402451 ANDREI
// KRAMARENKO, 20318911194 GABRIEL DE LUNARDO). Se puede cambiar con
// CUITS_EJECUCION=cuit1,cuit2 en .env.
const CUITS_EJECUCION = (process.env.CUITS_EJECUCION || '20245605677,27191402451,20318911194')
  .split(',').map(c => c.trim()).filter(Boolean);

// ─── Contribuyentes de prueba ─────────────────────────────────────────────────
// Reemplazá los CUITs con contribuyentes reales del padrón de QA
const CONTRIBUYENTES = {
  // Contribuyente con deuda y plan activo — para tests de PFP/Moratoria
  // 2026-08-20: reemplazado por el usuario para seguir probando F3001
  // (acogimiento) con deuda real en "IIBB - Convenio Multilateral" — el CUIT
  // anterior (30686855860) no tenía deuda cargada para ese impuesto.
  // ⚠ Este CUIT lo comparten F3005/F3007 (buscan por Nro. de solicitud
  // logueados como este contribuyente) — PLANES_CONOCIDOS.vigente (1783000157)
  // pertenece al CUIT VIEJO (30686855860), no a este, así que esos dos tests
  // van a dejar de encontrar el plan hasta que se confirme/actualice.
  conPlan: {
    cuit: '27236036044',
    nombre: 'EMPRESA CON PLAN SA',
  },
  // Contribuyente con deuda SIN plan activo — para probar acogimiento
  sinPlan: {
    cuit: '30686855860',      // ← reemplazá
    nombre: 'CONTRIBUYENTE SIN PLAN',
  },
  // Contribuyente sin deuda — para validar mensajes de "sin obligaciones"
  sinDeuda: {
    cuit: '30604731018',      // CUIT del token por defecto
    nombre: 'USUARIO PRUEBA',
  },
  // Contribuyente dedicado a la norma 890/MHFGC/20 — provisto por el
  // usuario 2026-09-16. Esta norma tiene una regla de negocio que 461/AGIP/25
  // no tiene: exige "cancelación de obligaciones tributarias en los 90 días
  // corridos previos" (ver memoria pfp-roadmap-fases) — ningún CUIT usado
  // hasta ahora en el resto de la suite la cumple. Este SÍ la cumple,
  // confirmado real: acogimiento generado con éxito (ver PLANES_CONOCIDOS.
  // plan890 más abajo). Impuesto: IIBB - Convenio Multilateral (tax 2).
  // 2026-12-16: 20226452614 quedó bloqueado por la regla de 90 días en tax 2 →
  // 30686855860 (tax 2 habilitado en la 890, 5 períodos 2023/02 y 2025/08–11).
  con890: {
    cuit: '30686855860',
    impuesto: 'IIBB - Convenio Multilateral',
  },
};

// ─── Configuración del token de login ────────────────────────────────────────
const SIGN_CCT = 'eRZ2xq6a0bAirY+CvHbcFgmNGCqmN+g9iBywKvN2RpdLGjz67zqKNf9C78JQh3sNtpwNfVdc6JIS43jC0jjDcnKqB5nfd/+P753gMz7DFbhLJkh5kzdJ2I9wAC/fxXgoxi940qXBHtZkg+h/QNNMQSnIi1ZtS90vtO5wKWYQDwM=';
const CUIT_AUTENTICADO = '30686855860';

// ─── Ambientes de la API PFP (Fase 2 — lib/pfpApiClient.js) ──────────────────
// Host/protocolo documentados por la herramienta HTML de trabajo del usuario
// ("pfp_flujo_completo (26).html", no versionada — ver memoria pfp-api-endpoints),
// que la describe como ya validada en vivo contra el ambiente real.
// ⚠ SIN CONFIRMAR TODAVÍA por esta suite: el único tráfico observado en vivo en
// esta sesión pegó a "https://api-cct-qa.agip.gob.ar" (sin ".apps.ocp-test-hc"),
// para un endpoint distinto (ObtenerDeudasParaAcogerNuevo2025, llamado por el
// frontend del portal). Podrían ser dos gateways al mismo backend. Confirmar
// con tests/api/TC_API_000_smoke.spec.js antes de asumir que esto es correcto.
// 2026-08-13: primer intento con host "api-cct-{a}.apps.ocp-test-hc.agip.gob.ar"
// sobre HTTPS devolvió el 503 genérico de OpenShift "Application is not
// available" — falsa alarma. El usuario volvió a pasar la herramienta HTML de
// trabajo ("pfp_flujo_completo (26).html") y confirma que TODOS los hosts son
// justo ese patrón "apps.ocp-test-hc.agip.gob.ar", pero sobre **HTTP, no
// HTTPS** (igual que AMBIENTES/AMBIENTES_AGENTE de más arriba, que también son
// http://). El 503 era el router de OpenShift respondiendo con su página por
// defecto porque esas rutas no tienen TLS configurado — probarlas por HTTPS
// pega contra el vhost por defecto del router, no contra el servicio real.
// Confirmado en vivo con TC_API_000_smoke.spec.js tras el cambio. "publicador"
// conecta bien (DNS + TCP ok) pero GenerarCancelaciones específicamente tardó
// 30s+ y devolvió 504 Gateway Timeout por curl directo — es un batch pesado
// (probablemente recorre todos los planes elegibles del ambiente, no uno
// puntual), no un host equivocado. Los métodos que la llaman en
// lib/pfpApiClient.js usan un timeout explícito más generoso por esto.
const AMBIENTES_API = {
  qa: {
    cct:        'http://api-cct-qa.apps.ocp-test-hc.agip.gob.ar',
    publicador: 'http://api-publicador-qa.apps.ocp-test-hc.agip.gob.ar',
    txsapi:     'http://txsapi-txs-core-qa.apps.ocp-test-hc.agip.gob.ar',
  },
  'qa-av': {
    cct:        'http://api-cct-qa-av.apps.ocp-test-hc.agip.gob.ar',
    publicador: 'http://api-publicador-qa-av.apps.ocp-test-hc.agip.gob.ar',
    txsapi:     'http://txsapi-txs-core-qa-av.apps.ocp-test-hc.agip.gob.ar',
  },
};

// ─── Parámetros reales del PFP (Plan de Facilidades de Pago / Moratoria) ─────
// Extraídos de la parametría oficial del sistema
const PFP = {
  // Planes de moratoria vigentes
  planes: {
    PLAN_890:   '890/MHFGC/20',     // Plan general (hasta 36 cuotas)
    PLAN_NUEVO: 'nuevo/2025',        // Plan 2025 (hasta 48 cuotas)
    PLAN_4323:  '4323/MHFGC/22',    // Plan 2022 (hasta 6 cuotas)
  },

  // Cantidad máxima de cuotas por plan
  maxCuotas: {
    '890/MHFGC/20': 36,
    'nuevo/2025':    48,
    '4323/MHFGC/22': 6,
    // Confirmado 2026-09-30 en el bundle del portal (obtenerMaximoCuotas) y
    // en Param.Tables → PFP_Cantidad_Cuotas_V1.0.0 (impuesto 20: máximo 6).
    '461/AGIP/25':   48,
  },

  // Impuestos incluidos en los planes (código → nombre)
  impuestos: {
    2:   'Ingresos Brutos (CL)',
    4:   'Inmobiliario ABL',
    7:   'Sellos',
    8:   'Sellos (otro)',
    20:  'IIBB Régimen Simplificado',
    40:  'Automotor',
    281: 'IIBB Convenio Multilateral',
  },

  // Estados posibles del plan
  estadosPlan: ['VIGENTE', 'CANCELADO', 'CA_PENDIENTE', 'CA_ENVIADA_DEBITO',
                'CA_PAGADA', 'CA_RECHAZADA', 'CADUCO', 'NULO', 'REFORMULADO'],

  // Estados posibles de una cuota
  estadosCuota: ['NO_VENCIDA', 'RECHAZADA', 'A_REHABILITAR',
                 'REHABILITADA', 'PAGADA', 'ANULADA', 'REFORMULADA'],

  // Conceptos de deuda incluibles en un plan
  conceptos: {
    1: 'CAPITAL',
    2: 'INTERES RESARCITORIO',
    3: 'INTERES PUNITORIO',
    4: 'RETARDO',
    5: 'MULTA AUTOMATICA',
    6: 'MULTA FORMAL',
    7: 'MULTA MATERIAL',
  },

  // Tipos de deuda
  tiposDeuda: ['Administrativa', 'Judicial'],

  // Universos
  universos: ['MASIVO', 'GRANDE'],
  
};
// ─── Portal Agente ────────────────────────────────────────────────────────────
const AGENTE = {
  usuario: 'sistema',
  perfiles: {
    AgentePFP:  'AgentePFP',
    Consultor:  'Consultor',
    AgenteRec:  'AgenteRec',   // ← agregar esta línea
    AgenteN1_2: 'AgenteN1_2',
    AgenteN2_2: 'AgenteN2_2',
    AgenteN3_2: 'AgenteN3_2',
    MonitorIT:  'Monitor IT',
  },
};

const SIGN_AGENTE = 'hbx9zff2MNCa/s3DvvECFPv60gsSoNNVtlpQim5Xq/qk3Z4KVesCnjonER6X52/PBiWIxWE4jC2kn3N5hxuzxpRtXxa/LPQM8WqTVjOOjpdaBzwMqm5A+Zwn4SLsG6laALYP8TLgZ/FmEtOgH5ju8weJpG4dqAerPsKokiiv/f8=';

// ─── Planes conocidos para pruebas post-acogimiento (Fase 1 — F3005/F3006/F3007/F3013) ─────
// Estos tests necesitan un Nro. de solicitud real de un plan ya existente en el estado
// correspondiente (no se puede fabricar en el momento sin la capa API de Fase 2).
// Completar con datos reales de QA_HOMO — los tests que los usan se saltean solos
// (test.skip) mientras estos campos queden en null.
const PLANES_CONOCIDOS = {
  // ⚠ 2026-08-21: CONSUMIDO — corrida completa TC_REG_009 → F3010 → TC_REG_011
  // → TC_REG_010 → F3003, las 5 PASS, quedó CADUCO al final (a propósito, por
  // F3003). Pedirle al usuario un plan VIGENTE nuevo antes de reusar
  // F3005/F3007/F3010. Recordar: el próximo plan puede pertenecer a
  // CUIT_AUTENTICADO O a CONTRIBUYENTES.conPlan.cuit según de dónde salga —
  // confirmar el idPerson real en Mongo antes de asumir cuál usar.
  vigente: '1543000155',
  // Histórico — 1523073088 (4 cuotas, CUIT 27236036044) y 1543000155 (3
  // cuotas, CUIT 30686855860): ambos quedaron CADUCO
  // validando F3003 el 2026-08-21 (PASS real).
  // Histórico — 1523073086 (1 cuota) y 1523073087 (6 cuotas): generados en el
  // mismo intento de esta sesión, insuficientes/de más para F3012/F3003 —
  // reemplazados por 1523073088 (4 cuotas exactas). 1783000157 (CUIT viejo
  // 30686855860): provisto por el usuario el 2026-08-19, dejó de servir el
  // 2026-08-20 cuando CONTRIBUYENTES.conPlan.cuit pasó a 27236036044.
  // Histórico — 1783000149 (CUIT 30686855860, impuesto "Sellos - AR RELIT"):
  // usado 2026-08-13 para validar el flujo de Cancelación Anticipada COMPLETO de
  // verdad (Fase 2). Secuencia real: F3010 (pago cuota 1) → F3005 (CA real, UI) →
  // F3009 (débito CA) → pago CA → CA_PAGADA. El cierre final (F3008,
  // GenerarCancelaciones → estado CA) quedó bloqueado — GenerarCancelaciones NO
  // es un endpoint puntual, procesa TODOS los planes con cuotas pagas del
  // ambiente, por eso el 504 (confirmado por el usuario, no es transitorio).
  // Planes reales CADUCO/NULO, mismo CUIT 30686855860.
  // ⚠ Si se corre el flujo de reversa hasta el final (Continuar → Confirmar), el plan pasa
  // a VIGENTE de verdad y deja de servir como fixture CADUCO/NULO — pedir un reemplazo si eso pasa.
  // caduco: 1543000153 — CONFIRMADO REAL en QA_HOMO el 2026-08-19 (reemplaza al
  // anterior 1523072913, que solo estaba confirmado en DEV20). Generado por Fase 2
  // 100% vía API: F3010 pagó la cuota 1, F3010 rechazó cuota 2 y cuota 3, se
  // backdatearon a mano (Mongo, Tracers.TracerInstance) las fechas de cuota 2/3 a
  // abril/mayo 2026, y GenerarCaducidadPorSolicitud (F3003 puntual, ver
  // lib/pfpApiClient.js) confirmó el plan CADUCO de verdad. Ver memoria
  // pfp-roadmap-fases para el detalle completo del proceso.
  // ⚠ 2026-09-03: CONSUMIDO — se confirmó ReversarCaducidades real (API,
  // hallazgo nuevo, ver memoria pfp-roadmap-fases/pfp-formularios-catalogo)
  // sobre este plan para validar F3006 por API. Quedó VIGENTE, con las
  // cuotas 2 y 3 rotas (RECHAZADA/RECHAZADO, vencimientos ya pasados) — la
  // reversa NO redistribuye cuotas (F3015/F3016 no son un efecto colateral
  // automático). Pedir un plan CADUCO nuevo antes de reusar F3006/F3016.
  // 2026-12-16: 1523073148 (stock del 16/10, CUIT 27236036044, 6 cuotas: c1 PAGADA, c2/c3
  // A_REHABILITAR) caducado con GenerarCaducidadPorSolicitud (publicador qa-av, fecha futura
  // 2027-05-25). Compartido por los dos ambientes: el test de UI no confirma la reversa.
  caduco: '1523073148', // → F3006 Reversa de Caducidad (Portal Agente o API ReversarCaducidades)
  // nulo: reemplazo provisto por el usuario el 2026-08-12 — el anterior (1523072944) se
  // consumió validando F3013 end-to-end y quedó VIGENTE. Mismo cuidado: si TC_AGPFP_008
  // corre hasta el final, este número también queda VIGENTE y hay que pedir otro reemplazo.
  nulo: '1523000121',
  // Plan real en estado CA_PENDIENTE (necesario para probar F3009 solo, sin
  // tener que rehacer todo el flujo F3005 real cada vez) — sin completar
  // todavía. tests/regression/pfp-api/F3009_debito_ca.spec.js se saltea solo.
  caPendiente: null,
  // Plan dedicado a F3012 (rehabilitar cuota) — separado de `vigente` a
  // propósito: GenerarDebitoCuotaPorSolicitud solo persiste algo real para
  // cuotas dentro de una ventana de anticipación corta (confirmado empírico:
  // una cuota que vence en diciembre no generó débito real pese a responder
  // 200; una que vence en noviembre sí).
  // ⚠ Histórico: 1523073090 (2 cuotas) quedó CONSUMIDO 2026-08-20 — se usó por
  // error la CUOTA 1 para el doble rechazo, lo que disparó F3011 (Nulidad
  // automática) del plan ENTERO (VIGENTE → NULO, confirmado real en Mongo,
  // mismo timestamp que el rechazo). Regla operativa: F3012 SIEMPRE debe usar
  // cuota 2 en adelante, nunca cuota 1 — ver memoria pfp-roadmap-fases y
  // pfp-formularios-catalogo.
  // Plan nuevo provisto por el usuario 2026-08-21 — CUIT 30686855860
  // (CUIT_AUTENTICADO, NO CONTRIBUYENTES.conPlan.cuit), VIGENTE, 3 cuotas
  // NO_VENCIDA. Se usa cuota 2 para el doble rechazo.
  paraRehabilitar: '1543000154',
  // Plan dedicado a F3002 (Cancelación normal) — 1 sola cuota, para que
  // "pagar todas las cuotas" sea trivial (un solo F3010). Generado 2026-08-20
  // vía flujo E2E real (TC_REG_008), VIGENTE, CUIT 27236036044
  // (CONTRIBUYENTES.conPlan.cuit), cuota 1 sin pagar.
  paraCancelar: '1523073086',
  // Plan dedicado a F3005 real + F3009 + F3008 (Cancelación Anticipada
  // completa).
  // ⚠ 2026-08-24: NO reusar un plan que haya tenido actividad de F3012
  // (rehabilitar cuota) — confirmado por el usuario que el sistema bloquea
  // F3005 si CUALQUIER cuota del plan tiene un débito pendiente/en proceso,
  // no solo la cuota 1. `1543000154` (usado para paraRehabilitar) falló por
  // eso: la cuota 2 rehabilitada seguía con un débito en curso, no por el
  // tiempo transcurrido desde el pago de la cuota 1. Usar SIEMPRE un plan
  // nuevo, sin ninguna otra cuota tocada, dedicado solo a este flujo.
  // ⚠ 1523073096 (1 sola cuota) NO sirve — confirmado real: con 1 cuota, tras
  // pagarla no queda nada para cancelar y el portal bloquea con "No existen
  // cuotas adeudadas". El usuario confirmó que F3005 (CA) necesita un plan de
  // AL MENOS 3 cuotas.
  // ⚠ 2026-09-18: 1523073097 quedó CONSUMIDO (CA_PAGADA, ciclo completo ya
  // corrido) — reemplazado por 1523073120 (3 cuotas, mismo CUIT). Ciclo real
  // confirmado de nuevo: F3010 (pago cuota 1) → F3005 (CA_PENDIENTE) → F3009
  // (CA_ENVIADA_DEBITO) → F3008 (CA_PAGADA, importe $16.693,36).
  // Hallazgo nuevo de paso: al generar este plan, **6 cuotas dio un error
  // real de negocio** — "Con 6 cuotas, el plan no alcanza el importe
  // mínimo." (la deuda disponible era ~$36.000; dividida en 6 no llega al
  // mínimo por cuota) — hubo que usar 3 cuotas en su lugar. La cantidad de
  // cuotas máxima utilizable depende del monto de deuda disponible en el
  // momento, no es un número fijo — tenerlo en cuenta al fabricar planes
  // nuevos para CA.
  // ⚠ 2026-09-22: 1523073120 quedó CONSUMIDO (CA_PAGADA de nuevo) —
  // reemplazado por 1523073123 (3 cuotas, mismo CUIT). Ciclo confirmado
  // real otra vez: F3010 (pago cuota 1, transaction 654024) → F3005
  // (CA_PENDIENTE) → F3009 (CA_ENVIADA_DEBITO, transaction 654026) → F3008
  // (CA_PAGADA, transaction 654027, importe $16.247,16).
  paraCancelacionAnticipada: '1523073123',
  // Plan dedicado a F3011 (Nulidad automática) + F3013 vía API
  // (ReversarNulidades) — generado 2026-09-08 vía UI (VIGENTE, 3 cuotas, CUIT
  // 27236036044/CONTRIBUYENTES.conPlan.cuit), a propósito SEPARADO de
  // PLANES_CONOCIDOS.nulo (que el usuario pidió no tocar sin confirmar de
  // nuevo). Confirmado real: 1 solo rechazo de cuota 1 (F3010 incorrecto)
  // dispara F3011 (VIGENTE→NULO automático) → ReversarNulidades revierte a
  // VIGENTE real (transaction 647239). ⚠ Igual que ReversarCaducidades, esto
  // NO redistribuye la cuota (queda RECHAZADA para siempre, ver
  // pfp-formularios-catalogo) — no repetible indefinidamente: una vez
  // consumida la cuota 1, este plan ya no sirve para volver a disparar F3011
  // (sí se puede seguir reversando el mismo NULO si algo lo vuelve a nulificar).
  // ⚠ 1523073109 quedó CONSUMIDO por TC_REG_F3011_001 (cuota 1 ya RECHAZADA,
  // plan VIGENTE de nuevo) — reemplazado 2026-09-09 por 1523073113 (mismo
  // origen/CUIT, generado vía UI, VIGENTE, 3 cuotas, cuota 1 sin tocar) para
  // dar lugar a tests/regression/pfp-api/F3013_reversa_nulidad_por_solicitud.spec.js.
  paraNulidad: '1523073113',
  // Planes provistos por el usuario 2026-09-08, dejados a propósito en 3
  // puntos distintos del ciclo de estados de la CA (Cancelación Anticipada)
  // — CUIT 27236036044/CONTRIBUYENTES.conPlan.cuit. Confirmado real en Mongo,
  // ver memoria pfp-formularios-catalogo (sección "Ciclo de estados de la
  // Cancelación Anticipada").
  // ⚠ 2026-09-09: CONSUMIDOS por tests/regression/pfp-api/F3009_ciclo_
  // rechazo_rehabilitacion_ca.spec.js — cada uno avanzó un paso real más:
  // paraCAEnviadaDebito (1523073103) → CA_RECHAZADA
  // paraCARechazada (1523073102) → CA_REHABILITADA
  // paraCARehabilitada (1523073104) → CA_PAGADA (ciclo cerrado del todo)
  // Pedir planes nuevos en cada estado si se necesita volver a correr estos
  // tests — no quedan disponibles tal cual.
  paraCAEnviadaDebito: '1523073103',
  paraCARechazada: '1523073102',
  paraCARehabilitada: '1523073104',
  // ⚠ 2026-09-16: CONSUMIDO por la reformulación (ver plan890Reformulado
  // abajo) — quedó REFORMULADO (cuotas 1/2/3 todas REFORMULADA/REFORMULADO,
  // incluida la 1 que ya estaba PAGADA). Ya no sirve como plan890 "normal".
  // Prefijo de solicitud propio (2223... en vez de 1523/1543/1783) — 890
  // tiene su propio esquema de numeración. Interés condonado 0% (a
  // diferencia de 461, que veníamos viendo con 70%) — no asumir que las
  // reglas de condonación de 461 aplican igual acá.
  // ⚠ REFORMULADO (consumido, ver plan890Reformulado abajo).
  plan890: '2223000121',
  // ⚠ 2026-09-16: REFORMULADO también (consumido por la corrida real de
  // TC_REG_REFORMULAR_001, ver tests/regression/pfp/
  // F3001_reformulacion_890_a_461.spec.js) — generó el plan 1523073118
  // (461, VIGENTE). Reemplazado por 2223000124 — quedan 2 de repuesto
  // (2223000124 actual, 2223000125 de más reserva), mismo estado: VIGENTE,
  // cuota 1 PAGADA, 3 cuotas, CUIT con890 (nacieron de corridas de debug
  // del fallback de auto-fabricación del test, que se sacó del código
  // final por gastar períodos de deuda reales en cada intento fallido).
  plan890Alternativo: '2223000124',
  // Plan generado por la REFORMULACIÓN real del plan890 (2223000121) hacia
  // 461/AGIP/25 — confirmado real 2026-09-16. VIGENTE, 3 cuotas nuevas
  // (NO_VENCIDA), $206.519,62 total (con 70% de condonación aplicado sobre
  // la deuda pendiente del plan viejo, aunque el 890 original tenía 0%
  // condonado — la reformulación aplica SU PROPIA regla de condonación,
  // no hereda la del plan de origen).
  plan890Reformulado: '1523073116',
};

// ─── Planes por ambiente ─────────────────────────────────────────────────────
// QA_AV y QA_HOMO comparten Mongo: un plan que un test CONSUME (F3003/F3010 sobre
// vigente, F3011/F3013 sobre paraNulidad, el ciclo de CA, la reformulación 890)
// quedaría gastado para el otro ambiente. Cada ambiente tiene los suyos y pisan
// los valores de arriba. Preparados 2026-12-16 (reports/datos-regresion-2026-12-16/):
// 461 de 3 cuotas del CUIT de ejecución 20245605677 y 890 de 30686855860 (con890).
// Los tests leen el CUIT dueño del plan desde Mongo (cuitDelPlan), no uno fijo.
const PLANES_POR_AMBIENTE = {
  QA_AV: {
    vigente: '1523073237',             // VIGENTE, 3 cuotas sin tocar
    paraCancelar: '1523073251',        // 1 cuota VIGENTE (CUIT 27191402451) — el 1523073086 ya está CANCELADO
    paraNulidad: '1523073238',         // VIGENTE, cuota 1 NO_VENCIDA
    paraCAEnviadaDebito: '1523073239', // CA_ENVIADA_DEBITO
    paraCARechazada: '1523073240',     // CA_RECHAZADA
    paraCARehabilitada: '1523073241',  // CA_REHABILITADA
    plan890Alternativo: '2223000129',  // 890 VIGENTE, cuota 1 PAGADA
  },
  QA_HOMO: {
    vigente: '1523073242',
    paraNulidad: '1523073243',
    paraCAEnviadaDebito: '1523073246',
    paraCARechazada: '1523073245',
    paraCARehabilitada: '1523073244',
    plan890Alternativo: '2223000130',
  },
};
Object.assign(PLANES_CONOCIDOS, PLANES_POR_AMBIENTE[AMBIENTE]);

// Expediente estándar a usar siempre en las Reversas (F3006/F3013) — provisto por el usuario y
// validado end-to-end en QA_HOMO el 2026-08-12 (flujo F3013 completo, ver PLANES_CONOCIDOS.nulo).
// ⚠ Completar el formulario con estos datos y confirmar hasta el final SÍ ejecuta la reversa
// de verdad (el plan pasa a VIGENTE) — ver PLANES_CONOCIDOS.caduco arriba.
const EXPEDIENTE_REVERSA = {
  tipoActuacion: 'EXPEDIENTES', // texto real de la opción del dropdown, en mayúsculas
  anio: '2022',
  numero: '00146527',
  ente: 'GCABA',
  reparticion: 'DGR',
};

// ─── Regresión Portal Contribuyente / Agente (planilla "Casos Regresión") ───
// Perfiles de contribuyente de los casos REG-NACHO. Se pueden pisar por .env
// (REG_CUIT_<CLAVE>=cuit). Una clave sin CUIT deja sus escenarios en skip.
// 30686855860 (AR CAP SRL): deuda en IIBB CL/CM/AR y Sellos, saldo a favor en
// CM y CL, DDJJ con faltas — relevado en QA_AV el 2026-12-22.
const CUITS_REGRESION = Object.fromEntries(Object.entries({
  conDeudaYSaldoAFavor: '30686855860',
  conDeudaVariosImpuestos: '30686855860',
  conDDJJPresentadas: '30686855860',
  conSaldoAFavor: '30686855860',   // SAF en IIBB CM (21 períodos) y CL (3)
  sinSaldoAFavor: '20245605677',   // Compensar Saldo: "No tenés obligaciones con saldo a favor para Compensar."
  ddjjAlDia: '30655116512',        // planilla: EDESUR, al día, Compañías Eléctricas
  ddjjConFaltas: '20938942855',    // planilla: con faltas mensuales (IIBB CL + Sellos AR)
  conCreditoMicrocentro: '30686855860', // la Devolución SAF lo rechaza por "crédito microcentro otorgado" (2026-12-22)
  conPartidasABL: '',
  conPatentesAutomotor: '',
  conVep: '',                      // Portal Agente > VEP: AR CAP SRL no tiene VEP en QA_AV (2026-12-22)
  conDevolucionSaf: '',            // Devolución SAF habilitada: saldo a favor IIBB, sin planes vigentes ni crédito Microcentro
  safConPlanesVigentes: '20938942855', // saldo a favor $ 127.946 y 27 planes VIGENTES: Devolución SAF "Existen Planes de pago vigentes"
}).map(([clave, cuit]) => [clave, process.env['REG_CUIT_' + clave.replace(/[A-Z]/g, m => '_' + m).toUpperCase()] || cuit]));

module.exports = { CUITS_REGRESION, AMBIENTE, AMBIENTE_API, AMBIENTES, AMBIENTES_AGENTE, AMBIENTES_API, CONTRIBUYENTES, CUITS_EJECUCION, SIGN_CCT, CUIT_AUTENTICADO, PFP, AGENTE, SIGN_AGENTE, PLANES_CONOCIDOS, EXPEDIENTE_REVERSA };