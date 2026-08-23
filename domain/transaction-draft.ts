export type TransactionDraftKind = "expense" | "income" | "transfer";

export type TransactionDraft = {
  kind: TransactionDraftKind;
  amountMinor: number | null;
  occurredOn: string | null;
  categoryName: string | null;
  accountName: string | null;
  destinationAccountName: string | null;
  merchantName: string | null;
  note: string;
  confidence: number;
  warnings: string[];
  source: "voice" | "ocr";
  rawText?: string;
};

export type DraftCategory = {
  name: string;
  kind?: TransactionDraftKind;
};

export type VoiceDraftContext = {
  accounts?: string[];
  categories?: DraftCategory[];
  now?: Date;
  transcriptionConfidence?: number;
};

const stripMarks = (value: string) =>
  value
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s.,/\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const isoLocal = (value: Date) =>
  `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;

function validIsoDate(year: number, month: number, day: number) {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  )
    return null;
  return isoLocal(date);
}

function parseSpokenDate(normalized: string, now: Date): string | null {
  if (/\bhom kia\b/.test(normalized)) {
    const date = new Date(now);
    date.setDate(date.getDate() - 2);
    return isoLocal(date);
  }
  if (/\bhom qua\b/.test(normalized)) {
    const date = new Date(now);
    date.setDate(date.getDate() - 1);
    return isoLocal(date);
  }
  if (/\bhom nay\b/.test(normalized)) return isoLocal(now);

  const fullDate = normalized.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
  if (fullDate) {
    const year = Number(fullDate[3]) < 100 ? 2000 + Number(fullDate[3]) : Number(fullDate[3]);
    return validIsoDate(year, Number(fullDate[2]), Number(fullDate[1]));
  }
  const shortDate = normalized.match(/\b(?:ngay\s*)?(\d{1,2})[\/-](\d{1,2})\b/);
  if (shortDate)
    return validIsoDate(now.getFullYear(), Number(shortDate[2]), Number(shortDate[1]));
  return null;
}

function numericTokenValue(token: string) {
  const compact = token.replace(/\s/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(compact))
    return Number(compact.replace(/[.,]/g, ""));
  const decimal = compact.replace(",", ".");
  const value = Number(decimal);
  return Number.isFinite(value) ? value : null;
}

const wordDigits: Record<string, number> = {
  khong: 0,
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  tu: 4,
  nam: 5,
  lam: 5,
  sau: 6,
  bay: 7,
  tam: 8,
  chin: 9,
  muoi: 10,
};

function parseSmallVietnameseNumber(words: string[]) {
  let result = 0;
  let current = 0;
  let touched = false;
  for (const word of words) {
    const digit = wordDigits[word];
    if (digit === undefined) continue;
    touched = true;
    if (word === "muoi") {
      current = current === 0 ? 10 : current * 10;
    } else if (current >= 10 && current % 10 === 0) {
      current += digit;
    } else {
      current = digit;
    }
  }
  result += current;
  return touched ? result : null;
}

function amountFromSpeech(normalized: string): number | null {
  const compactMillion = normalized.match(/\b(\d+)\s*tr\s*(\d{1,2})\b/);
  if (compactMillion)
    return Number(compactMillion[1]) * 1_000_000 +
      Number(compactMillion[2]) * (compactMillion[2].length === 1 ? 100_000 : 10_000);

  const scaled = [
    ...normalized.matchAll(
      /\b(\d{1,3}(?:[.,]\d{3})*|\d+(?:[.,]\d+)?)\s*(trieu|tr|nghin|ngan|k)\b/g,
    ),
  ];
  if (scaled.length) {
    const values = scaled
      .map((match) => {
        const base = numericTokenValue(match[1]);
        if (base === null) return null;
        const multiplier = match[2] === "trieu" || match[2] === "tr" ? 1_000_000 : 1_000;
        return Math.round(base * multiplier);
      })
      .filter((value): value is number => value !== null);
    if (values.length) return Math.max(...values);
  }

  const wordScale = normalized.match(
    /\b((?:(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi)\s*)+)\s*(trieu|nghin|ngan)\b/,
  );
  if (wordScale) {
    const base = parseSmallVietnameseNumber(wordScale[1].trim().split(/\s+/));
    if (base !== null)
      return base * (wordScale[2] === "trieu" ? 1_000_000 : 1_000);
  }

  const plain = [...normalized.matchAll(/\b\d{1,3}(?:[.,]\d{3})+\b|\b\d{4,12}\b/g)]
    .map((match) => numericTokenValue(match[0]))
    .filter((value): value is number => value !== null && value > 0);
  return plain.length ? Math.max(...plain) : null;
}

function detectKind(normalized: string): TransactionDraftKind {
  if (/\b(chuyen|chuyen khoan)\b/.test(normalized)) return "transfer";
  if (/\b(nhan|luong|thu nhap|duoc tra|hoan tien|tien vao)\b/.test(normalized))
    return "income";
  return "expense";
}

function findNamedValue(text: string, values: string[]) {
  const normalizedText = stripMarks(text);
  return (
    values
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .find((value) => normalizedText.includes(stripMarks(value))) ?? null
  );
}

function findTransferAccounts(normalized: string, accounts: string[]) {
  const sourceText = normalized.match(/\btu\s+(.+?)(?=\s+(?:sang|den|vao)\s+|$)/)?.[1] ?? "";
  const destinationText = normalized.match(/\b(?:sang|den|vao)\s+(.+)$/)?.[1] ?? "";
  let accountName = findNamedValue(sourceText, accounts);
  let destinationAccountName = findNamedValue(destinationText, accounts);

  if (!accountName || !destinationAccountName) {
    const mentioned = accounts
      .map((name) => ({ name, index: normalized.indexOf(stripMarks(name)) }))
      .filter((item) => item.index >= 0)
      .sort((a, b) => a.index - b.index);
    accountName ??= mentioned[0]?.name ?? null;
    destinationAccountName ??=
      mentioned.find((item) => item.name !== accountName)?.name ?? null;
  }
  if (destinationAccountName === accountName) destinationAccountName = null;
  return { accountName, destinationAccountName };
}

const categoryKeywords: { pattern: RegExp; names: string[] }[] = [
  { pattern: /\b(an|uong|com|pho|bun|cafe|ca phe|tra sua|an trua|an sang|an toi)\b/, names: ["Ăn uống", "Ẩm thực"] },
  { pattern: /\b(xang|grab|taxi|xe buyt|di chuyen|gui xe)\b/, names: ["Di chuyển", "Đi lại", "Xăng xe"] },
  { pattern: /\b(sieu thi|mua sam|quan ao|shopee|lazada)\b/, names: ["Mua sắm"] },
  { pattern: /\b(dien|nuoc|internet|wifi|hoa don)\b/, names: ["Hóa đơn", "Điện nước"] },
  { pattern: /\b(luong|thuong|thu nhap)\b/, names: ["Lương", "Thu nhập"] },
];

function findCategory(
  normalized: string,
  categories: DraftCategory[],
  kind: TransactionDraftKind,
) {
  const eligible = categories.filter((item) => !item.kind || item.kind === kind);
  const direct = findNamedValue(normalized, eligible.map((item) => item.name));
  if (direct) return direct;
  for (const rule of categoryKeywords) {
    if (!rule.pattern.test(normalized)) continue;
    const match = eligible.find((item) =>
      rule.names.some((name) => {
        const wanted = stripMarks(name);
        const actual = stripMarks(item.name);
        return actual.includes(wanted) || wanted.includes(actual);
      }),
    );
    if (match) return match.name;
  }
  return null;
}

function cleanNote(text: string) {
  return text.trim().replace(/\s+/g, " ").slice(0, 160);
}

export function parseVoiceTransactionText(
  text: string,
  context: VoiceDraftContext = {},
): TransactionDraft {
  const rawText = cleanNote(text);
  const normalized = stripMarks(rawText);
  const kind = detectKind(normalized);
  const amountMinor = amountFromSpeech(normalized);
  const occurredOn = parseSpokenDate(normalized, context.now ?? new Date());
  const matchedAccounts =
    kind === "transfer"
      ? findTransferAccounts(normalized, context.accounts ?? [])
      : {
          accountName: findNamedValue(normalized, context.accounts ?? []),
          destinationAccountName: null,
        };
  const { accountName, destinationAccountName } = matchedAccounts;
  const categoryName = findCategory(normalized, context.categories ?? [], kind);
  const warnings: string[] = [];
  if (!amountMinor) warnings.push("Chưa nhận diện được số tiền.");
  if (!accountName) warnings.push("Chưa nhận diện được tài khoản.");
  if (kind !== "transfer" && !categoryName)
    warnings.push("Chưa nhận diện được danh mục.");
  if (kind === "transfer" && !destinationAccountName)
    warnings.push("Chưa nhận diện được tài khoản nhận.");
  else if (kind === "transfer")
    warnings.push("Hãy kiểm tra hai tài khoản trước khi lưu giao dịch chuyển tiền.");

  const transcriptionConfidence = Math.max(
    0,
    Math.min(1, context.transcriptionConfidence ?? (rawText ? 0.72 : 0)),
  );
  const completeness =
    (amountMinor ? 0.4 : 0) +
    (accountName ? 0.2 : 0) +
    (categoryName || (kind === "transfer" && destinationAccountName) ? 0.2 : 0) +
    (occurredOn ? 0.1 : 0) +
    (rawText ? 0.1 : 0);
  const confidence = Math.round((completeness * 0.7 + transcriptionConfidence * 0.3) * 100) / 100;
  if (confidence < 0.7)
    warnings.push("Độ tin cậy còn thấp; hãy kiểm tra kỹ bản nháp.");

  return {
    kind,
    amountMinor,
    occurredOn,
    categoryName,
    accountName,
    destinationAccountName,
    merchantName: null,
    note: rawText,
    confidence,
    warnings: [...new Set(warnings)],
    source: "voice",
    rawText,
  };
}
