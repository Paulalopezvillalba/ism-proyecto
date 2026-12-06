/************************************************************
 * TRADY - SISTEMA AUTOMATICO DE NOTIFICACIONES
 *
 * ARCHIVO: Notificaciones.gs
 *
 * Firestore: LECTURA (y una única escritura: la penalización
 *            por préstamo vencido, ver Penalizaciones.gs)
 * Correo: MailApp
 * Duplicados: ScriptProperties
 * Ejecucion: cada minuto
 *
 * Destinatarios: exclusivamente users.email (@uco.es)
 *
 * El diseño de los correos se encuentra en Plantillas.gs
 * Los avisos de penalización están en Penalizaciones.gs
 ************************************************************/

/************************************************************
 * 1. CONFIGURACION GENERAL
 ************************************************************/

const CONFIG = {
  PROJECT_ID: "trady-61c17",
  DATABASE: "(default)",
  INTERVAL_MINUTES: 1,
  REMINDER_HOURS: 24,
  TIMEZONE: "Europe/Madrid",
};

const BASE_URL =
  "https://firestore.googleapis.com/v1/projects/" +
  CONFIG.PROJECT_ID +
  "/databases/" +
  CONFIG.DATABASE +
  "/documents/";

/************************************************************
 * 2. INSTALACION AUTOMATICA
 ************************************************************/

function instalarNotificaciones() {
  const properties = PropertiesService.getScriptProperties();

  if (!properties.getProperty("TRADY_START_AT")) {
    properties.setProperty("TRADY_START_AT", new Date().toISOString());
  }

  // Eliminar triggers anteriores para evitar duplicados.
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === "procesarNotificaciones") {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  // Crear trigger automático cada minuto.
  ScriptApp.newTrigger("procesarNotificaciones")
    .timeBased()
    .everyMinutes(CONFIG.INTERVAL_MINUTES)
    .create();

  Logger.log("Sistema de notificaciones instalado correctamente.");
}

/************************************************************
 * 3. LECTURA DE FIRESTORE (SOLO GET)
 ************************************************************/

function decodificarValor(value) {
  if (!value) return null;

  if ("stringValue" in value) {
    return value.stringValue;
  }

  if ("integerValue" in value) {
    return Number(value.integerValue);
  }

  if ("doubleValue" in value) {
    return value.doubleValue;
  }

  if ("booleanValue" in value) {
    return value.booleanValue;
  }

  if ("timestampValue" in value) {
    return new Date(value.timestampValue);
  }

  if ("nullValue" in value) {
    return null;
  }

  if ("arrayValue" in value) {
    return (value.arrayValue.values || []).map(decodificarValor);
  }

  if ("mapValue" in value) {
    return decodificarCampos(value.mapValue.fields || {});
  }

  if ("referenceValue" in value) {
    return value.referenceValue;
  }

  return null;
}

function decodificarCampos(fields) {
  const result = {};

  Object.keys(fields).forEach((key) => {
    result[key] = decodificarValor(fields[key]);
  });

  return result;
}

function leerColeccion(nombre) {
  const token = ScriptApp.getOAuthToken();

  let documentos = [];
  let pageToken = null;

  do {
    let url = BASE_URL + nombre + "?pageSize=1000";

    if (pageToken) {
      url += "&pageToken=" + encodeURIComponent(pageToken);
    }

    const response = UrlFetchApp.fetch(url, {
      method: "get",
      headers: {
        Authorization: "Bearer " + token,
      },
      muteHttpExceptions: true,
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        "Error leyendo " + nombre + ": " + response.getContentText(),
      );
    }

    const data = JSON.parse(response.getContentText());

    (data.documents || []).forEach((document) => {
      const parts = document.name.split("/");
      const id = parts[parts.length - 1];

      documentos.push({
        id: id,

        data: decodificarCampos(document.fields || {}),

        createTime: document.createTime ? new Date(document.createTime) : null,

        updateTime: document.updateTime ? new Date(document.updateTime) : null,

        // Marca de tiempo sin redondear (necesaria para las
        // precondiciones de escritura en Penalizaciones.gs).
        updateTimeRaw: document.updateTime || null,
      });
    });

    pageToken = data.nextPageToken || null;
  } while (pageToken);

  return documentos;
}

/************************************************************
 * 4. UTILIDADES
 ************************************************************/

function fechaValida(value) {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

// Calcula el mismo margen de tres días laborables que la app, usando la zona horaria del proyecto.
function calcularFechaFinGracia(limitValue) {
  const limit = fechaValida(limitValue);
  if (!limit) return null;

  const parts = Utilities.formatDate(limit, CONFIG.TIMEZONE, "yyyy-MM-dd").split("-").map(Number);
  const cursor = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12));
  let remaining = 3;

  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }

  const deadlineDay = Utilities.formatDate(cursor, "GMT", "yyyy-MM-dd");
  return Utilities.parseDate(
    deadlineDay + " 23:59:59.999",
    CONFIG.TIMEZONE,
    "yyyy-MM-dd HH:mm:ss.SSS",
  );
}

function obtenerNombreUsuario(user) {
  return [user.name, user.lastname].filter(Boolean).join(" ") || "usuario";
}

