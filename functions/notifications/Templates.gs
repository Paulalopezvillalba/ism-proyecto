/************************************************************
 * TRADY - PLANTILLAS DE CORREO
 *
 * ARCHIVO: Plantillas.gs
 *
 * Este archivo contiene exclusivamente:
 * - Identidad visual de Trady.
 * - Colores y estilos.
 * - Textos de las notificaciones.
 * - Estructura HTML.
 * - Generacion del texto plano.
 *
 * No contiene logica de Firestore ni de procesamiento.
 ************************************************************/

/************************************************************
 * 1. IDENTIDAD VISUAL DE TRADY
 ************************************************************/

const TRADY_STYLE = {
  background: "#D2E89F",

  dark: "#28696B",

  teal: "#3C858D",

  aqua: "#80B2B4",

  white: "#FFFFFF",

  text: "#53615D",

  muted: "#737C78",

  border: "#E4E9D7",
};

/************************************************************
 * 2. CONTENIDO DE LAS PLANTILLAS
 ************************************************************/

const PLANTILLAS = {
  // 1. PRESTAMO REGISTRADO

  prestamo: {
    preheader: "Tu préstamo se ha registrado correctamente.",

    etiqueta: "PRÉSTAMO REGISTRADO",

    titulo: "¡Tu préstamo está confirmado!",

    mensaje:
      "Ya tienes tu material registrado en Trady. Recuerda consultar la fecha prevista para devolverlo.",

    estado: "Préstamo registrado correctamente",
  },

  // 2. RECORDATORIO DE DEVOLUCION

  recordatorio: {
    preheader: "Se acerca la fecha de devolución.",

    etiqueta: "RECORDATORIO",

    titulo: "¡Se acerca la fecha de devolución!",

    mensaje:
      "Te recordamos que pronto tendrás que devolver el material que tienes prestado. ¡No lo dejes para el último momento!",

    estado: "Devolución próxima",
  },

  // 3. PRESTAMO VENCIDO

  vencido: {
    preheader: "Ha finalizado el plazo de devolución.",

    etiqueta: "PLAZO AGOTADO",

    titulo: "El plazo de devolución ha terminado",

    mensaje:
      "Ha finalizado el plazo de devolución, incluidos los días adicionales de margen. Contacta con la biblioteca para gestionar tu situación.",

    estado: "Plazo de devolución agotado",
  },

  // 4. DEVOLUCION PENDIENTE

  devolucion_pendiente: {
    preheader: "Hemos recibido tu solicitud de devolución.",

    etiqueta: "DEVOLUCIÓN RECIBIDA",

    titulo: "Hemos recibido tu devolución",

    mensaje:
      "Tu solicitud se ha registrado correctamente. La devolución está pendiente de confirmación.",

    estado: "Pendiente de confirmación",
  },

  // 5. DEVOLUCION CONFIRMADA

  devolucion_confirmada: {
    preheader: "Tu devolución ha sido confirmada.",

    etiqueta: "DEVOLUCIÓN CONFIRMADA",

    titulo: "¡Devolución confirmada!",

    mensaje:
      "La devolución de tu material ha sido confirmada correctamente. ¡Gracias por utilizar Trady!",

    estado: "Material devuelto correctamente",
  },

  // 6. PENALIZACION
  penalizacion: {
    preheader: "Se ha sumado una penalización a tu cuenta.",

    etiqueta: "AVISO DE PENALIZACIÓN",

    titulo: "Tienes una penalización más",

    mensaje: "Se ha sumado una penalización a tu cuenta de Trady.",

    estado: "Penalización aplicada",
  },

  // 7. BLOQUEADO
  bloqueo: {
    preheader: "Tu cuenta de Trady ha sido bloqueada.",

    etiqueta: "CUENTA BLOQUEADA",

    titulo: "Tu cuenta ha sido bloqueada",

    mensaje:
      "Has acumulado el máximo de penalizaciones permitido. Contacta con la biblioteca para obtener más información.",

    estado: "Cuenta bloqueada",
  },
};

/************************************************************
 * 3. UTILIDAD PARA GENERAR FILAS DE DETALLES
 ************************************************************/

