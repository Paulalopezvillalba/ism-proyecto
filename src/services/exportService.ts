import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import * as Print from "expo-print";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { Incidence } from "../types/incidence";
import type { Item, ItemDepartment } from "../types/item";
import type { Loan } from "../types/loan";
import type { Return } from "../types/return";
import { isReturnConfirmed } from "../utils/returns";
import type { User } from "../types/user";
import { Colors } from "../theme";
import { DEPARTMENT_LABELS, TYPE_LABELS } from "../utils/labels";
import { getPdfFontCss } from "../utils/pdfFonts";

export interface ExportFilters {
  adminId: string;
  from: Date;
  to: Date;
  department?: ItemDepartment;
  includeLoans: boolean;
  includeReturns: boolean;
  includeIncidences: boolean;
}

export interface ExportResult {
  filename: string;
  rowCount: number;
  uri: string;
}

type Tone = "info" | "ok" | "warn" | "bad";
type RowType = "Préstamo" | "Devolución" | "Incidencia";

type ActivityRow = {
  type: RowType;
  date: Date;
  item: string;
  department: string;
  category: string;
  user: string;
  email: string;
  status: string;
  tone: Tone;
  reference: string;
  notes: string;
};

// A4 apaisado en puntos (72 PPI), que es lo que espera expo-print
const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;

const TYPE_COLORS: Record<RowType, string> = {
  Préstamo: Colors.primary,
  Devolución: Colors.success,
  Incidencia: Colors.warning,
};

const TONE_COLORS: Record<Tone, string> = {
  info: Colors.primary,
  ok: Colors.success,
  warn: Colors.warning,
  bad: Colors.error,
};

// ⚠️ Debe coincidir con el tipo IncidenceType de types/incidence.ts
const INCIDENCE_LABELS: Record<Incidence["type"], string> = {
  DAMAGE: "Daño",
  MISUSE: "Mal uso",
};

const INCIDENCE_TONES: Record<Incidence["type"], Tone> = {
  DAMAGE: "bad",
  MISUSE: "warn",
};

// ---------- Utilidades ----------