function obtenerNombreArticulo(item) {
  return item.name || item.title || item.nombre || "tu artículo";
}

function fechaTexto(date) {
  return Utilities.formatDate(date, CONFIG.TIMEZONE, "dd/MM/yyyy");
}

/************************************************************
 * 5. VALIDACION DE CORREOS
 ************************************************************/

function correoValido(email) {
  return /^[^\s@]+@uco\.es$/i.test(String(email || "").trim());
}

/************************************************************
 * 6. ENVIO DE CORREOS Y CONTROL DE DUPLICADOS
 ************************************************************/

function enviarUnaVez(evento, email, tipo, datos) {
  const destinatario = String(email || "").trim();

  // Comprobar que el destinatario sea de la UCO.
  if (!correoValido(destinatario)) {
    Logger.log("Correo no válido o fuera del dominio UCO para: " + evento);

    return;
  }

  const properties = PropertiesService.getScriptProperties();

  const key = "TRADY_SENT_" + evento;

  // Evitar enviar dos veces la misma notificación.
  if (properties.getProperty(key)) {
    return;
  }

  // Obtener contenido de Plantillas.gs.
  const plantilla = obtenerContenidoPlantilla(tipo, datos);

  // Enviar correo.
  MailApp.sendEmail({
    to: destinatario,

    subject: plantilla.subject,

    body: plantilla.text,

    htmlBody: plantilla.html,

    name: "Trady",
  });

  // Registrar el envío únicamente si MailApp no ha lanzado error.
  properties.setProperty(key, new Date().toISOString());

  Logger.log("Correo enviado: " + evento + " -> " + destinatario);
}

/************************************************************
 * 7. PROCESAMIENTO GENERAL
 ************************************************************/

function procesarNotificaciones() {
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(1000)) {
    Logger.log("Ya hay un proceso ejecutándose.");

    return;
  }

  try {
    const properties = PropertiesService.getScriptProperties();

    const startAt = fechaValida(properties.getProperty("TRADY_START_AT"));

    if (!startAt) {
      throw new Error("Debes ejecutar instalarNotificaciones primero.");
    }

    // Leer las colecciones necesarias.
    const users = leerColeccion("users");
    const loans = leerColeccion("loans");
    const returns = leerColeccion("returns");
    const items = leerColeccion("items");

    // Crear mapas para relacionar documentos.
    const usersMap = new Map(users.map((x) => [x.id, x.data]));

    const itemsMap = new Map(items.map((x) => [x.id, x.data]));

    const now = new Date();

    const reminderLimit = new Date(
      now.getTime() + CONFIG.REMINDER_HOURS * 60 * 60 * 1000,
    );

    // Aplicar penalizaciones de préstamos vencidos (Penalizaciones.gs).
    aplicarPenalizacionesVencidas(loans, users);

    // Procesar préstamos.
    procesarPrestamos(loans, usersMap, itemsMap, now, reminderLimit, startAt);

    // Procesar devoluciones.
    procesarDevoluciones(returns, usersMap, loans, itemsMap, now, startAt);

    // Avisar de penalizaciones nuevas o bloqueo (Penalizaciones.gs).
    procesarPenalizacionesUsuarios(users, startAt);

    Logger.log("Procesamiento completado.");
  } catch (error) {
    Logger.log("ERROR: " + error.message);

    throw error;
  } finally {
    lock.releaseLock();
  }
}

/************************************************************
 * 8. NOTIFICACIONES DE PRESTAMOS
 ************************************************************/

function procesarPrestamos(
  loans,
  usersMap,
  itemsMap,
  now,
  reminderLimit,
  startAt,
) {
  loans.forEach((loan) => {
    const data = loan.data;

    const user = usersMap.get(data.id_user);
    const item = itemsMap.get(data.id_item);

    if (!user || !item || !user.email) {
      return;
    }

    const nombre = obtenerNombreUsuario(user);

    const articulo = obtenerNombreArticulo(item);

    const limitDate = fechaValida(data.limit_date);

    const graceDate = calcularFechaFinGracia(limitDate);

    // 1. NUEVO PRESTAMO

    if (loan.createTime && loan.createTime >= startAt) {
      enviarUnaVez("prestamo_" + loan.id, user.email, "prestamo", {
        nombre: nombre,
        articulo: articulo,
        fechaLimite: limitDate ? fechaTexto(limitDate) : "",
      });
    }

    if (data.actived !== true || !limitDate) {
      return;
    }

    // 2. RECORDATORIO 24 HORAS ANTES

    if (limitDate > now && limitDate <= reminderLimit) {
      enviarUnaVez("recordatorio_" + loan.id, user.email, "recordatorio", {
        nombre: nombre,
        articulo: articulo,
        fechaLimite: fechaTexto(limitDate),
      });
    }

    // 3. PLAZO DE GRACIA AGOTADO

    if (graceDate && now > graceDate) {
      enviarUnaVez("vencido_" + loan.id, user.email, "vencido", {
        nombre: nombre,
        articulo: articulo,
        fechaLimite: fechaTexto(graceDate),
      });
    }
  });
}

