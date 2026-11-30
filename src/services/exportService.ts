import { collection, doc, getDoc, getDocs } from "firebase/firestore";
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
import { DEGREE_LABELS, DEPARTMENT_LABELS, TYPE_LABELS } from "../utils/labels";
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
  summary: string;
  notes: string[];
}

type Tone = "info" | "ok" | "warn" | "bad";

type Ctx = {
  itemName: string;
  category: string;
  department: string;
  userName: string;
  email: string;
  degree: string;
};

type LoanRow = Ctx & {
  ref: string;
  date: Date;
  limit: Date | null;
  status: string;
  tone: Tone;
  returnInfo: string;
};

type ReturnRow = Ctx & {
  ref: string;
  date: Date;
  limit: Date | null;
  timing: string;
  timingTone: Tone;
  status: string;
  tone: Tone;
  confirmedInfo: string;
};

type IncidenceRow = Ctx & {
  ref: string;
  date: Date;
  typeLabel: string;
  tone: Tone;
  description: string;
  returnRef: string;
};

// A4 apaisado en puntos (72 PPI), que es lo que espera expo-print
const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const DAY_MS = 24 * 60 * 60 * 1000;

const TYPE_COLORS = {
  loans: Colors.primary,
  returns: Colors.success,
  incidences: Colors.warning,
};

const TONE_COLORS: Record<Tone, string> = {
  info: Colors.primary,
  ok: Colors.success,
  warn: Colors.warning,
  bad: Colors.error,
};

const INCIDENCE_LABELS: Record<Incidence["type"], string> = {
  DAMAGE: "Daño",
  MISUSE: "Mal uso",
};

const INCIDENCE_TONES: Record<Incidence["type"], Tone> = {
  DAMAGE: "bad",
  MISUSE: "warn",
};

// ---------- Utilidades ----------

/** Acepta Timestamp de Firestore, Date, texto ISO o número. */
function dateFromFirestore(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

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

function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** "Activo: 2 · Vencido: 1" */
function countBy<T>(rows: T[], key: (row: T) => string): string {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const k = key(row);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  });

  return [...counts.entries()]
    .map(([label, count]) => `${label}: ${count}`)
    .join(" · ");
}

/** Lee una colección completa (como hace la pantalla de Devoluciones). */
async function readCollection<T>(
  name: string,
  label: string
): Promise<(T & { id: string })[]> {
  try {
    const snapshot = await getDocs(collection(db, name));
    return snapshot.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;

    if (code === "permission-denied") {
      throw new Error(
        `Firestore no permite leer ${label}. Revisa las reglas de la colección «${name}».`
      );
    }

    throw error;
  }
}

/** Carga documentos por id. Si alguno no se puede leer, se ignora. */
async function loadById<T>(
  collectionName: string,
  ids: Iterable<string>
): Promise<Map<string, T & { id: string }>> {
  const uniqueIds = [...new Set([...ids].filter(Boolean))];

  const entries = await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const snapshot = await getDoc(doc(db, collectionName, id));

        return snapshot.exists()
          ? ([id, { ...(snapshot.data() as T), id }] as const)
          : null;
      } catch (error) {
        console.warn(`No se pudo leer ${collectionName}/${id}:`, error);
        return null;
      }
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

interface HtmlData {
  loanRows: LoanRow[];
  returnRows: ReturnRow[];
  incidenceRows: IncidenceRow[];
  includeLoans: boolean;
  includeReturns: boolean;
  includeIncidences: boolean;
  from: Date;
  to: Date;
  departmentLabel: string;
  adminName: string;
  fontCss: string;
}

type Column = { title: string; width: number };

function tableHtml(columns: Column[], body: string): string {
  const cols = columns
    .map((column) => `<col style="width:${column.width}%" />`)
    .join("");
  const heads = columns
    .map((column) => `<th>${escapeHtml(column.title)}</th>`)
    .join("");

  return `<table><colgroup>${cols}</colgroup><thead><tr>${heads}</tr></thead><tbody>${body}</tbody></table>`;
}