function dateFromFirestore(value: unknown): Date | null {
  if (value instanceof Date) return value;

  if (value && typeof value === "object" && "toDate" in value) {
    const toDate = (value as { toDate?: unknown }).toDate;

    if (typeof toDate === "function") {
      const date = toDate.call(value);
      return date instanceof Date && !Number.isNaN(date.getTime())
        ? date
        : null;
    }
  }

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

const pad = (value: number) => String(value).padStart(2, "0");

function formatDay(date: Date): string {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function formatDateTime(date: Date): string {
  return `${formatDay(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function loadById<T>(
  collectionName: string,
  ids: Iterable<string>
): Promise<Map<string, T & { id: string }>> {
  const uniqueIds = [...new Set([...ids].filter(Boolean))];

  const entries = await Promise.all(
    uniqueIds.map(async (id) => {
      const snapshot = await getDoc(doc(db, collectionName, id));

      return snapshot.exists()
        ? ([id, { ...(snapshot.data() as T), id }] as const)
        : null;
    })
  );

  return new Map(
    entries.filter(
      (entry): entry is readonly [string, T & { id: string }] =>
        entry !== null
    )
  );
}

function returnStatus(returnRecord: Return): { label: string; tone: Tone } {
  if (isReturnConfirmed(returnRecord)) {
    return { label: "Confirmada", tone: "ok" };
  }

  if (returnRecord.status === "AWAITING_PHOTO") {
    return { label: "Foto pendiente", tone: "warn" };
  }

  return { label: "Pendiente de confirmación", tone: "warn" };
}

function loanStatus(loan: Loan, now: Date): { label: string; tone: Tone } {
  if (loan.return_status === "CONFIRMED") {
    return { label: "Devuelto y confirmado", tone: "ok" };
  }

  if (loan.return_status === "PENDING_CONFIRMATION") {
    return { label: "Pendiente de confirmación", tone: "warn" };
  }

  if (loan.return_status === "AWAITING_PHOTO") {
    return { label: "Devolución en curso", tone: "warn" };
  }

  if (loan.actived === false) {
    return { label: "Finalizado", tone: "ok" };
  }

  const limit = dateFromFirestore(loan.limit_date);
  if (limit && limit < now) {
    return { label: "Vencido", tone: "bad" };
  }

  return { label: "Activo", tone: "info" };
}

// ---------- Plantilla del PDF ----------

interface HtmlMeta {
  from: Date;
  to: Date;
  departmentLabel: string;
  adminName: string;
  fontCss: string;
}

function htmlFromRows(rows: ActivityRow[], meta: HtmlMeta): string {
  const { from, to, departmentLabel, adminName, fontCss } = meta;
  const c = Colors;

  const loansCount = rows.filter((row) => row.type === "Préstamo").length;
  const returnsCount = rows.filter((row) => row.type === "Devolución").length;
  const incidenceRows = rows.filter((row) => row.type === "Incidencia");

  const breakdown = Object.entries(
    incidenceRows.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = (acc[row.status] ?? 0) + 1;
      return acc;
    }, {})
  )
    .map(([label, count]) => `${count} ${label.toLowerCase()}`)
    .join(" · ");

  const tableRows = rows
    .map(
      (row) => `
        <tr>
          <td><span class="pill" style="background:${TYPE_COLORS[row.type]}">${escapeHtml(row.type)}</span></td>
          <td class="nowrap">${escapeHtml(formatDateTime(row.date))}</td>
          <td><strong>${escapeHtml(row.item)}</strong><small>${escapeHtml(row.category)}</small></td>
          <td>${escapeHtml(row.department)}</td>
          <td>${escapeHtml(row.user)}<small>${escapeHtml(row.email)}</small></td>
          <td><span class="dot" style="background:${TONE_COLORS[row.tone]}"></span>${escapeHtml(row.status)}</td>
          <td class="ref">${escapeHtml(row.reference)}</td>
          <td>${escapeHtml(row.notes || "—")}</td>
        </tr>`
    )
    .join("");

  const period = `${formatDay(from)} – ${formatDay(to)}`;
  const generated = formatDateTime(new Date());

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    ${fontCss}

    @page { size: ${PAGE_WIDTH}px ${PAGE_HEIGHT}px; margin: 22px 34px; }

    * { box-sizing: border-box; }

    html, body { margin: 0; padding: 0; }

    body {
      font-family: "Nunito Sans", Arial, Helvetica, sans-serif;
      font-weight: 400;
      font-size: 10px;
      line-height: 1.35;
      color: ${c.text};
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* ---------- Cabecera ---------- */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 16px;
    }
    .logo {
      font-family: "Fraunces", Georgia, "Times New Roman", serif;
      font-weight: 900;
      font-size: 44px;
      line-height: 1;
      color: ${c.primary};
    }
    .report-head { text-align: right; }
    .report-kicker {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: ${c.primary};
    }
    .report-title {
      margin-top: 2px;
      font-size: 19px;
      font-weight: 800;
      color: ${c.primaryDark};
    }
    .report-meta {
      margin-top: 3px;
      font-size: 9px;
      color: ${c.textSecondary};
    }
    .band {
      display: flex;
      height: 5px;
      border-radius: 3px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .band-main { flex: 1; background: ${c.primary}; }
    .band-accent { width: 120px; background: ${c.background}; }

    /* ---------- Tarjetas de información ---------- */
    .cards { display: flex; gap: 10px; margin-bottom: 16px; }
    .card {
      flex: 1;
      background: ${c.backgroundLight};
      border: 1px solid ${c.border};
      border-radius: 14px;
      padding: 10px 12px;
    }
    .card-label {
      margin-bottom: 4px;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: ${c.textSecondary};
    }
    .card-value { font-size: 13px; font-weight: 800; color: ${c.primaryDark}; }

    /* ---------- Resumen ---------- */
    .section-title {
      margin: 0 0 10px;
      font-size: 13px;
      font-weight: 800;
      color: ${c.primaryDark};
    }
    .summary {
      display: flex;
      gap: 10px;
      margin-bottom: 16px;
    }
    .summary.with-breakdown {
      margin-bottom: 8px;
    }
    .summary-card {
      flex: 1;
      background: #ffffff;
      border: 1px solid ${c.border};
      border-radius: 14px;
      padding: 10px 12px;
    }
    .summary-number { font-size: 24px; font-weight: 800; line-height: 1.1; }
    .summary-label { margin-top: 2px; font-size: 9px; color: ${c.textSecondary}; }
    .breakdown {
      margin: 0 0 16px;
      font-size: 9px;
      color: ${c.textSecondary};
    }
    .breakdown strong { color: ${c.primaryDark}; }

    /* ---------- Tabla ---------- */
    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: separate;
      border-spacing: 0;
    }
    thead { display: table-header-group; }
    th {
      background: ${c.primary};
      color: ${c.textLight};
      text-align: center;
      padding: 8px 6px;
      font-size: 8px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    th:first-child { border-top-left-radius: 8px; border-bottom-left-radius: 8px; }
    th:last-child { border-top-right-radius: 8px; border-bottom-right-radius: 8px; }
    td {
      padding: 5px 6px;
      border-bottom: 1px solid ${c.border};
      vertical-align: middle;
      text-align: center;
      font-size: 9px;
      overflow-wrap: anywhere;
    }
    tr { page-break-inside: avoid; }
    tbody tr:nth-child(even) td { background: ${c.backgroundLight}; }
    td strong { font-weight: 700; color: ${c.primaryDark}; }
    small {
      display: block;
      margin-top: 2px;
      font-size: 7.5px;
      color: ${c.textSecondary};
    }
    .nowrap { white-space: nowrap; }
    .ref { font-size: 8px; color: ${c.textSecondary}; }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 50px;
      color: ${c.textLight};
      font-size: 8px;
      font-weight: 800;
    }
    .dot {
      display: inline-block;
      width: 6px;
      height: 6px;
      margin-right: 4px;
      border-radius: 3px;
      vertical-align: middle;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">Trady</div>
    <div class="report-head">
      <div class="report-kicker">Informe de actividad</div>
      <div class="report-title">Préstamos, devoluciones e incidencias</div>
      <div class="report-meta">Generado el ${escapeHtml(generated)}</div>
    </div>
  </div>
  <div class="band"><div class="band-main"></div><div class="band-accent"></div></div>

  <div class="cards">
    <div class="card">
      <div class="card-label">Periodo</div>
      <div class="card-value">${escapeHtml(period)}</div>
    </div>
    <div class="card">
      <div class="card-label">Departamento</div>
      <div class="card-value">${escapeHtml(departmentLabel)}</div>
    </div>
    <div class="card">
      <div class="card-label">Generado por</div>
      <div class="card-value">${escapeHtml(adminName)}</div>
    </div>
    <div class="card">
      <div class="card-label">Total de registros</div>
      <div class="card-value">${rows.length}</div>
    </div>
  </div>

  <div class="section-title">Resumen de actividad</div>
  <div class="${breakdown ? "summary with-breakdown" : "summary"}">
    <div class="summary-card">
      <div class="summary-number" style="color:${TYPE_COLORS["Préstamo"]}">${loansCount}</div>
      <div class="summary-label">Préstamos</div>
    </div>
    <div class="summary-card">
      <div class="summary-number" style="color:${TYPE_COLORS["Devolución"]}">${returnsCount}</div>
      <div class="summary-label">Devoluciones</div>
    </div>
    <div class="summary-card">
      <div class="summary-number" style="color:${TYPE_COLORS["Incidencia"]}">${incidenceRows.length}</div>
      <div class="summary-label">Incidencias</div>
    </div>
  </div>
  ${breakdown ? `<div class="breakdown"><strong>Incidencias por tipo:</strong> ${escapeHtml(breakdown)}</div>` : ""}

  <div class="section-title">Detalle de los registros</div>
  <table>
    <colgroup>
      <col style="width:8%" />
      <col style="width:11%" />
      <col style="width:17%" />
      <col style="width:9%" />
      <col style="width:17%" />
      <col style="width:13%" />
      <col style="width:8%" />
      <col style="width:17%" />
    </colgroup>
    <thead>
      <tr>
        <th>Tipo</th>
        <th>Fecha</th>
        <th>Artículo</th>
        <th>Departamento</th>
        <th>Usuario</th>
        <th>Estado</th>
        <th>Referencia</th>
        <th>Notas</th>
      </tr>
    </thead>
    <tbody>${tableRows}</tbody>
  </table>

</body>
</html>`;
}

// ---------- Generación ----------

/**
 * Genera un informe PDF en la caché del dispositivo.
 * La autorización real debe estar también en las reglas de Firestore;
 * esta comprobación adicional mejora la experiencia de usuario.
 */
export async function createHistoryExport(
  filters: ExportFilters
): Promise<ExportResult> {
  const {
    adminId,
    from,
    to,
    department,
    includeLoans,
    includeReturns,
    includeIncidences,
  } = filters;

  if (from > to) {
    throw new Error(
      "La fecha inicial no puede ser posterior a la fecha final."
    );
  }

  const adminSnapshot = await getDoc(doc(db, "admins", adminId));

  if (!adminSnapshot.exists()) {
    throw new Error("Solo los administradores pueden exportar el historial.");
  }

  const adminProfile = adminSnapshot.data() as Admin;
  const permittedDepartments = adminProfile.departments ?? [];
  const adminName =
    `${adminProfile.name ?? ""} ${adminProfile.lastname ?? ""}`.trim() ||
    "Administrador";

  if (!permittedDepartments.length) {
    throw new Error("No tienes departamentos asignados.");
  }

  if (department && !permittedDepartments.includes(department)) {
    throw new Error("No puedes exportar ese departamento.");
  }

  const start = Timestamp.fromDate(from);
  const end = Timestamp.fromDate(to);

  const [loansSnapshot, returnsSnapshot, incidencesSnapshot] =
    await Promise.all([
      includeLoans
        ? getDocs(
            query(
              collection(db, "loans"),
              where("start_date", ">=", start),
              where("start_date", "<=", end)
            )
          )
        : Promise.resolve(null),
      // Las devoluciones del proyecto se guardan como ISO strings.
      includeReturns
        ? getDocs(
            query(
              collection(db, "returns"),
              where("date", ">=", from.toISOString()),
              where("date", "<=", to.toISOString())
            )
          )
        : Promise.resolve(null),
      includeIncidences
        ? getDocs(
            query(
              collection(db, "incidences"),
              where("date", ">=", start),
              where("date", "<=", end)
            )
          )
        : Promise.resolve(null),
    ]);

  const loans = (loansSnapshot?.docs ?? []).map((snapshot) => ({
    ...(snapshot.data() as Omit<Loan, "id">),
    id: snapshot.id,
  }));

  const returns = (returnsSnapshot?.docs ?? []).map((snapshot) => ({
    ...(snapshot.data() as Omit<Return, "id">),
    id: snapshot.id,
  }));

  const incidences = (incidencesSnapshot?.docs ?? []).map((snapshot) => ({
    ...(snapshot.data() as Omit<Incidence, "id">),
    id: snapshot.id,
  }));

  const returnsById = new Map(returns.map((entry) => [entry.id, entry]));
  const missingReturnIds = incidences
    .map((entry) => entry.id_return)
    .filter((id) => !returnsById.has(id));

  const extraReturns = await loadById<Omit<Return, "id">>(
    "returns",
    missingReturnIds
  );
  extraReturns.forEach((entry, id) => returnsById.set(id, entry));

  const loansById = new Map(loans.map((entry) => [entry.id, entry]));
  const relatedLoanIds = [...returnsById.values()]
    .map((entry) => entry.id_loan)
    .filter((id) => !loansById.has(id));

  const extraLoans = await loadById<Omit<Loan, "id">>(
    "loans",
    relatedLoanIds
  );
  extraLoans.forEach((entry, id) => loansById.set(id, entry));

  const itemIds = [...loansById.values()]
    .map((entry) => entry.id_item)
    .concat([...returnsById.values()].map((entry) => entry.id_item ?? ""));

  const userIds = [...loansById.values()]
    .map((entry) => entry.id_user)
    .concat([...returnsById.values()].map((entry) => entry.id_user ?? ""));

  const [itemsById, usersById] = await Promise.all([
    loadById<Omit<Item, "id">>("items", itemIds),
    loadById<Omit<User, "id">>("users", userIds),
  ]);

  const selectedDepartments = department
    ? [department]
    : permittedDepartments;

  const rows: ActivityRow[] = [];
  const now = new Date();

  // Si el artículo se ha eliminado no se conoce su departamento, así que
  // esos registros no se pueden asignar a ningún admin y no se incluyen.
  const detailsFor = (
    itemId: string | undefined,
    userId: string | undefined
  ) => {
    const item = itemId ? itemsById.get(itemId) : undefined;
    const user = userId ? usersById.get(userId) : undefined;

    if (!item || !selectedDepartments.includes(item.department)) {
      return null;
    }

    return {
      item,
      userName: user
        ? `${user.name} ${user.lastname}`.trim()
        : "Usuario eliminado",
      email: user?.email ?? "—",
    };
  };

  if (includeLoans) {
    for (const loan of loans) {
      const date = dateFromFirestore(loan.start_date);
      const details = detailsFor(loan.id_item, loan.id_user);

      if (!date || !details) continue;

      const limit = dateFromFirestore(loan.limit_date);
      const status = loanStatus(loan, now);

      rows.push({
        type: "Préstamo",
        date,
        item: details.item.name,
        department: DEPARTMENT_LABELS[details.item.department],
        category: TYPE_LABELS[details.item.type],
        user: details.userName,
        email: details.email,
        status: status.label,
        tone: status.tone,
        reference: `LN-${loan.id.slice(0, 8)}`,
        notes: limit ? `Fecha límite: ${formatDay(limit)}` : "",
      });
    }
  }

  if (includeReturns) {
    for (const returnRecord of returns) {
      const loan = loansById.get(returnRecord.id_loan);
      const date = dateFromFirestore(returnRecord.date);
      const details = detailsFor(
        returnRecord.id_item ?? loan?.id_item,
        returnRecord.id_user ?? loan?.id_user
      );

      if (!date || !details) continue;

      const status = returnStatus(returnRecord);

      rows.push({
        type: "Devolución",
        date,
        item: details.item.name,
        department: DEPARTMENT_LABELS[details.item.department],
        category: TYPE_LABELS[details.item.type],
        user: details.userName,
        email: details.email,
        status: status.label,
        tone: status.tone,
        reference: `DV-${returnRecord.id.slice(0, 8)}`,
        notes: returnRecord.photo ? "Con foto del estado" : "Sin foto",
      });
    }
  }

  if (includeIncidences) {
    for (const incidence of incidences) {
      const returnRecord = returnsById.get(incidence.id_return);
      const loan = returnRecord
        ? loansById.get(returnRecord.id_loan)
        : undefined;
      const date = dateFromFirestore(incidence.date);

      const details = detailsFor(
        returnRecord?.id_item ?? loan?.id_item,
        incidence.id_user ?? returnRecord?.id_user ?? loan?.id_user
      );

      if (!date || !details) continue;

      rows.push({
        type: "Incidencia",
        date,
        item: details.item.name,
        department: DEPARTMENT_LABELS[details.item.department],
        category: TYPE_LABELS[details.item.type],
        user: details.userName,
        email: details.email,
        status: INCIDENCE_LABELS[incidence.type] ?? "Incidencia",
        tone: INCIDENCE_TONES[incidence.type] ?? "warn",
        reference: `INC-${incidence.id.slice(0, 8)}`,
        notes: incidence.description.trim(),
      });
    }
  }

  if (!rows.length) {
    throw new Error(
      "No hay registros que coincidan con los filtros seleccionados."
    );
  }

  rows.sort((a, b) => b.date.getTime() - a.date.getTime());

  const departmentLabel = department
    ? DEPARTMENT_LABELS[department]
    : selectedDepartments.map((item) => DEPARTMENT_LABELS[item]).join(", ");

  const stamp = new Date();
  const filename = `trady-informe-${stamp.getFullYear()}-${pad(
    stamp.getMonth() + 1
  )}-${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(
    stamp.getMinutes()
  )}${pad(stamp.getSeconds())}.pdf`;

  const fontCss = await getPdfFontCss();

  const html = htmlFromRows(rows, {
    from,
    to,
    departmentLabel,
    adminName,
    fontCss,
  });

  const pdf = await Print.printToFileAsync({
    html,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    margins: { left: 34, right: 34, top: 22, bottom: 22 },
  });

  // Copia el PDF generado con un nombre reconocible para compartirlo.
  const generatedFile = new File(pdf.uri);
  const namedFile = new File(Paths.cache, filename);
  generatedFile.copy(namedFile);

  return {
    filename,
    rowCount: rows.length,
    uri: namedFile.uri,
  };
}

export async function shareHistoryExport(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error(
      "La opción de compartir no está disponible en este dispositivo."
    );
  }

  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf",
    dialogTitle: "Compartir informe de Trady",
    UTI: "com.adobe.pdf",
  });
}