/************************************************************
 * 9. NOTIFICACIONES DE DEVOLUCIONES
 *
 * Las penalizaciones y el bloqueo ya NO se avisan aquí:
 * se gestionan en Penalizaciones.gs a partir de users.punishment.
 ************************************************************/

function procesarDevoluciones(
  returns,
  usersMap,
  loans,
  itemsMap,
  now,
  startAt,
) {
  const loansMap = new Map(loans.map((x) => [x.id, x.data]));

  returns.forEach((record) => {
    const data = record.data;

    const user = usersMap.get(data.id_user);

    const loan = loansMap.get(data.id_loan);

    const item = itemsMap.get(data.id_item);

    if (!user || !user.email || !loan || !item) {
      return;
    }

    const nombre = obtenerNombreUsuario(user);

    const articulo = obtenerNombreArticulo(item);

    // 1. NUEVA SOLICITUD DE DEVOLUCION

    if (
      data.status === "PENDING_CONFIRMATION" &&
      record.createTime &&
      record.createTime >= startAt
    ) {
      enviarUnaVez(
        "devolucion_pendiente_" + record.id,
        user.email,
        "devolucion_pendiente",
        {
          nombre: nombre,
          articulo: articulo,
        },
      );
    }

    // 2. DEVOLUCION CONFIRMADA

    if (
      data.status === "CONFIRMED" &&
      record.updateTime &&
      record.updateTime >= startAt
    ) {
      enviarUnaVez(
        "devolucion_confirmada_" + record.id,
        user.email,
        "devolucion_confirmada",
        {
          nombre: nombre,
          articulo: articulo,
        },
      );
    }
  });
}

/************************************************************
 * 10. CONTROL DE CUOTA Y ESTADO
 ************************************************************/

function consultarEstadoNotificaciones() {
  const properties = PropertiesService.getScriptProperties().getProperties();

  const enviados = Object.keys(properties).filter((key) =>
    key.startsWith("TRADY_SENT_"),
  );

  Logger.log("Notificaciones registradas: " + enviados.length);

  Logger.log("Correos restantes hoy: " + MailApp.getRemainingDailyQuota());
}

/************************************************************
 * 11. PRUEBAS INDIVIDUALES DE PLANTILLAS
 *
 * Estas funciones NO leen ni modifican Firestore.
 * Tampoco registran duplicados.
 *
 * Envían un correo de prueba individual por función.
 * (Para penalización y bloqueo con el texto definitivo usa
 *  probarPlantillaPenalizacionNueva y probarPlantillaBloqueoNuevo
 *  de Penalizaciones.gs.)
 ************************************************************/

const EMAIL_PRUEBA = "i32lovip@uco.es";

const DATOS_PRUEBA = {
  nombre: "Paula",

  articulo: "Portátil HP",

  fechaLimite: "05/12/2026",

  penalizaciones: "3 de 3",
};

// 1. PRESTAMO REGISTRADO

function probarPlantillaPrestamo() {
  enviarCorreoPrueba("prestamo");
}

// 2. RECORDATORIO DE DEVOLUCION

function probarPlantillaRecordatorio() {
  enviarCorreoPrueba("recordatorio");
}

// 3. PRESTAMO VENCIDO

function probarPlantillaVencido() {
  enviarCorreoPrueba("vencido");
}

// 4. DEVOLUCION PENDIENTE

function probarPlantillaDevolucionPendiente() {
  enviarCorreoPrueba("devolucion_pendiente");
}

// 5. DEVOLUCION CONFIRMADA

function probarPlantillaDevolucionConfirmada() {
  enviarCorreoPrueba("devolucion_confirmada");
}

// 6. PENALIZACION

function probarPlantillaPenalizacion() {
  enviarCorreoPrueba("penalizacion");
}

// 7. CUENTA BLOQUEADA

function probarPlantillaBloqueo() {
  enviarCorreoPrueba("bloqueo");
}

/************************************************************
 * 12. FUNCION COMUN DE ENVIO DE PRUEBAS
 ************************************************************/

function enviarCorreoPrueba(tipo) {
  const destinatario = String(EMAIL_PRUEBA || "").trim();

  if (!correoValido(destinatario)) {
    throw new Error("El correo de prueba debe pertenecer al dominio @uco.es.");
  }

  try {
    const plantilla = obtenerContenidoPlantilla(tipo, DATOS_PRUEBA);

    MailApp.sendEmail({
      to: destinatario,

      subject: "[PRUEBA TRADY] " + plantilla.subject,

      body: plantilla.text,

      htmlBody: plantilla.html,

      name: "Trady",
    });

    Logger.log("Correo enviado correctamente: " + tipo);

    Logger.log("Destinatario: " + destinatario);
  } catch (error) {
    Logger.log("Error al enviar " + tipo + ": " + error.message);

    throw error;
  }
}

/**
 * Escapa caracteres especiales para utilizarlos
 * de forma segura dentro del HTML de los correos.
 */
function escaparHtml(valor) {
  return String(valor == null ? "" : valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/************************************************************
 * FIN DE NOTIFICACIONES.GS
 ************************************************************/