function sectionHtml(
  title: string,
  note: string,
  count: number,
  table: string,
  emptyText: string
): string {
  return `
    <div class="section">
      <div class="section-head">
        <span class="section-name">${escapeHtml(title)}</span>
        <span class="count-badge">${count}</span>
      </div>
      <div class="section-note">${escapeHtml(note)}</div>
      ${count > 0 ? table : `<div class="empty">${escapeHtml(emptyText)}</div>`}
    </div>`;
}

const dot = (tone: Tone) =>
  `<span class="dot" style="background:${TONE_COLORS[tone]}"></span>`;

const itemCell = (ctx: Ctx) =>
  `<strong>${escapeHtml(ctx.itemName)}</strong><small>${escapeHtml(ctx.category)}</small>`;

const userCell = (ctx: Ctx, withDegree: boolean) =>
  `${escapeHtml(ctx.userName)}<small>${escapeHtml(ctx.email)}</small>${
    withDegree && ctx.degree ? `<small>${escapeHtml(ctx.degree)}</small>` : ""
  }`;

function htmlFromData(data: HtmlData): string {
  const {
    loanRows, returnRows, incidenceRows,
    includeLoans, includeReturns, includeIncidences,
    from, to, departmentLabel, adminName, fontCss,
  } = data;
  const c = Colors;

  const total =
    (includeLoans ? loanRows.length : 0) +
    (includeReturns ? returnRows.length : 0) +
    (includeIncidences ? incidenceRows.length : 0);

  // ----- Tarjetas de resumen -----
  const summaryCards: string[] = [];

  const card = (label: string, count: number, color: string, detail: string) =>
    `<div class="summary-card">
       <div class="summary-number" style="color:${color}">${count}</div>
       <div class="summary-label">${escapeHtml(label)}</div>
       <div class="summary-detail">${detail ? escapeHtml(detail) : "&nbsp;"}</div>
     </div>`;

  if (includeLoans) {
    summaryCards.push(
      card("Préstamos", loanRows.length, TYPE_COLORS.loans, countBy(loanRows, (r) => r.status))
    );
  }
  if (includeReturns) {
    summaryCards.push(
      card("Devoluciones", returnRows.length, TYPE_COLORS.returns, countBy(returnRows, (r) => r.status))
    );
  }
  if (includeIncidences) {
    summaryCards.push(
      card("Incidencias", incidenceRows.length, TYPE_COLORS.incidences, countBy(incidenceRows, (r) => r.typeLabel))
    );
  }

  // ----- Sección de préstamos -----
  const loansSection = (() => {
    if (!includeLoans) return "";

    const body = loanRows
      .map(
        (r) => `
        <tr>
          <td class="ref">${escapeHtml(r.ref)}</td>
          <td>${itemCell(r)}</td>
          <td>${escapeHtml(r.department)}</td>
          <td>${userCell(r, true)}</td>
          <td class="nowrap">${escapeHtml(formatDateTime(r.date))}</td>
          <td class="nowrap">${r.limit ? escapeHtml(formatDay(r.limit)) : "—"}</td>
          <td>${dot(r.tone)}${escapeHtml(r.status)}</td>
          <td>${escapeHtml(r.returnInfo)}</td>
        </tr>`
      )
      .join("");

    return sectionHtml(
      "Préstamos",
      "Préstamos iniciados dentro del periodo.",
      loanRows.length,
      tableHtml(
        [
          { title: "Ref.", width: 8 },
          { title: "Artículo", width: 18 },
          { title: "Departamento", width: 10 },
          { title: "Usuario", width: 20 },
          { title: "Inicio", width: 10 },
          { title: "Fecha límite", width: 10 },
          { title: "Estado", width: 12 },
          { title: "Devolución", width: 12 },
        ],
        body
      ),
      "No hay préstamos iniciados en este periodo."
    );
  })();

  // ----- Sección de devoluciones (sin fotos) -----
  const returnsSection = (() => {
    if (!includeReturns) return "";

    const body = returnRows
      .map(
        (r) => `
        <tr>
          <td class="ref">${escapeHtml(r.ref)}</td>
          <td>${itemCell(r)}</td>
          <td>${escapeHtml(r.department)}</td>
          <td>${userCell(r, false)}</td>
          <td class="nowrap">${r.limit ? escapeHtml(formatDay(r.limit)) : "—"}</td>
          <td class="nowrap">${escapeHtml(formatDateTime(r.date))}</td>
          <td>${dot(r.timingTone)}${escapeHtml(r.timing)}</td>
          <td>${dot(r.tone)}${escapeHtml(r.status)}${
            r.confirmedInfo ? `<small>${escapeHtml(r.confirmedInfo)}</small>` : ""
          }</td>
        </tr>`
      )
      .join("");

    return sectionHtml(
      "Devoluciones",
      "Devoluciones registradas dentro del periodo.",
      returnRows.length,
      tableHtml(
        [
          { title: "Ref.", width: 8 },
          { title: "Artículo", width: 17 },
          { title: "Departamento", width: 10 },
          { title: "Usuario", width: 18 },
          { title: "Límite del préstamo", width: 11 },
          { title: "Devolución", width: 11 },
          { title: "Plazo", width: 11 },
          { title: "Estado", width: 14 },
        ],
        body
      ),
      "No hay devoluciones registradas en este periodo."
    );
  })();

  // ----- Sección de incidencias -----
  const incidencesSection = (() => {
    if (!includeIncidences) return "";

    const body = incidenceRows
      .map(
        (r) => `
        <tr>
          <td class="ref">${escapeHtml(r.ref)}</td>
          <td><span class="pill" style="background:${TONE_COLORS[r.tone]}">${escapeHtml(r.typeLabel)}</span></td>
          <td>${itemCell(r)}</td>
          <td>${escapeHtml(r.department)}</td>
          <td>${userCell(r, false)}</td>
          <td class="nowrap">${escapeHtml(formatDateTime(r.date))}</td>
          <td>${escapeHtml(r.description || "—")}</td>
          <td class="ref">${escapeHtml(r.returnRef)}</td>
        </tr>`
      )
      .join("");

    return sectionHtml(
      "Incidencias",
      "Incidencias registradas dentro del periodo.",
      incidenceRows.length,
      tableHtml(
        [
          { title: "Ref.", width: 8 },
          { title: "Tipo", width: 9 },
          { title: "Artículo", width: 15 },
          { title: "Departamento", width: 9 },
          { title: "Usuario", width: 16 },
          { title: "Fecha", width: 11 },
          { title: "Descripción", width: 24 },
          { title: "Devolución", width: 8 },
        ],
        body
      ),
      "No hay incidencias registradas en este periodo."
    );
  })();

  const period = `${formatDay(from)} – ${formatDay(to)}`;
  const generated = formatDateTime(new Date());

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    ${fontCss}

    @page { size: ${PAGE_WIDTH}px ${PAGE_HEIGHT}px; margin: 28px 34px; }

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

    .header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 12px; }
    .logo {
      font-family: "Fraunces", Georgia, "Times New Roman", serif;
      font-weight: 900; font-size: 44px; line-height: 1; color: ${c.primary};
    }
    .tagline { margin-top: 5px; font-size: 11px; color: ${c.textSecondary}; }
    .report-head { text-align: right; }
    .report-kicker {
      font-size: 9px; font-weight: 800; letter-spacing: 0.1em;
      text-transform: uppercase; color: ${c.primary};
    }
    .report-title { margin-top: 2px; font-size: 19px; font-weight: 800; color: ${c.primaryDark}; }
    .report-meta { margin-top: 3px; font-size: 9px; color: ${c.textSecondary}; }
    .band { display: flex; height: 5px; border-radius: 3px; overflow: hidden; margin-bottom: 16px; }
    .band-main { flex: 1; background: ${c.primary}; }
    .band-accent { width: 120px; background: ${c.background}; }

    .cards { display: flex; gap: 10px; margin-bottom: 16px; }
    .card {
      flex: 1; background: ${c.backgroundLight}; border: 1px solid ${c.border};
      border-radius: 14px; padding: 10px 12px;
    }
    .card-label {
      margin-bottom: 4px; font-size: 8px; font-weight: 700; letter-spacing: 0.06em;
      text-transform: uppercase; color: ${c.textSecondary};
    }
    .card-value { font-size: 13px; font-weight: 800; color: ${c.primaryDark}; }

    .section-title { margin-bottom: 8px; font-size: 13px; font-weight: 800; color: ${c.primaryDark}; }
    .summary { display: flex; gap: 10px; margin-bottom: 18px; }
    .summary-card {
      flex: 1; background: #ffffff; border: 1px solid ${c.border};
      border-radius: 14px; padding: 10px 12px;
    }
    .summary-number { font-size: 24px; font-weight: 800; line-height: 1.1; }
    .summary-label { margin-top: 2px; font-size: 10px; font-weight: 700; color: ${c.primaryDark}; }
    .summary-detail { margin-top: 3px; font-size: 8px; color: ${c.textSecondary}; }

    .section { margin-bottom: 18px; }
    .section-head { display: flex; align-items: center; margin-bottom: 2px; break-after: avoid; page-break-after: avoid; }
    .section-name { font-size: 15px; font-weight: 800; color: ${c.primaryDark}; }
    .count-badge {
      margin-left: 8px; padding: 1px 9px; border-radius: 50px;
      background: ${c.primary}; color: ${c.textLight}; font-size: 9px; font-weight: 800;
    }
    .section-note { margin-bottom: 8px; font-size: 9px; color: ${c.textSecondary}; break-after: avoid; page-break-after: avoid; }
    .empty {
      padding: 12px; border: 1px dashed ${c.border}; border-radius: 10px;
      background: ${c.backgroundLight}; color: ${c.textSecondary}; font-size: 10px; text-align: center;
    }

    table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
    thead { display: table-header-group; }
    th {
      background: ${c.primary}; color: ${c.textLight}; text-align: center;
      padding: 8px 6px; font-size: 8px; font-weight: 800;
      letter-spacing: 0.04em; text-transform: uppercase;
    }
    th:first-child { border-top-left-radius: 8px; border-bottom-left-radius: 8px; }
    th:last-child { border-top-right-radius: 8px; border-bottom-right-radius: 8px; }
    td {
      padding: 7px 6px; border-bottom: 1px solid ${c.border};
      vertical-align: middle; text-align: center; font-size: 9px; overflow-wrap: anywhere;
    }
    tr { page-break-inside: avoid; }
    tbody tr:nth-child(even) td { background: ${c.backgroundLight}; }
    td strong { font-weight: 700; color: ${c.primaryDark}; }
    small { display: block; margin-top: 2px; font-size: 7.5px; color: ${c.textSecondary}; }
    .nowrap { white-space: nowrap; }
    .ref { font-size: 8px; color: ${c.textSecondary}; }
    .pill {
      display: inline-block; padding: 2px 8px; border-radius: 50px;
      color: ${c.textLight}; font-size: 8px; font-weight: 800;
    }
    .dot {
      display: inline-block; width: 6px; height: 6px; margin-right: 4px;
      border-radius: 3px; vertical-align: middle;
    }

    .pdf-note {
      margin-top: 6px; padding: 8px 10px; border-radius: 10px;
      background: ${c.backgroundLight}; border: 1px solid ${c.border};
      font-size: 8.5px; color: ${c.textSecondary};
    }

    .footer {
      display: flex; justify-content: space-between; align-items: center;
      margin-top: 16px; padding-top: 8px; border-top: 1px solid ${c.border};
      font-size: 8px; color: ${c.textSecondary};
    }
    .footer-brand {
      font-family: "Fraunces", Georgia, "Times New Roman", serif;
      font-weight: 900; font-size: 12px; color: ${c.primary}; margin-right: 6px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo">Trady</div>
      <div class="tagline">Gestión inteligente de préstamos</div>
    </div>
    <div class="report-head">
      <div class="report-kicker">Informe de actividad</div>
      <div class="report-title">Préstamos, devoluciones e incidencias</div>
      <div class="report-meta">Generado el ${escapeHtml(generated)}</div>
    </div>
  </div>
  <div class="band"><div class="band-main"></div><div class="band-accent"></div></div>

  <div class="cards">
    <div class="card"><div class="card-label">Periodo</div><div class="card-value">${escapeHtml(period)}</div></div>
    <div class="card"><div class="card-label">Departamento</div><div class="card-value">${escapeHtml(departmentLabel)}</div></div>
    <div class="card"><div class="card-label">Generado por</div><div class="card-value">${escapeHtml(adminName)}</div></div>
    <div class="card"><div class="card-label">Total de registros</div><div class="card-value">${total}</div></div>
  </div>

  <div class="section-title">Resumen de actividad</div>
  <div class="summary">${summaryCards.join("")}</div>

  ${loansSection + returnsSection + incidencesSection}

  <div class="footer">
    <div><span class="footer-brand">Trady</span>Informe generado automáticamente</div>
    <div>Contiene datos personales: trátalo conforme al RGPD</div>
  </div>
</body>
</html>`;
}

// ---------- Generación ----------

export async function createHistoryExport(
  filters: ExportFilters
): Promise<ExportResult> {
  const {
    adminId, from, to, department,
    includeLoans, includeReturns, includeIncidences,
  } = filters;

  if (from > to) {
    throw new Error("La fecha inicial no puede ser posterior a la fecha final.");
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

  // 1) Leer las colecciones completas. El periodo se filtra después, en el
  //    móvil, con un lector de fechas tolerante: así ningún documento se pierde
  //    por tener la fecha guardada con otro tipo o formato.
  const [allLoans, allReturns, allIncidences] = await Promise.all([
    readCollection<Omit<Loan, "id">>("loans", "los préstamos") as Promise<Loan[]>,
    readCollection<Omit<Return, "id">>("returns", "las devoluciones") as Promise<Return[]>,
    includeIncidences
      ? (readCollection<Omit<Incidence, "id">>("incidences", "las incidencias") as Promise<Incidence[]>)
      : Promise.resolve([] as Incidence[]),
  ]);

  const inRange = (value: unknown) => {
    const date = dateFromFirestore(value);
    return !!date && date >= from && date <= to;
  };

  const loansInPeriod = includeLoans ? allLoans.filter((l) => inRange(l.start_date)) : [];
  const returnsInPeriod = includeReturns ? allReturns.filter((r) => inRange(r.date)) : [];
  const incidencesInPeriod = includeIncidences ? allIncidences.filter((i) => inRange(i.date)) : [];

  const diagnostic =
    `Leídos en la base de datos: ${allLoans.length} préstamos, ${allReturns.length} devoluciones` +
    (includeIncidences ? `, ${allIncidences.length} incidencias` : "") +
    `. Dentro del periodo: ${loansInPeriod.length}, ${returnsInPeriod.length}` +
    (includeIncidences ? `, ${incidencesInPeriod.length}` : "") +
    ".";

  // 2) Relaciones entre documentos
  const loansById = new Map(allLoans.map((l) => [l.id, l]));
  const returnsById = new Map(allReturns.map((r) => [r.id, r]));

  const returnByLoanId = new Map<string, Return>();
  allReturns.forEach((r) => {
    const previous = returnByLoanId.get(r.id_loan);
    const time = dateFromFirestore(r.date)?.getTime() ?? 0;
    const previousTime = previous ? dateFromFirestore(previous.date)?.getTime() ?? 0 : -1;
    if (!previous || time > previousTime) returnByLoanId.set(r.id_loan, r);
  });

  const itemIdOfReturn = (r: Return) => r.id_item ?? loansById.get(r.id_loan)?.id_item;
  const userIdOfReturn = (r: Return) => r.id_user ?? loansById.get(r.id_loan)?.id_user;

  // 3) Artículos y usuarios que hacen falta
  const itemIds = new Set<string>();
  const userIds = new Set<string>();

  const addIds = (itemId?: string, userId?: string) => {
    if (itemId) itemIds.add(itemId);
    if (userId) userIds.add(userId);
  };

  loansInPeriod.forEach((l) => addIds(l.id_item, l.id_user));
  returnsInPeriod.forEach((r) => addIds(itemIdOfReturn(r), userIdOfReturn(r)));
  incidencesInPeriod.forEach((i) => {
    const r = returnsById.get(i.id_return);
    addIds(r ? itemIdOfReturn(r) : undefined, i.id_user ?? (r ? userIdOfReturn(r) : undefined));
  });

  const [itemsById, usersById] = await Promise.all([
    loadById<Omit<Item, "id">>("items", itemIds),
    loadById<Omit<User, "id">>("users", userIds),
  ]);

  const selectedDepartments = department ? [department] : permittedDepartments;

  // Devuelve null si el registro es de otro departamento.
  // Si el artículo no existe, devuelve un Ctx con "Artículo eliminado".
  const resolve = (
    itemId: string | undefined,
    userId: string | undefined,
    fallbackDepartment?: ItemDepartment
  ): Ctx | null => {
    const item = itemId ? itemsById.get(itemId) : undefined;
    const itemDepartment = item?.department ?? fallbackDepartment;

    if (itemDepartment && !selectedDepartments.includes(itemDepartment)) {
      return null;
    }

    const user = userId ? usersById.get(userId) : undefined;

    return {
      itemName: item?.name ?? "Artículo eliminado",
      category: item ? TYPE_LABELS[item.type] : "—",
      department: itemDepartment ? DEPARTMENT_LABELS[itemDepartment] : "—",
      userName: user ? `${user.name} ${user.lastname}`.trim() : "Usuario no disponible",
      email: user?.email ?? "—",
      degree: user?.degree ? DEGREE_LABELS[user.degree] ?? user.degree : "",
    };
  };

  const now = new Date();

  // 4) Filas de préstamos
  const loanRows: LoanRow[] = [];
  for (const loan of loansInPeriod) {
    const date = dateFromFirestore(loan.start_date);
    const ctx = resolve(loan.id_item, loan.id_user);
    if (!date || !ctx) continue;

    const status = loanStatus(loan, now);
    const linkedReturn = returnByLoanId.get(loan.id);
    const returnDate = linkedReturn ? dateFromFirestore(linkedReturn.date) : null;

    loanRows.push({
      ...ctx,
      ref: `LN-${loan.id.slice(0, 8)}`,
      date,
      limit: dateFromFirestore(loan.limit_date),
      status: status.label,
      tone: status.tone,
      returnInfo: linkedReturn
        ? returnDate
          ? `Devuelto el ${formatDay(returnDate)}`
          : "Devolución registrada"
        : "—",
    });
  }

  // 5) Filas de devoluciones
  const returnRows: ReturnRow[] = [];
  for (const record of returnsInPeriod) {
    const date = dateFromFirestore(record.date);
    const ctx = resolve(itemIdOfReturn(record), userIdOfReturn(record), record.department);
    if (!date || !ctx) continue;

    const loan = loansById.get(record.id_loan);
    const limit = loan ? dateFromFirestore(loan.limit_date) : null;
    const status = returnStatus(record);
    const confirmedAt = dateFromFirestore(record.confirmed_at);

    let timing = "—";
    let timingTone: Tone = "info";
    if (limit) {
      if (date > limit) {
        const daysLate = Math.ceil((date.getTime() - limit.getTime()) / DAY_MS);
        timing = `Con ${plural(daysLate, "día", "días")} de retraso`;
        timingTone = "bad";
      } else {
        timing = "A tiempo";
        timingTone = "ok";
      }
    }

    returnRows.push({
      ...ctx,
      ref: `DV-${record.id.slice(0, 8)}`,
      date,
      limit,
      timing,
      timingTone,
      status: status.label,
      tone: status.tone,
      confirmedInfo: confirmedAt ? `Confirmada el ${formatDateTime(confirmedAt)}` : "",
    });
  }

  // 6) Filas de incidencias
  const incidenceRows: IncidenceRow[] = [];
  for (const incidence of incidencesInPeriod) {
    const date = dateFromFirestore(incidence.date);
    const linkedReturn = returnsById.get(incidence.id_return);
    const ctx = resolve(
      linkedReturn ? itemIdOfReturn(linkedReturn) : undefined,
      incidence.id_user ?? (linkedReturn ? userIdOfReturn(linkedReturn) : undefined),
      linkedReturn?.department
    );
    if (!date || !ctx) continue;

    incidenceRows.push({
      ...ctx,
      ref: `INC-${incidence.id.slice(0, 8)}`,
      date,
      typeLabel: INCIDENCE_LABELS[incidence.type] ?? "Incidencia",
      tone: INCIDENCE_TONES[incidence.type] ?? "warn",
      description: (incidence.description ?? "").trim(),
      returnRef: `DV-${String(incidence.id_return ?? "").slice(0, 8)}`,
    });
  }

  loanRows.sort((a, b) => b.date.getTime() - a.date.getTime());
  returnRows.sort((a, b) => b.date.getTime() - a.date.getTime());
  incidenceRows.sort((a, b) => b.date.getTime() - a.date.getTime());

  const rowCount = loanRows.length + returnRows.length + incidenceRows.length;

  if (rowCount === 0) {
    throw new Error(`No hay registros que coincidan con los filtros. ${diagnostic}`);
  }

  const summaryParts: string[] = [];
  if (includeLoans) summaryParts.push(plural(loanRows.length, "préstamo", "préstamos"));
  if (includeReturns) summaryParts.push(plural(returnRows.length, "devolución", "devoluciones"));
  if (includeIncidences) summaryParts.push(plural(incidenceRows.length, "incidencia", "incidencias"));

  const notes = [diagnostic];

  // 7) Crear el PDF
  const departmentLabel = department
    ? DEPARTMENT_LABELS[department]
    : selectedDepartments.map((item) => DEPARTMENT_LABELS[item]).join(", ");

  const stamp = new Date();
  const filename = `trady-informe-${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(
    stamp.getDate()
  )}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}.pdf`;

  const fontCss = await getPdfFontCss();

  const html = htmlFromData({
    loanRows,
    returnRows,
    incidenceRows,
    includeLoans,
    includeReturns,
    includeIncidences,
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
    margins: { left: 34, right: 34, top: 28, bottom: 28 }, // solo iOS
  });

  // Copia el PDF generado con un nombre reconocible para compartirlo.
  const generatedFile = new File(pdf.uri);
  const namedFile = new File(Paths.cache, filename);
  generatedFile.copy(namedFile);

  return {
    filename,
    rowCount,
    uri: namedFile.uri,
    summary: summaryParts.join(", "),
    notes,
  };
}

export async function shareHistoryExport(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("La opción de compartir no está disponible en este dispositivo.");
  }

  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf",
    dialogTitle: "Compartir informe de Trady",
    UTI: "com.adobe.pdf",
  });
}
