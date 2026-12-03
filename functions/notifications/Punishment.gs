/************************************************************
 * TRADY - NOTIFICACION DE PENALIZACIONES
 *
 * ARCHIVO: Penalizaciones.gs  (archivo NUEVO)
 *
 * Detecta cuando users.punishment SUBE, sea cual sea el origen:
 *   - Préstamo vencido (applyExpiredLoanPenalties / devolución tardía)
 *   - Incidencia con penalización (admin)
 *   - Suma manual desde la ficha del usuario (admin)
 *
 * Firestore: SOLO LECTURA.
 * Guarda en ScriptProperties el último nº de penalizaciones
 * notificado por usuario: TRADY_PUNISH_<userId>
 ************************************************************/

const PENALIZACIONES_MAX = 3;

function textoPenalizaciones(n) {
  return n <= PENALIZACIONES_MAX ? n + " de " + PENALIZACIONES_MAX : String(n);
}

function enviarCorreoSinDuplicado(destinatario, tipo, datos) {
  const plantilla = obtenerContenidoPlantilla(tipo, datos);

  MailApp.sendEmail({
    to: destinatario,
    subject: plantilla.subject,
    body: plantilla.text,
    htmlBody: plantilla.html,
    name: "Trady",
  });
}

function procesarPenalizacionesUsuarios(users, startAt) {
  const properties = PropertiesService.getScriptProperties();

  users.forEach((u) => {
    const user = u.data;

    const key = "TRADY_PUNISH_" + u.id;

    const actual = Number(user.punishment || 0);

    const guardado = properties.getProperty(key);

    // Primera vez que vemos al usuario.
    // - Usuarios anteriores a la instalación: se toma su valor actual
    //   como punto de partida (no se avisa de penalizaciones antiguas).
    // - Usuarios creados después de la instalación: se parte de 0.
    if (guardado === null) {
      const esNuevo = u.createTime && u.createTime >= startAt;

      if (!esNuevo || actual === 0) {
        properties.setProperty(key, String(actual));
        return;
      }
    }

    const previo = guardado === null ? 0 : Number(guardado);

    // Sin cambios.
    if (actual === previo) {
      return;
    }

    // El admin ha restado penalizaciones: solo actualizamos el contador.
    if (actual < previo) {
      properties.setProperty(key, String(actual));
      return;
    }

    // Han subido las penalizaciones -> avisar.
    const destinatario = String(user.email || "").trim();

    if (!correoValido(destinatario)) {
      properties.setProperty(key, String(actual));
      return;
    }

    const bloqueado = actual >= PENALIZACIONES_MAX;

    const datos = {
      nombre: obtenerNombreUsuario(user),

      penalizaciones: textoPenalizaciones(actual),

      mensajeExtra: bloqueado
        ? "Has alcanzado " +
          PENALIZACIONES_MAX +
          " penalizaciones, por lo que tu cuenta queda bloqueada."
        : "Recuerda: si llegas a " +
          PENALIZACIONES_MAX +
          " penalizaciones, tu cuenta será bloqueada. Te quedan " +
          (PENALIZACIONES_MAX - actual) +
          " antes de que ocurra.",
    };

    try {
      enviarCorreoSinDuplicado(
        destinatario,
        bloqueado ? "bloqueo" : "penalizacion",
        datos,
      );

      // Solo se guarda si el envío no ha fallado (se reintenta en el siguiente ciclo).
      properties.setProperty(key, String(actual));

      Logger.log("Aviso de penalización (" + actual + ") -> " + destinatario);
    } catch (error) {
      Logger.log(
        "Error enviando penalización a " + destinatario + ": " + error.message,
      );
    }
  });
}

/************************************************************
 * PRUEBAS (no leen ni escriben Firestore)
 ************************************************************/

function probarPlantillaPenalizacionNueva() {
  const original = DATOS_PRUEBA;

  enviarCorreoPruebaConDatos("penalizacion", {
    nombre: "Paula",
    penalizaciones: textoPenalizaciones(2),
    mensajeExtra:
      "Recuerda: si llegas a 3 penalizaciones, tu cuenta será bloqueada. " +
      "Te quedan 1 antes de que ocurra.",
  });
}