function crearFilaDetalle(etiqueta, valor) {
  const c = TRADY_STYLE;

  return `
    <tr>

      <td style="
        padding:12px 14px;
        border-top:1px solid ${c.border};
        color:${c.muted};
        font-size:14px;
      ">
        ${escaparHtml(etiqueta)}
      </td>

      <td style="
        padding:12px 14px;
        border-top:1px solid ${c.border};
        color:${c.dark};
        font-size:14px;
        font-weight:bold;
      ">
        ${escaparHtml(valor)}
      </td>

    </tr>
  `;
}

/************************************************************
 * 4. GENERADOR DE CONTENIDO DE LAS PLANTILLAS
 ************************************************************/

function obtenerContenidoPlantilla(tipo, datos) {
  const c = TRADY_STYLE;

  datos = datos || {};

  // Obtener los datos dinámicos.
  const nombre = escaparHtml(datos.nombre || "usuario");

  const articulo = escaparHtml(datos.articulo || "tu artículo");

  const fechaLimite = escaparHtml(datos.fechaLimite || "");

  const penalizaciones = escaparHtml(datos.penalizaciones || "");

  // Obtener la plantilla correspondiente.
  const plantilla = PLANTILLAS[tipo];

  if (!plantilla) {
    throw new Error("Tipo de plantilla desconocido: " + tipo);
  }

  /**********************************************************
   * 4.1. CONSTRUIR DETALLES
   **********************************************************/

  let detalles = datos.articulo
    ? crearFilaDetalle("Material", datos.articulo)
    : "";

  if (fechaLimite) {
    detalles += crearFilaDetalle("Fecha límite", datos.fechaLimite);
  }

  if (penalizaciones) {
    detalles += crearFilaDetalle(
      "Penalizaciones acumuladas",
      datos.penalizaciones,
    );
  }

  /**********************************************************
   * 4.2. ESTRUCTURA HTML DEL CORREO
   **********************************************************/
  const extraHtml = datos.mensajeExtra
    ? '<br><br><strong style="color:' +
      c.dark +
      ';">' +
      escaparHtml(datos.mensajeExtra) +
      "</strong>"
    : "";

  const html = `

<!DOCTYPE html>

<html lang="es">

<head>

  <meta charset="UTF-8">

  <meta name="viewport"
    content="width=device-width, initial-scale=1.0">

  <title>Notificación Trady</title>

</head>


<body
  bgcolor="${c.background}"
  style="
    margin:0;
    padding:0;
    background-color:${c.background};
    font-family:Arial,'Nunito Sans',sans-serif;
    color:${c.text};
  "
>


  <!-- PREHEADER -->

  <div style="
    display:none;
    font-size:1px;
    color:${c.background};
    line-height:1px;
    max-height:0;
    max-width:0;
    opacity:0;
    overflow:hidden;
  ">

    ${escaparHtml(plantilla.preheader)}

  </div>



  <!-- FONDO GENERAL -->

  <table
    role="presentation"
    width="100%"
    border="0"
    cellpadding="0"
    cellspacing="0"
    bgcolor="${c.background}"
    style="
      width:100%;
      background-color:${c.background};
      border-collapse:collapse;
    "
  >

    <tr>

      <td
        align="center"
        bgcolor="${c.background}"
        style="
          background-color:${c.background};
          padding:30px 12px;
        "
      >


        <!-- CONTENEDOR PRINCIPAL -->

        <table
          role="presentation"
          width="600"
          border="0"
          cellpadding="0"
          cellspacing="0"
          style="
            width:100%;
            max-width:600px;
            border-collapse:separate;
            border-spacing:0;
          "
        >


          <!-- CABECERA -->

          <tr>

            <td
              align="center"
              bgcolor="${c.dark}"
              style="
                background-color:${c.dark};
                padding:28px 20px;
                border-radius:18px 18px 0 0;
              "
            >

              <div style="
                font-family:Georgia,serif;
                font-size:46px;
                font-weight:900;
                color:${c.white};
                letter-spacing:-2px;
                line-height:1.1;
              ">

                trady

              </div>

            </td>

          </tr>



          <!-- CONTENIDO PRINCIPAL -->

          <tr>

            <td
              bgcolor="${c.white}"
              style="
                background-color:${c.white};
                padding:35px 30px 30px;
                border-radius:0 0 18px 18px;
              "
            >


              <!-- SALUDO -->

              <p style="
                margin:0 0 25px;
                font-size:17px;
                font-weight:bold;
                color:${c.dark};
              ">

                ¡Hola, ${nombre}!

              </p>



              <!-- TITULO Y MENSAJE -->

              <table
                role="presentation"
                width="100%"
                border="0"
                cellpadding="0"
                cellspacing="0"
              >

                <tr>

                  <td
                    align="center"
                    style="padding:0 0 10px;"
                  >

                    <span style="
                      color:${c.teal};
                      font-size:11px;
                      font-weight:bold;
                      letter-spacing:1.5px;
                    ">

                      ${escaparHtml(plantilla.etiqueta)}

                    </span>

                  </td>

                </tr>


                <tr>

                  <td
                    align="center"
                    style="padding:0 0 15px;"
                  >

                    <div style="
                      color:${c.dark};
                      font-family:Arial,sans-serif;
                      font-size:27px;
                      font-weight:800;
                      line-height:1.3;
                    ">

                      ${escaparHtml(plantilla.titulo)}

                    </div>

                  </td>

                </tr>


                <tr>

                  <td
                    align="center"
                    style="
                      padding:0 0 25px;
                      color:${c.text};
                      font-size:15px;
                      line-height:1.7;
                    "
                  >

                    ${escaparHtml(plantilla.mensaje)}${extraHtml}

                  </td>

                </tr>

              </table>



              <!-- DETALLES DE LA NOTIFICACION -->

              <table
                role="presentation"
                width="100%"
                border="0"
                cellpadding="0"
                cellspacing="0"
                bgcolor="${c.white}"
                style="
                  width:100%;
                  border:1px solid ${c.border};
                  border-radius:12px;
                  border-collapse:separate;
                  border-spacing:0;
                "
              >


                <!-- CABECERA DE DETALLES -->

                <tr>

                  <td
                    colspan="2"
                    bgcolor="${c.background}"
                    style="
                      background-color:${c.background};
                      padding:15px;
                      color:${c.dark};
                      font-size:12px;
                      font-weight:bold;
                      letter-spacing:1px;
                      border-radius:11px 11px 0 0;
                    "
                  >

                    DETALLES DE TU NOTIFICACIÓN

                  </td>

                </tr>


                <!-- FILAS DINAMICAS -->

                ${detalles}


              </table>



              <!-- ESTADO -->

              <table
                role="presentation"
                width="100%"
                border="0"
                cellpadding="0"
                cellspacing="0"
                style="margin-top:20px;"
              >

                <tr>

                  <td
                    align="center"
                    bgcolor="${c.background}"
                    style="
                      background-color:${c.background};
                      padding:14px 12px;
                      border-radius:10px;
                      color:${c.dark};
                      font-size:13px;
                      font-weight:bold;
                    "
                  >

                    ${escaparHtml(plantilla.estado)}

                  </td>

                </tr>

              </table>



              <!-- DESPEDIDA -->

              <p style="
                margin:27px 0 0;
                text-align:center;
                color:${c.dark};
                font-size:15px;
                font-weight:bold;
              ">

                ¡Gracias por formar parte de Trady!

              </p>


            </td>

          </tr>



          <!-- PIE DEL CORREO -->

          <tr>

            <td
              align="center"
              bgcolor="${c.background}"
              style="
                background-color:${c.background};
                padding:22px 12px;
                color:${c.dark};
                font-size:11px;
                line-height:1.8;
              "
            >

              Este correo se ha generado automáticamente.<br>

              Por favor, no respondas a este mensaje.<br>

              © Trady

            </td>

          </tr>


        </table>


      </td>

    </tr>

  </table>


</body>

</html>

`;

  /**********************************************************
   * 4.3. VERSION DE TEXTO PLANO
   **********************************************************/

  const texto =
    "Hola " +
    (datos.nombre || "usuario") +
    ",\n\n" +
    plantilla.titulo +
    "\n\n" +
    plantilla.mensaje +
    "\n\n" +
    (datos.mensajeExtra ? datos.mensajeExtra + "\n\n" : "") +
    (datos.articulo ? "Material: " + datos.articulo + "\n" : "") +
    (datos.fechaLimite ? "Fecha límite: " + datos.fechaLimite + "\n" : "") +
    (datos.penalizaciones
      ? "Penalizaciones acumuladas: " + datos.penalizaciones + "\n"
      : "") +
    "\n¡Gracias por formar parte de Trady!";

  /**********************************************************
   * 4.4. DEVOLVER CONTENIDO
   **********************************************************/

  return {
    subject: plantilla.etiqueta + " · Trady",

    html: html,

    text: texto,
  };
}

/************************************************************
 * FIN DE PLANTILLAS.GS
 ************************************************************/
