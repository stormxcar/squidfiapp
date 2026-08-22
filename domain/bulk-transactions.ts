export const MAX_BULK_TRANSACTION_SELECTION = 1000;
export const MAX_TRANSACTION_LABELS = 10;
export const MAX_TRANSACTION_LABEL_LENGTH = 24;

export type BulkTransactionKind = "expense" | "income" | "transfer";

export function normalizeTransactionLabel(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi-VN");
}

export function transactionLabelError(value: string) {
  const normalized = normalizeTransactionLabel(value);
  if (!normalized) return "Nhập tên nhãn trước khi lưu.";
  if (normalized.length > MAX_TRANSACTION_LABEL_LENGTH) return `Nhãn tối đa ${MAX_TRANSACTION_LABEL_LENGTH} ký tự.`;
  return null;
}

export function summarizeBulkKinds(kinds: Iterable<BulkTransactionKind>) {
  const values = new Set(kinds);
  const editableKinds = [...values].filter((kind): kind is Exclude<BulkTransactionKind, "transfer"> => kind !== "transfer");
  return {
    hasTransfer: values.has("transfer"),
    editableKind: editableKinds.length === 1 ? editableKinds[0] : null,
    hasMixedEditableKinds: editableKinds.length > 1,
  };
}
