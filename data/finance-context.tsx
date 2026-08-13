import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import { parseVndToMinor } from "@/domain/money";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/data/auth-context";
import { clearBalanceWidget, updateBalanceWidget } from "@/lib/balance-widget";

export type TransactionKind = "Chi" | "Thu" | "Chuyển";
export type FinanceTransaction = {
  id: string;
  title: string;
  category: string;
  categoryId: string | null;
  amount: number;
  icon: string;
  date: string;
  account: string;
  accountId: string;
  occurredOn: string;
  kind: "expense" | "income" | "transfer";
  transferPairId: string | null;
  transferDirection: "in" | "out" | null;
  updatedAt: string;
};
export type FinanceAccount = { id: string; name: string; type: string; openingBalance: number; updatedAt: string };
export type FinanceCategory = { id: string; name: string; kind: "expense" | "income" | "transfer"; icon: string; updatedAt: string };
export type FinanceBudget = { id: string; name: string; icon: string; spent: number; limit: number; periodStart: string; periodEnd: string; rolloverEnabled: boolean; rollover: number; projected: number; projectedOverrun: number };
export type FinanceCursor = { occurredOn: string; id: string } | null;
export type FinanceTransactionQuery = {
  search?: string;
  kind?: "expense" | "income" | "transfer";
  accountId?: string;
  categoryId?: string;
  amountMin?: number;
  amountMax?: number;
  dateStart?: string;
  dateEnd?: string;
};

type AddParams = {
  kind: TransactionKind;
  amountInput: string;
  note: string;
  account: string;
  category: string;
  occurredOn: string;
  destinationAccount?: string;
};

type AccountParams = { name: string; type: FinanceAccount["type"]; openingBalanceInput: string };
type CategoryParams = { name: string; kind: FinanceCategory["kind"]; icon: string };
type BudgetParams = { categoryId: string; limitInput: string; periodStart: string; periodEnd: string; rolloverEnabled?: boolean };

type FinanceContextValue = {
  transactions: FinanceTransaction[];
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  budgets: FinanceBudget[];
  balance: number;
  monthIncome: number;
  monthExpense: number;
  loading: boolean;
  error: string | null;
  addTransaction: (params: AddParams) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  deleteTransactions: (ids: string[]) => Promise<void>;
  duplicateTransaction: (id: string) => Promise<void>;
  restoreDeletedTransaction: (transaction: FinanceTransaction) => Promise<void>;
  createAccount: (params: AccountParams) => Promise<void>;
  updateAccount: (id: string, params: AccountParams) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  createCategory: (params: CategoryParams) => Promise<void>;
  updateCategory: (id: string, params: CategoryParams) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  createBudget: (params: BudgetParams) => Promise<void>;
  updateBudget: (id: string, params: BudgetParams) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  hasMore: boolean;
  loadingMore: boolean;
  transactionQuery: FinanceTransactionQuery;
  setTransactionQuery: Dispatch<SetStateAction<FinanceTransactionQuery>>;
};

const FinanceContext = createContext<FinanceContextValue | null>(null);

const formatTransactionDate = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
const parseNonNegativeVnd = (input: string) => {
  const normalized = input.replace(/[.\s,₫đ]/gi, "").trim();
  if (!normalized || normalized === "0") return 0;
  return parseVndToMinor(input);
};

const mapTransactionRow = (row: any): FinanceTransaction => {
  const sign = row.kind === "income" || row.transfer_direction === "in" ? 1 : -1;
  const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
  const account = Array.isArray(row.accounts) ? row.accounts[0] : row.accounts;
  const categoryName = row.category_name ?? category?.name;
  const accountName = row.account_name ?? account?.name;
  return {
    id: row.id,
    title: row.note || (row.kind === "income" ? "Khoản thu" : row.kind === "transfer" ? `Chuyển tiền ${row.transfer_direction === "in" ? "vào" : "ra"}` : "Khoản chi"),
    category: categoryName ?? "Chưa phân loại",
    categoryId: row.category_id,
    amount: sign * Number(row.amount_minor),
    icon: row.category_icon_key ?? category?.icon_key ?? "receipt-outline",
    date: formatTransactionDate(row.occurred_on),
    account: accountName ?? "Tài khoản đã xóa",
    accountId: row.account_id,
    occurredOn: row.occurred_on,
    kind: row.kind,
    transferPairId: row.transfer_pair_id,
    transferDirection: row.transfer_direction,
    updatedAt: row.updated_at,
  };
};

