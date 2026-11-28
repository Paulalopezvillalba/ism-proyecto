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
import type { User } from "../types/user";
import { Colors } from "../theme";
import { DEPARTMENT_LABELS, TYPE_LABELS } from "../utils/labels";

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

type ActivityRow = {
  type: "Préstamo" | "Devolución" | "Incidencia";
  date: Date;
  item: string;
  department: string;
  category: string;
  user: string;
  email: string;
  status: string;
  reference: string;
  notes: string;
};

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

function formatDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");

  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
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

function returnStatus(returnRecord: Return): string {
  if (returnRecord.confirmed || returnRecord.status === "CONFIRMED") {
    return "Confirmada";
  }

  if (returnRecord.status === "AWAITING_PHOTO") {
    return "Foto pendiente";
  }

  return "Pendiente de confirmación";
}

function loanStatus(loan: Loan): string {
  if (loan.return_status === "CONFIRMED") {
    return "Devuelto y confirmado";
  }

  if (loan.return_status === "PENDING_CONFIRMATION") {
    return "Pendiente de confirmación";
  }

  if (loan.return_status === "AWAITING_PHOTO") {
    return "Devolución en curso";
  }

  return loan.actived === false ? "Finalizado" : "Activo";
}

function htmlFromRows(
  rows: ActivityRow[],
  filters: {
    from: Date;
    to: Date;
    departmentLabel: string;
  }
): string {
  const { from, to, departmentLabel } = filters;

  const primary = Colors.primary;
  const primaryDark = Colors.primaryDark;
  const background = Colors.backgroundLight;
  const border = Colors.border;

  const loansCount = rows.filter((row) => row.type === "Préstamo").length;
  const returnsCount = rows.filter((row) => row.type === "Devolución").length;
  const incidencesCount = rows.filter((row) => row.type === "Incidencia").length;

  const tableRows = rows
    .map((row) => {
      const typeColor =
        row.type === "Préstamo"
          ? primary
          : row.type === "Devolución"
            ? "#25845C"
            : "#D97736";

      return `
        <tr>
          <td><span class="type" style="color:${typeColor}">${escapeHtml(row.type)}</span></td>
          <td>${escapeHtml(formatDate(row.date))}</td>
          <td>
            <strong>${escapeHtml(row.item)}</strong>
            <small>${escapeHtml(row.category)}</small>
          </td>
          <td>${escapeHtml(row.department)}</td>
          <td>
            ${escapeHtml(row.user)}
            <small>${escapeHtml(row.email)}</small>
          </td>
          <td>${escapeHtml(row.status)}</td>
          <td>${escapeHtml(row.reference)}</td>
          <td>${escapeHtml(row.notes || "—")}</td>
        </tr>
      `;
    })
    .join("");

  const period = `${formatDate(from)} - ${formatDate(to)}`;

  return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <style>
        @page {
          size: A4 landscape;
          margin: 14mm 12mm;
        }

        * { box-sizing: border-box; }

        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #263445;
          background: #ffffff;
          margin: 0;
          font-size: 10px;
        }

        .header {
          background: ${primaryDark};
          color: #ffffff;
          padding: 22px 26px;
          border-radius: 9px;
          margin-bottom: 20px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .brand {
          font-size: 25px;
          font-weight: 800;
          letter-spacing: 1px;
          margin-bottom: 5px;
        }

        .subtitle { font-size: 11px; opacity: 0.85; }
        .report-title { margin-top: 20px; font-size: 19px; font-weight: bold; }
        .report-description { margin-top: 5px; font-size: 10px; opacity: 0.85; }

        .info-grid { display: flex; gap: 12px; margin-bottom: 18px; }

        .info-card {
          flex: 1;
          background: ${background};
          border: 1px solid ${border};
          border-radius: 7px;
          padding: 12px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .info-label {
          color: #788493;
          font-size: 9px;
          text-transform: uppercase;
          margin-bottom: 6px;
        }

        .info-value { font-size: 13px; font-weight: bold; color: ${primaryDark}; }
        .summary-title { font-size: 13px; font-weight: bold; color: ${primaryDark}; margin-bottom: 10px; }
        .summary { display: flex; gap: 12px; margin-bottom: 22px; }

        .summary-card {
          flex: 1;
          border: 1px solid ${border};
          border-radius: 7px;
          padding: 12px;
        }

        .summary-number { font-size: 21px; font-weight: bold; color: ${primary}; }
        .summary-label { color: #788493; font-size: 9px; margin-top: 4px; }
        .table-title { font-size: 14px; color: ${primaryDark}; font-weight: bold; margin-bottom: 10px; }
        table { width: 100%; border-collapse: collapse; table-layout: auto; }
        thead { display: table-header-group; }

        th {
          background: ${primary};
          color: #ffffff;
          text-align: left;
          padding: 9px 6px;
          font-size: 8px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        td {
          padding: 8px 6px;
          border-bottom: 1px solid ${border};
          vertical-align: top;
          font-size: 8px;
          overflow-wrap: anywhere;
        }

        tr { page-break-inside: avoid; }
        tbody tr:nth-child(even) { background: ${background}; }
        small { display: block; margin-top: 3px; color: #788493; font-size: 7px; }
        .type { font-weight: bold; }

        .footer {
          margin-top: 20px;
          padding-top: 10px;
          border-top: 1px solid ${border};
          color: #8993A0;
          font-size: 8px;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="brand">TRADY</div>
        <div class="subtitle">Sistema de gestión de material</div>
        <div class="report-title">Informe de actividad</div>
        <div class="report-description">
          Historial de préstamos, devoluciones e incidencias
        </div>
      </div>

      <div class="info-grid">
        <div class="info-card">
          <div class="info-label">Periodo</div>
          <div class="info-value">${escapeHtml(period)}</div>
        </div>
        <div class="info-card">
          <div class="info-label">Departamento</div>
          <div class="info-value">${escapeHtml(departmentLabel)}</div>
        </div>
        <div class="info-card">
          <div class="info-label">Total de registros</div>
          <div class="info-value">${rows.length}</div>
        </div>
      </div>

      <div class="summary-title">Resumen de actividad</div>
      <div class="summary">
        <div class="summary-card">
          <div class="summary-number">${loansCount}</div>
          <div class="summary-label">Préstamos</div>
        </div>
        <div class="summary-card">
          <div class="summary-number">${returnsCount}</div>
          <div class="summary-label">Devoluciones</div>
        </div>
        <div class="summary-card">
          <div class="summary-number">${incidencesCount}</div>
          <div class="summary-label">Incidencias</div>
        </div>
      </div>

      <div class="table-title">Detalle de los registros</div>
      <table>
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

      <div class="footer">
        TRADY · Informe generado automáticamente · ${escapeHtml(formatDate(new Date()))}
      </div>
    </body>
    </html>
  `;
}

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

  const permittedDepartments =
    (adminSnapshot.data() as Admin).departments ?? [];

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

      rows.push({
        type: "Préstamo",
        date,
        item: details.item.name,
        department: DEPARTMENT_LABELS[details.item.department],
        category: TYPE_LABELS[details.item.type],
        user: details.userName,
        email: details.email,
        status: loanStatus(loan),
        reference: `LN-${loan.id.slice(0, 8)}`,
        notes: limit ? `Fecha límite: ${formatDate(limit)}` : "",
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

      rows.push({
        type: "Devolución",
        date,
        item: details.item.name,
        department: DEPARTMENT_LABELS[details.item.department],
        category: TYPE_LABELS[details.item.type],
        user: details.userName,
        email: details.email,
        status: returnStatus(returnRecord),
        reference: `DV-${returnRecord.id.slice(0, 8)}`,
        notes: "",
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
        status: incidence.type === "DAMAGE" ? "Daño" : "Mal uso",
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

  const filename = `trady-historial-${new Date()
    .toISOString()
    .replace(/[:.]/g, "-")}.pdf`;

  const html = htmlFromRows(rows, {
    from,
    to,
    departmentLabel,
  });

  const pdf = await Print.printToFileAsync({ html });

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
    dialogTitle: "Compartir historial de Trady",
    UTI: "com.adobe.pdf",
  });
}
