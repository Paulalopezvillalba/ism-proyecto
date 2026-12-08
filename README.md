# Trady — Sistema móvil para la gestión de préstamos de material universitario

Aplicación móvil multiplataforma (Android e iOS) desarrollada para la **Universidad de Córdoba (UCO)** que digitaliza el inventario y la gestión de préstamos y devoluciones de materiales y equipos universitarios mediante códigos QR e inspección visual.

---

## Equipo de desarrollo

* **Paula López Villalba** — lopvilpaula@gmail.com
* **Carmen Laín Villegas** — carmenlainv@gmail.com
* **Francisco Millán Bustamante** — franmibus@gmail.com

Proyecto desarrollado en el marco de la asignatura **Ingeniería de Sistemas Móviles** (Departamento de Informática y Análisis Numérico, Universidad de Córdoba — 2026).

---

## Características principales

### Para Estudiantes (`User`)
* **Acceso institucional:** Registro e inicio de sesión exclusivos con correo `@uco.es` y verificación obligatoria de cuenta.
* **Catálogo filtrable:** Consulta en tiempo real de los materiales disponibles, filtrando por departamento, tipo de artículo y exclusividad según la titulación cursada.
* **Escáner QR:** Identificación instantánea de equipos mediante la cámara del dispositivo con respuesta visual y háptica.
* **Solicitud de préstamos:** Formalización de préstamos validando disponibilidad, grado exclusivo, ausencia de bloqueos y límite máximo de **10 préstamos simultáneos**.
* **Devolución con evidencia fotográfica:** Reescaneo del código QR del material y captura de **1 a 3 fotografías** del estado físico del objeto antes de confirmar la entrega.
* **Control de plazos y sanciones:** Consulta de préstamos activos, fechas límite, historial y estado de penalizaciones acumuladas.

### Para Administradores (`Admin`)
* **Gestión de inventario (CRUD):** Alta, edición y eliminación de materiales adscritos a los departamentos asignados al administrador (`COMPUTING`, `CHEMISTRY`, `INDUSTRIAL`, `LIBRARY`), con generación de códigos QR.
* **Revisión visual de devoluciones:** Inspección de las fotografías adjuntadas por los estudiantes (comparándolas con entregas anteriores) para confirmar la devolución y liberar el artículo.
* **Gestión de incidencias:** Apertura de partes inmutables por daños, pérdida o mal uso asociados a una devolución.
* **Supervisión de usuarios y sanciones:** Consulta de préstamos por departamento, gestión manual de penalizaciones y bloqueo automático de cuentas al acumular **3 penalizaciones** (tras un plazo de gracia de 3 días laborables).
* **Exportación de informes PDF:** Generación de reportes en PDF filtrados por rango de fechas y departamento con opción de compartir.

---

## Stack tecnológico

* **Frontend:** React Native + Expo (TypeScript)
* **Navegación:** React Navigation (`@react-navigation/native`, `native-stack`, `bottom-tabs`)
* **Hardware y multimedia:** `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-haptics`, `react-native-qrcode-svg`
* **Generación de documentos:** `expo-print`, `expo-sharing`, `expo-file-system`
* **Backend & Base de datos:** Firebase Authentication & Cloud Firestore (`eur3`), con lógica de validación transaccional y control de concurrencia mediante `firestore.rules`
* **Notificaciones automatizadas:** Google Apps Script con activadores temporales (*time-driven triggers*) para envío de correos HTML de confirmación, recordatorios de vencimiento (24 h), avisos de retraso y notificaciones de sanción/bloqueo