function probarPlantillaBloqueoNuevo() {
  enviarCorreoPruebaConDatos("bloqueo", {
    nombre: "Paula",
    penalizaciones: textoPenalizaciones(3),
    mensajeExtra:
      "Has alcanzado 3 penalizaciones, por lo que tu cuenta queda bloqueada.",
  });
}

function enviarCorreoPruebaConDatos(tipo, datos) {
  const plantilla = obtenerContenidoPlantilla(tipo, datos);

  MailApp.sendEmail({
    to: EMAIL_PRUEBA,
    subject: "[PRUEBA TRADY] " + plantilla.subject,
    body: plantilla.text,
    htmlBody: plantilla.html,
    name: "Trady",
  });
}

/************************************************************
 * APLICACION AUTOMATICA DE PENALIZACIONES POR PRESTAMO VENCIDO
 *
 * Replica applyExpiredLoanPenalties() de la app:
 *   si loan.actived === true, no tiene late_penalty_applied
 *   y now > return_grace_deadline  ->
 *     users.punishment += 1, users.blocked, users.last_penalty_loan_id
 *     loans.late_penalty_applied = true
 *
 * ATENCION: esto ESCRIBE en Firestore (única excepción al modo
 * solo lectura). Es seguro frente a la app: ambos cambios van en
 * un solo commit atómico con precondición de updateTime, de modo
 * que si el préstamo o el usuario cambian entre la lectura y la
 * escritura (p. ej. el alumno devuelve justo entonces), se aborta.
 * Se aplica como máximo 1 penalización por usuario y ciclo.
 ************************************************************/

function aplicarPenalizacionesVencidas(loans, users) {
  const token = ScriptApp.getOAuthToken();

  const now = new Date();

  const usersMap = new Map(users.map((u) => [u.id, u]));

  const penalizadosEnCiclo = new Set();

  const docBase =
    "projects/" +
    CONFIG.PROJECT_ID +
    "/databases/" +
    CONFIG.DATABASE +
    "/documents/";

  loans.forEach((loan) => {
    const d = loan.data;

    if (
      d.actived !== true ||
      d.late_penalty_applied === true ||
      !d.id_user ||
      penalizadosEnCiclo.has(d.id_user)
    ) {
      return;
    }

    const grace = fechaValida(d.return_grace_deadline);

    // Préstamos antiguos sin plazo guardado: los gestiona la app.
    if (!grace || now <= grace) {
      return;
    }

    const user = usersMap.get(d.id_user);

    if (!user || !user.updateTimeRaw || !loan.updateTimeRaw) {
      return;
    }

    const nuevo = Number(user.data.punishment || 0) + 1;

    const body = {
      writes: [
        {
          update: {
            name: docBase + "users/" + user.id,
            fields: {
              punishment: { integerValue: String(nuevo) },
              blocked: { booleanValue: nuevo >= PENALIZACIONES_MAX },
              last_penalty_loan_id: { stringValue: loan.id },
            },
          },
          updateMask: {
            fieldPaths: ["punishment", "blocked", "last_penalty_loan_id"],
          },
          currentDocument: { updateTime: user.updateTimeRaw },
        },
        {
          update: {
            name: docBase + "loans/" + loan.id,
            fields: { late_penalty_applied: { booleanValue: true } },
          },
          updateMask: { fieldPaths: ["late_penalty_applied"] },
          currentDocument: { updateTime: loan.updateTimeRaw },
        },
      ],
    };

    const response = UrlFetchApp.fetch(
      "https://firestore.googleapis.com/v1/projects/" +
        CONFIG.PROJECT_ID +
        "/databases/" +
        CONFIG.DATABASE +
        "/documents:commit",
      {
        method: "post",
        contentType: "application/json",
        headers: { Authorization: "Bearer " + token },
        payload: JSON.stringify(body),
        muteHttpExceptions: true,
      },
    );

    if (response.getResponseCode() === 200) {
      penalizadosEnCiclo.add(d.id_user);

      Logger.log(
        "Penalización por vencimiento aplicada: préstamo " +
          loan.id +
          " -> usuario " +
          d.id_user +
          " (" +
          nuevo +
          ")",
      );
    } else {
      // 400/409 por precondición = alguien modificó el doc: se reintenta luego.
      Logger.log(
        "No se aplicó la penalización del préstamo " +
          loan.id +
          ": " +
          response.getContentText(),
      );
    }
  });
}