const isSearchRpcMissing = (error: { code?: string; message?: string } | null) =>
  Boolean(error && (error.code === "42883" || error.code === "PGRST202" || error.message?.includes("search_transactions")));

const isUpdatedAtMissing = (error: { code?: string; message?: string } | null) =>
  Boolean(error && (error.code === "42703" || error.code === "PGRST204") && error.message?.toLowerCase().includes("updated_at"));

const legacyTransactionQuery = (userId: string, query: FinanceTransactionQuery, cursor: FinanceCursor) => {
  let builder: any = supabase
    .from("transactions")
    .select("id,kind,amount_minor,note,occurred_on,account_id,category_id,transfer_pair_id,transfer_direction,updated_at,accounts(name),categories(name,icon_key)")
    .eq("owner_id", userId)
    .order("occurred_on", { ascending: false })
    .order("id", { ascending: false })
    .limit(50);
  if (cursor) builder = builder.or(`occurred_on.lt.${cursor.occurredOn},and(occurred_on.eq.${cursor.occurredOn},id.lt.${cursor.id})`);
  const search = query.search?.trim();
  if (search) builder = builder.ilike("note", `%${search.replace(/[\\%_]/g, "\\$&").slice(0, 80)}%`);
  if (query.kind) builder = builder.eq("kind", query.kind);
  if (query.accountId) builder = builder.eq("account_id", query.accountId);
  if (query.categoryId) builder = builder.eq("category_id", query.categoryId);
  if (typeof query.amountMin === "number") builder = builder.gte("amount_minor", query.amountMin);
  if (typeof query.amountMax === "number") builder = builder.lte("amount_minor", query.amountMax);
  if (query.dateStart) builder = builder.gte("occurred_on", query.dateStart);
  if (query.dateEnd) builder = builder.lte("occurred_on", query.dateEnd);
  return builder;
};

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { session, loading: authLoading } = useAuth();
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [rawBudgets, setRawBudgets] = useState<any[]>([]);
  const [budgetSpent, setBudgetSpent] = useState<Map<string, number>>(new Map());
  const [budgetForecast, setBudgetForecast] = useState<Map<string, { rollover: number; projected: number; overrun: number }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<FinanceCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactionQuery, setTransactionQuery] = useState<FinanceTransactionQuery>({});

  const refresh = useCallback(async () => {
    const userId = session?.user.id;
    if (!userId) {
      setTransactions([]);
      setAccounts([]);
      setCategories([]);
      setRawBudgets([]);
      setBudgetSpent(new Map());
      setBudgetForecast(new Map());
      setCursor(null);
      setHasMore(false);
      setLoading(false);
      return;
    }
    setError(null);
    const transactionQueryResult = supabase.rpc("search_transactions", {
      p_owner_id: userId,
      p_search: transactionQuery.search?.trim() || null,
      p_kind: transactionQuery.kind ?? null,
      p_account_id: transactionQuery.accountId ?? null,
      p_category_id: transactionQuery.categoryId ?? null,
      p_amount_min: transactionQuery.amountMin ?? null,
      p_amount_max: transactionQuery.amountMax ?? null,
      p_date_start: transactionQuery.dateStart ?? null,
      p_date_end: transactionQuery.dateEnd ?? null,
      p_cursor_occurred_on: null,
      p_cursor_id: null,
      p_limit: 50,
    });

    let [transactionResult, accountResult, categoryResult, budgetResult, budgetSpendResult, budgetForecastResult] = await Promise.all([
      transactionQueryResult,
      supabase.from("accounts").select("id,name,type,opening_balance_minor,updated_at").eq("owner_id", userId).eq("is_archived", false).order("created_at"),
      supabase.from("categories").select("id,name,kind,icon_key,updated_at").eq("owner_id", userId).order("name"),
      supabase.from("budgets").select("id,limit_minor,period_start,period_end,category_id,rollover_enabled,rollover_minor,updated_at,categories(name,icon_key)").eq("owner_id", userId).order("period_start", { ascending: false }),
      supabase.rpc("get_budget_spend", { p_owner_id: userId }),
      supabase.rpc("get_budget_forecast", { p_owner_id: userId }),
    ]);
    if (isSearchRpcMissing(transactionResult.error)) transactionResult = await legacyTransactionQuery(userId, transactionQuery, null);
    if (isUpdatedAtMissing(categoryResult.error)) categoryResult = (await supabase.from("categories").select("id,name,kind,icon_key").eq("owner_id", userId).order("name")) as typeof categoryResult;
    const firstError = transactionResult.error ?? accountResult.error ?? categoryResult.error ?? budgetResult.error ?? budgetSpendResult.error ?? budgetForecastResult.error;
    if (firstError) {
      setError(firstError.message);
      setLoading(false);
      throw firstError;
    }
    const mappedTransactions = (transactionResult.data ?? []).map(mapTransactionRow);
    setTransactions(mappedTransactions);
    const last = mappedTransactions.at(-1);
    setCursor(last ? { occurredOn: last.occurredOn, id: last.id } : null);
    setHasMore((transactionResult.data ?? []).length === 50);
    setAccounts((accountResult.data ?? []).map((row: any) => ({ id: row.id, name: row.name, type: row.type, openingBalance: Number(row.opening_balance_minor), updatedAt: row.updated_at })));
    setCategories((categoryResult.data ?? []).map((row: any) => ({ id: row.id, name: row.name, kind: row.kind, icon: row.icon_key, updatedAt: row.updated_at })));
    setRawBudgets(budgetResult.data ?? []);
    setBudgetSpent(new Map((budgetSpendResult.data ?? []).map((row: any) => [row.budget_id, Number(row.spent_minor)])));
    setBudgetForecast(new Map((budgetForecastResult.data ?? []).map((row: any) => [row.budget_id, { rollover: Number(row.rollover_minor), projected: Number(row.projected_minor), overrun: Number(row.projected_overrun_minor) }])));
    setLoading(false);
  }, [session?.user.id, transactionQuery]);

  const loadMore = useCallback(async () => {
    const userId = session?.user.id;
    if (!userId || !cursor || !hasMore || loadingMore) return;
    setLoadingMore(true);
    let { data, error: queryError } = await supabase.rpc("search_transactions", {
      p_owner_id: userId,
      p_search: transactionQuery.search?.trim() || null,
      p_kind: transactionQuery.kind ?? null,
      p_account_id: transactionQuery.accountId ?? null,
      p_category_id: transactionQuery.categoryId ?? null,
      p_amount_min: transactionQuery.amountMin ?? null,
      p_amount_max: transactionQuery.amountMax ?? null,
      p_date_start: transactionQuery.dateStart ?? null,
      p_date_end: transactionQuery.dateEnd ?? null,
      p_cursor_occurred_on: cursor.occurredOn,
      p_cursor_id: cursor.id,
      p_limit: 50,
    });
    if (isSearchRpcMissing(queryError)) ({ data, error: queryError } = await legacyTransactionQuery(userId, transactionQuery, cursor));
    if (queryError) {
      setLoadingMore(false);
      setError(queryError.message);
      throw queryError;
    }
    const mapped = (data ?? []).map(mapTransactionRow);
    setTransactions((current) => [...current, ...mapped]);
    const last = mapped.at(-1);
    setCursor(last ? { occurredOn: last.occurredOn, id: last.id } : cursor);
    setHasMore(mapped.length === 50);
    setLoadingMore(false);
  }, [cursor, hasMore, loadingMore, session?.user.id, transactionQuery]);

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    void refresh().catch(() => undefined);
  }, [authLoading, refresh]);

  const budgets = useMemo<FinanceBudget[]>(() => rawBudgets.map((row) => {
    const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
    const spent = budgetSpent.get(row.id) ?? 0;
    const forecast = budgetForecast.get(row.id);
    return {
      id: row.id,
      name: category?.name ?? "Chưa phân loại",
      icon: category?.icon_key ?? "pie-chart-outline",
      spent,
      limit: Number(row.limit_minor),
      periodStart: row.period_start,
      periodEnd: row.period_end,
      rolloverEnabled: Boolean(row.rollover_enabled),
      rollover: forecast?.rollover ?? Number(row.rollover_minor ?? 0),
      projected: forecast?.projected ?? spent,
      projectedOverrun: forecast?.overrun ?? 0,
    };
  }), [budgetForecast, budgetSpent, rawBudgets]);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthTransactions = transactions.filter((item) => item.occurredOn.startsWith(currentMonth));
  const monthIncome = monthTransactions.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amount, 0);
  const monthExpense = monthTransactions.filter((item) => item.kind === "expense").reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const balance = accounts.reduce((sum, item) => sum + item.openingBalance, 0) + transactions.reduce((sum, item) => sum + item.amount, 0);

  useEffect(() => {
    if (!session?.user.id) {
      void clearBalanceWidget().catch(() => undefined);
      return;
    }
    void updateBalanceWidget(balance).catch(() => undefined);
  }, [balance, session?.user.id]);

  const value = useMemo<FinanceContextValue>(() => ({
    transactions,
    accounts,
    categories,
    budgets,
    balance,
    monthIncome,
    monthExpense,
    loading,
    error,
    addTransaction: async ({ kind, amountInput, note, account, category, occurredOn, destinationAccount }) => {
      const userId = session?.user.id;
      if (!userId) throw new Error("Bạn cần đăng nhập để lưu giao dịch");
      const accountRow = accounts.find((item) => item.name === account);
      const dbKind = kind === "Thu" ? "income" : kind === "Chuyển" ? "transfer" : "expense";
      const expectedCategory = dbKind === "income" ? "Thu nhập" : dbKind === "transfer" ? "Chuyển khoản" : category;
      const categoryRow = categories.find((item) => item.name === expectedCategory && item.kind === dbKind);
      if (!accountRow || !categoryRow) throw new Error("Tài khoản hoặc danh mục không còn khả dụng");
      let insertError;
      if (dbKind === "transfer") {
        const destination = accounts.find((item) => item.name === destinationAccount);
        if (!destination) throw new Error("Chọn tài khoản nhận tiền");
        const result = await supabase.rpc("create_internal_transfer", {
          source_account_id: accountRow.id,
          destination_account_id: destination.id,
          transfer_category_id: categoryRow.id,
          transfer_amount_minor: parseVndToMinor(amountInput),
          transfer_note: note.trim(),
          transfer_occurred_on: occurredOn,
        });
        insertError = result.error;
      } else {
        const result = await supabase.from("transactions").insert({
          owner_id: userId,
          account_id: accountRow.id,
          category_id: categoryRow.id,
          kind: dbKind,
          amount_minor: parseVndToMinor(amountInput),
          note: note.trim(),
          occurred_on: occurredOn,
        });
        insertError = result.error;
      }
      if (insertError) throw insertError;
      await refresh();
    },
    deleteTransaction: async (id) => {
      const transaction = transactions.find((item) => item.id === id);
      const query = supabase.from("transactions").delete();
      const { error: deleteError } = transaction?.transferPairId
        ? await query.eq("transfer_pair_id", transaction.transferPairId)
        : await query.eq("id", id);
      if (deleteError) throw deleteError;
      await refresh();
    },
    deleteTransactions: async (ids) => {
      const selected = transactions.filter((item) => ids.includes(item.id));
      const uniqueIds = [...new Set(selected.map((item) => item.id))];
      const pairIds = [...new Set(selected.map((item) => item.transferPairId).filter((value): value is string => Boolean(value)))];
      if (!uniqueIds.length && !pairIds.length) return;
      const { error: idError } = uniqueIds.length ? await supabase.from("transactions").delete().in("id", uniqueIds) : { error: null };
      if (idError) throw idError;
      const { error: pairError } = pairIds.length ? await supabase.from("transactions").delete().in("transfer_pair_id", pairIds) : { error: null };
      if (pairError) throw pairError;
      await refresh();
    },
    duplicateTransaction: async (id) => {
      const source = transactions.find((item) => item.id === id);
      const userId = session?.user.id;
      if (!source || !userId) throw new Error("Không tìm thấy giao dịch");
      const { error: insertError } = await supabase.from("transactions").insert({ owner_id: userId, account_id: source.accountId, category_id: source.categoryId, kind: source.kind, amount_minor: Math.abs(source.amount), note: `${source.title} (bản sao)`.slice(0, 500), occurred_on: source.occurredOn });
      if (insertError) throw insertError;
      await refresh();
    },
    restoreDeletedTransaction: async (transaction) => {
      const userId = session?.user.id;
      if (!userId) throw new Error("Bạn cần đăng nhập để khôi phục giao dịch");
      const { error: insertError } = await supabase.from("transactions").insert({ id: transaction.id, owner_id: userId, account_id: transaction.accountId, category_id: transaction.categoryId, kind: transaction.kind, amount_minor: Math.abs(transaction.amount), note: transaction.title, occurred_on: transaction.occurredOn, transfer_pair_id: transaction.transferPairId, transfer_direction: transaction.transferDirection });
      if (insertError) throw insertError;
      await refresh();
    },
    createAccount: async ({ name, type, openingBalanceInput }) => {
      const userId = session?.user.id;
      if (!userId) throw new Error("Bạn cần đăng nhập để tạo tài khoản");
      const { error: insertError } = await supabase.from("accounts").insert({ owner_id: userId, name: name.trim(), type, opening_balance_minor: parseNonNegativeVnd(openingBalanceInput) });
      if (insertError) throw insertError;
      await refresh();
    },
    updateAccount: async (id, { name, type, openingBalanceInput }) => {
      const current = accounts.find((item) => item.id === id);
      if (!current) throw new Error("Tài khoản không còn khả dụng");
      const { data, error: updateError } = await supabase.from("accounts").update({ name: name.trim(), type, opening_balance_minor: parseNonNegativeVnd(openingBalanceInput) }).eq("id", id).eq("updated_at", current.updatedAt).select("id");
      if (updateError) throw updateError;
      if (!data?.length) throw new Error("Tài khoản vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.");
      await refresh();
    },
    deleteAccount: async (id) => {
      const current = accounts.find((item) => item.id === id);
      if (!current) throw new Error("Tài khoản không còn khả dụng");
      const { data, error: deleteError } = await supabase.from("accounts").update({ is_archived: true }).eq("id", id).eq("updated_at", current.updatedAt).select("id");
      if (deleteError) throw deleteError;
      if (!data?.length) throw new Error("Tài khoản vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.");
      await refresh();
    },
    createCategory: async ({ name, kind, icon }) => {
      const userId = session?.user.id;
      if (!userId) throw new Error("Bạn cần đăng nhập để tạo danh mục");
      const { error: insertError } = await supabase.from("categories").insert({ owner_id: userId, name: name.trim(), kind, icon_key: icon });
      if (insertError) throw insertError;
      await refresh();
    },
    updateCategory: async (id, { name, kind, icon }) => {
      const current = categories.find((item) => item.id === id);
      if (!current) throw new Error("Danh mục không còn khả dụng");
      let updateQuery = supabase.from("categories").update({ name: name.trim(), kind, icon_key: icon }).eq("id", id);
      if (current.updatedAt) updateQuery = updateQuery.eq("updated_at", current.updatedAt);
      const { data, error: updateError } = await updateQuery.select("id");
      if (updateError) throw updateError;
      if (!data?.length) throw new Error("Danh mục vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.");
      await refresh();
    },
    deleteCategory: async (id) => {
      const { error: deleteError } = await supabase.from("categories").delete().eq("id", id);
      if (deleteError) throw deleteError;
      await refresh();
    },
    createBudget: async ({ categoryId, limitInput, periodStart, periodEnd, rolloverEnabled = false }) => {
      const userId = session?.user.id;
      if (!userId) throw new Error("Bạn cần đăng nhập để tạo ngân sách");
      const { error: insertError } = await supabase.from("budgets").insert({ owner_id: userId, category_id: categoryId, limit_minor: parseVndToMinor(limitInput), period_start: periodStart, period_end: periodEnd, rollover_enabled: rolloverEnabled });
      if (insertError) throw insertError;
      await refresh();
    },
    updateBudget: async (id, { categoryId, limitInput, periodStart, periodEnd, rolloverEnabled = false }) => {
      const current = rawBudgets.find((item) => item.id === id);
      if (!current?.updated_at) throw new Error("Ngân sách không còn khả dụng");
      const { data, error: updateError } = await supabase.from("budgets").update({ category_id: categoryId, limit_minor: parseVndToMinor(limitInput), period_start: periodStart, period_end: periodEnd, rollover_enabled: rolloverEnabled }).eq("id", id).eq("updated_at", current.updated_at).select("id");
      if (updateError) throw updateError;
      if (!data?.length) throw new Error("Ngân sách vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.");
      await refresh();
    },
    deleteBudget: async (id) => {
      const { error: deleteError } = await supabase.from("budgets").delete().eq("id", id);
      if (deleteError) throw deleteError;
      await refresh();
    },
    refresh,
    loadMore,
    hasMore,
    loadingMore,
    transactionQuery,
    setTransactionQuery,
  }), [accounts, balance, budgets, categories, error, hasMore, loadMore, loading, loadingMore, monthExpense, monthIncome, rawBudgets, refresh, session?.user.id, transactionQuery, transactions]);

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const value = useContext(FinanceContext);
  if (!value) throw new Error("useFinance phải được dùng bên trong FinanceProvider");
  return value;
}
