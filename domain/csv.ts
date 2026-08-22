export type CsvTable = { headers: string[]; rows: string[][] };
export type CsvColumnMapping = {
  date: number | undefined;
  amount: number | undefined;
  credit: number | undefined;
  debit: number | undefined;
  note: number | undefined;
  kind: number | undefined;
  account: number | undefined;
  category: number | undefined;
};

/** Escapes one CSV cell and neutralizes spreadsheet formula injection. */
export function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = typeof value === "string" && /^[\t\r ]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Keeps imported text as text when a spreadsheet opens the generated file. */
export function spreadsheetText(value: unknown) {
  const raw = String(value ?? "");
  return typeof value === "string" && /^[\t\r ]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
}

/** Parses RFC 4180-style CSV, including quoted commas, escaped quotes and newlines. */
export function parseCsv(input: string): CsvTable {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else cell += character;
      continue;
    }
    if (character === '"' && cell.length === 0) quoted = true;
    else if (character === ",") { row.push(cell.trim()); cell = ""; }
    else if (character === "\n" || character === "\r") {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(cell.trim()); cell = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else cell += character;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell.trim()); if (row.some((value) => value.length > 0)) rows.push(row); }
  const headers = (rows.shift() ?? []).map((header) => header.replace(/^\uFEFF/, "").trim());
  // Preserve malformed rows so preview can report them instead of silently
  // dropping bank data. Missing cells are consumed as empty strings.
  return { headers, rows };
}

export function normalizeCsvHeader(value: string) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");
}

export function inferCsvColumnMapping(headers: string[]): CsvColumnMapping {
  const normalized = headers.map((header, index) => ({ key: normalizeCsvHeader(header), index }));
  const find = (names: string[]) => {
    const aliases = names.map(normalizeCsvHeader);
    return normalized.find(({ key }) => aliases.some((alias) => key === alias || key.includes(alias) || alias.includes(key)))?.index;
  };
  return {
    date: find(["ngày", "date", "transactiondate", "valuedate", "postingdate"]),
    amount: find(["số tiền", "amount", "money", "giá trị", "transactionamount"]),
    credit: find(["ghi có", "credit", "cr", "deposit", "tiền vào"]),
    debit: find(["ghi nợ", "debit", "dr", "withdrawal", "tiền ra"]),
    note: find(["nội dung", "mô tả", "description", "memo", "diễn giải", "remarks"]),
    kind: find(["loại", "type", "transactiontype", "debitcredit", "drcr"]),
    account: find(["tài khoản", "account", "accountname", "số tài khoản"]),
    category: find(["danh mục", "category", "categoryname"]),
  };
}

export function parseImportKind(value: string, amount: number): "income" | "expense" {
  const normalized = normalizeCsvHeader(value);
  if (["thu", "income", "credit", "cr", "deposit", "tienvao"].includes(normalized)) return "income";
  if (["chi", "expense", "debit", "dr", "withdrawal", "tienra"].includes(normalized)) return "expense";
  return amount >= 0 ? "income" : "expense";
}

export function parseImportAmount(value: string) {
  const clean = value.trim().replace(/[₫đ\s]/gi, "");
  if (!clean) return 0;
  const negative = clean.startsWith("-") || (clean.startsWith("(") && clean.endsWith(")"));
  const digits = clean.replace(/[(),+-]/g, "").replace(/\./g, "").replace(/,(?=\d{1,2}$)/, "");
  const amount = Number(digits);
  if (!Number.isFinite(amount)) return 0;
  return (negative ? -1 : 1) * Math.round(amount);
}

export function parseImportDate(value: string) {
  const trimmed = value.trim();
  const [day, month, year] = trimmed.split(/[/.\-]/).map(Number);
  if (day && month && year && year > 1900) return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return null;
}
