import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import { parseVndToMinor } from "@/domain/money";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/data/auth-context";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { clearBalanceWidget, updateBalanceWidget } from "@/lib/balance-widget";
import {
  getLocalMonthRange,
  mapFinanceSummary,
} from "@/domain/finance-summary";
import { remainingBudgetPerDay } from "@/domain/budget-forecast";
import * as Crypto from "expo-crypto";
import { useNetwork } from "@/data/network-context";
import {
  enqueueOfflineTransaction,
  failOfflineOperation,
  readFinanceCache,
  readOfflineQueue,
  replaceOfflineQueue,
  writeFinanceCache,
  type FinanceCachePayload,
  type OfflineTransactionPayload,
} from "@/lib/offline-store";
import { isRetryableNetworkError } from "@/domain/offline";

export type TransactionKind = "Chi" | "Thu" | "Chuyển";
export type FinanceTransaction = {
  id: string;
  title: string;
  category: string;
  categoryId: string | null;
  merchant: string | null;
  merchantId: string | null;
  amount: number;
  icon: string;
  date: string;
  account: string;
  accountId: string;
  occurredOn: string;
  kind: "expense" | "income" | "transfer";
  transferPairId: string | null;
  transferDirection: "in" | "out" | null;
  rawNote: string;
  labels: string[];
  currency: string;
  createdAt: string;
  recurringRuleId: string | null;
  recurringOccurrenceOn: string | null;
  updatedAt: string;
};
export type FinanceAccount = {
  id: string;
  name: string;
  type: "cash" | "bank" | "wallet" | "credit_card";
  openingBalance: number;
  currentBalance: number;
  creditLimit: number;
  availableCredit: number;
  updatedAt: string;
};
export type FinanceCategory = {
  id: string;
  name: string;
  kind: "expense" | "income" | "transfer";
  icon: string;
  color: string;
  parentId: string | null;
  archived: boolean;
  updatedAt: string;
};
export type FinanceMerchant = {
  id: string;
  name: string;
  defaultCategoryId: string | null;
  archived: boolean;
};
export type BudgetScope = "category" | "total";
export type BudgetPeriodType = "daily" | "weekly" | "monthly" | "custom";
export type FinanceBudget = {
  id: string;
  categoryId: string | null;
  scope: BudgetScope;
  periodType: BudgetPeriodType;
  autoRenew: boolean;
  name: string;
  icon: string;
  spent: number;
  limit: number;
  periodStart: string;
  periodEnd: string;
  rolloverEnabled: boolean;
  rollover: number;
  projected: number;
  projectedOverrun: number;
  remainingPerDay: number;
  daysRemaining: number;
};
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
  merchantId?: string | null;
};

export type UpdateTransactionParams = AddParams & {
  id: string;
  expectedUpdatedAt: string;
};

export type FinanceTransactionDetails = {
  transaction: FinanceTransaction;
  sourceAccountId: string;
  destinationAccountId: string | null;
};

export type DeletedTransactionBatch = {
  transactions: FinanceTransaction[];
};

type AccountParams = {
  name: string;
  type: FinanceAccount["type"];
  openingBalanceInput: string;
  creditLimitInput?: string;
};
type CategoryParams = {
  name: string;
  kind: FinanceCategory["kind"];
  icon: string;
  color?: string;
  parentId?: string | null;
};
type BudgetParams = {
  categoryId: string | null;
  scope: BudgetScope;
  periodType: BudgetPeriodType;
  limitInput: string;
  periodStart: string;
  periodEnd: string;
  rolloverEnabled?: boolean;
  autoRenew?: boolean;
};

type FinanceContextValue = {
  transactions: FinanceTransaction[];
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  archivedCategories: FinanceCategory[];
  merchants: FinanceMerchant[];
  budgets: FinanceBudget[];
  balance: number;
  monthIncome: number;
  monthExpense: number;
  transactionCount: number;
  loading: boolean;
  error: string | null;
  addTransaction: (params: AddParams) => Promise<"synced" | "queued">;
  getTransactionDetails: (id: string) => Promise<FinanceTransactionDetails>;
  updateTransaction: (params: UpdateTransactionParams) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  deleteTransactions: (ids: string[]) => Promise<DeletedTransactionBatch>;
  restoreDeletedTransactions: (batch: DeletedTransactionBatch) => Promise<void>;
  duplicateTransaction: (id: string) => Promise<void>;
  getBulkTransactionSelection: (
    query?: FinanceTransactionQuery,
  ) => Promise<{ id: string; kind: FinanceTransaction["kind"] }[]>;
  bulkUpdateTransactions: (
    ids: string[],
    changes: { accountId?: string; categoryId?: string; label?: string },
  ) => Promise<{ updatedCount: number; skippedTransferCount: number }>;
  bulkDuplicateTransactions: (
    ids: string[],
  ) => Promise<{ duplicatedCount: number; skippedTransferCount: number }>;
  restoreDeletedTransaction: (transaction: FinanceTransaction) => Promise<void>;
  createAccount: (params: AccountParams) => Promise<void>;
  updateAccount: (id: string, params: AccountParams) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  createCategory: (params: CategoryParams) => Promise<void>;
  updateCategory: (id: string, params: CategoryParams) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  restoreCategory: (id: string) => Promise<void>;
  mergeCategories: (sourceId: string, targetId: string) => Promise<number>;
  reconcileAccount: (
    accountId: string,
    actualBalanceInput: string,
    categoryId: string,
    occurredOn: string,
    note: string,
  ) => Promise<void>;
  createMerchant: (
    name: string,
    defaultCategoryId?: string | null,
  ) => Promise<void>;
  archiveMerchant: (id: string) => Promise<void>;
  createBudget: (params: BudgetParams) => Promise<void>;
  updateBudget: (id: string, params: BudgetParams) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  copyPreviousMonthBudgets: (targetMonth?: string) => Promise<number>;
  refresh: () => Promise<void>;
  searchTransactions: (search: string) => Promise<FinanceTransaction[]>;
  loadMore: () => Promise<void>;
  hasMore: boolean;
  loadingMore: boolean;
  transactionQuery: FinanceTransactionQuery;
  setTransactionQuery: Dispatch<SetStateAction<FinanceTransactionQuery>>;
};

const FinanceContext = createContext<FinanceContextValue | null>(null);

const formatTransactionDate = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
const parseNonNegativeVnd = (input: string) => {
  const normalized = input.replace(/[.\s,₫đ]/gi, "").trim();
  if (!normalized || normalized === "0") return 0;
  return parseVndToMinor(input);
};
const normalizedName = (value: string) =>
  value.trim().toLocaleLowerCase("vi-VN");

const mapTransactionRow = (row: any): FinanceTransaction => {
  const sign =
    row.kind === "income" || row.transfer_direction === "in" ? 1 : -1;
  const category = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;
  const account = Array.isArray(row.accounts) ? row.accounts[0] : row.accounts;
  const categoryName = row.category_name ?? category?.name;
  const accountName = row.account_name ?? account?.name;
  return {
    id: row.id,
    title:
      row.note ||
      (row.kind === "income"
        ? "Khoản thu"
        : row.kind === "transfer"
          ? `Chuyển tiền ${row.transfer_direction === "in" ? "vào" : "ra"}`
          : "Khoản chi"),
    category: categoryName ?? "Chưa phân loại",
    categoryId: row.category_id,
    merchant:
      row.merchant_name ??
      (Array.isArray(row.merchants)
        ? row.merchants[0]?.name
        : row.merchants?.name) ??
      null,
    merchantId: row.merchant_id ?? null,
    amount: sign * Number(row.amount_minor),
    icon: row.category_icon_key ?? category?.icon_key ?? "receipt-outline",
    date: formatTransactionDate(row.occurred_on),
    account: accountName ?? "Tài khoản đã xóa",
    accountId: row.account_id,
    occurredOn: row.occurred_on,
    kind: row.kind,
    transferPairId: row.transfer_pair_id,
    transferDirection: row.transfer_direction,
    rawNote: row.note ?? "",
    labels: Array.isArray(row.labels)
      ? row.labels.filter(
          (label: unknown): label is string => typeof label === "string",
        )
      : [],
    currency: row.currency ?? "VND",
    createdAt: row.created_at ?? row.updated_at,
    recurringRuleId: row.recurring_rule_id ?? null,
    recurringOccurrenceOn: row.recurring_occurrence_on ?? null,
    updatedAt: row.updated_at,
  };
};

type FinanceSummary = ReturnType<typeof mapFinanceSummary>;

const offlineRpcParams = (payload: OfflineTransactionPayload) => ({
  p_request_id: payload.requestId,
  p_kind: payload.kind,
  p_amount_minor: payload.amountMinor,
  p_note: payload.note,
  p_occurred_on: payload.occurredOn,
  p_account_id: payload.accountId,
  p_category_id: payload.categoryId,
  p_destination_account_id: payload.destinationAccountId,
  p_merchant_id: payload.merchantId,
});

const isSearchRpcMissing = (
  error: { code?: string; message?: string } | null,
) =>
  Boolean(
    error &&
    (error.code === "42883" ||
      error.code === "PGRST202" ||
      error.message?.includes("search_transactions")),
  );

const isUpdatedAtMissing = (
  error: { code?: string; message?: string } | null,
) =>
  Boolean(
    error &&
    (error.code === "42703" || error.code === "PGRST204") &&
    error.message?.toLowerCase().includes("updated_at"),
  );

const legacyTransactionQuery = (
  userId: string,
  query: FinanceTransactionQuery,
  cursor: FinanceCursor,
) => {
  let builder: any = supabase
    .from("transactions")
    .select(
      "id,kind,amount_minor,currency,note,occurred_on,account_id,category_id,merchant_id,transfer_pair_id,transfer_direction,labels,recurring_rule_id,recurring_occurrence_on,created_at,updated_at,accounts(name),categories(name,icon_key),merchants(name)",
    )
    .eq("owner_id", userId)
    .order("occurred_on", { ascending: false })
    .order("id", { ascending: false })
    .limit(50);
  if (cursor)
    builder = builder.or(
      `occurred_on.lt.${cursor.occurredOn},and(occurred_on.eq.${cursor.occurredOn},id.lt.${cursor.id})`,
    );
  const search = query.search?.trim();
  if (search)
    builder = builder.ilike(
      "note",
      `%${search.replace(/[\\%_]/g, "\\$&").slice(0, 80)}%`,
    );
  if (query.kind) builder = builder.eq("kind", query.kind);
  if (query.accountId) builder = builder.eq("account_id", query.accountId);
  if (query.categoryId) builder = builder.eq("category_id", query.categoryId);
  if (typeof query.amountMin === "number")
    builder = builder.gte("amount_minor", query.amountMin);
  if (typeof query.amountMax === "number")
    builder = builder.lte("amount_minor", query.amountMax);
  if (query.dateStart) builder = builder.gte("occurred_on", query.dateStart);
  if (query.dateEnd) builder = builder.lte("occurred_on", query.dateEnd);
  return builder;
};

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { session, loading: authLoading } = useAuth();
  const { isOnline, refreshPending } = useNetwork();
  const transactionAbortRef = useRef<AbortController | null>(null);
  const refreshGenerationRef = useRef(0);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [archivedCategories, setArchivedCategories] = useState<
    FinanceCategory[]
  >([]);
  const [merchants, setMerchants] = useState<FinanceMerchant[]>([]);
  const [rawBudgets, setRawBudgets] = useState<any[]>([]);
  const [budgetSpent, setBudgetSpent] = useState<Map<string, number>>(
    new Map(),
  );
  const [budgetForecast, setBudgetForecast] = useState<
    Map<string, { rollover: number; projected: number; overrun: number }>
  >(new Map());
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<FinanceCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactionQuery, setTransactionQuery] =
    useState<FinanceTransactionQuery>({});
  const [summary, setSummary] = useState(() => mapFinanceSummary());

  const refresh = useCallback(async () => {
    const generation = ++refreshGenerationRef.current;
    const userId = session?.user.id;
    if (!userId) {
      setTransactions([]);
      setAccounts([]);
      setCategories([]);
      setArchivedCategories([]);
      setMerchants([]);
      setRawBudgets([]);
      setBudgetSpent(new Map());
      setBudgetForecast(new Map());
      setSummary(mapFinanceSummary());
      setCursor(null);
      setHasMore(false);
      setLoading(false);
      return;
    }
    // Keep the shared branded overlay in sync for initial loads and pull-to-refresh.
    setLoading(true);
    setError(null);
    const { error: renewalError } = await supabase.rpc(
      "generate_budget_periods_for_owner",
      { p_owner_id: userId },
    );
    if (renewalError) {
      setError(toVietnameseErrorMessage(renewalError, "Chưa thể xử lý giao dịch định kỳ."));
      setLoading(false);
      throw renewalError;
    }
    if (generation !== refreshGenerationRef.current) return;
    const currentPeriod = getLocalMonthRange();
    transactionAbortRef.current?.abort();
    const controller = new AbortController();
    transactionAbortRef.current = controller;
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
    }).abortSignal(controller.signal);

    let [
      transactionResult,
      accountResult,
      balanceResult,
      categoryResult,
      merchantResult,
      budgetResult,
      budgetSpendResult,
      budgetForecastResult,
      summaryResult,
    ] = await Promise.all([
      transactionQueryResult,
      supabase
        .from("accounts")
        .select(
          "id,name,type,opening_balance_minor,credit_limit_minor,updated_at",
        )
        .eq("owner_id", userId)
        .eq("is_archived", false)
        .order("created_at"),
      supabase.rpc("get_account_balances", { p_owner_id: userId }),
      supabase
        .from("categories")
        .select(
          "id,name,kind,icon_key,color_token,parent_category_id,is_archived,updated_at",
        )
        .eq("owner_id", userId)
        .order("name"),
      supabase
        .from("merchants")
        .select("id,name,default_category_id,is_archived")
        .eq("owner_id", userId)
        .order("name"),
      supabase
        .from("budgets")
        .select(
          "id,limit_minor,period_start,period_end,category_id,rollover_enabled,rollover_minor,scope,period_type,auto_renew,updated_at,categories(name,icon_key)",
        )
        .eq("owner_id", userId)
        .order("period_start", { ascending: false }),
      supabase.rpc("get_budget_spend", { p_owner_id: userId }),
      supabase.rpc("get_budget_forecast", { p_owner_id: userId }),
      supabase.rpc("get_finance_summary", {
        p_owner_id: userId,
        p_period_start: currentPeriod.start,
        p_period_end: currentPeriod.end,
      }),
    ]);
    if (isSearchRpcMissing(transactionResult.error))
      transactionResult = await legacyTransactionQuery(
        userId,
        transactionQuery,
        null,
      );
    if (isUpdatedAtMissing(categoryResult.error))
      categoryResult = (await supabase
        .from("categories")
        .select("id,name,kind,icon_key")
        .eq("owner_id", userId)
        .order("name")) as typeof categoryResult;
    if (
      controller.signal.aborted ||
      generation !== refreshGenerationRef.current
    )
      return;
    const firstError =
      transactionResult.error ??
      accountResult.error ??
      balanceResult.error ??
      categoryResult.error ??
      merchantResult.error ??
      budgetResult.error ??
      budgetSpendResult.error ??
      budgetForecastResult.error ??
      summaryResult.error;
    if (firstError) {
      if (controller.signal.aborted) return;
      setError(toVietnameseErrorMessage(firstError, "Chưa thể tải dữ liệu tài chính."));
      setLoading(false);
      throw firstError;
    }
    const mappedTransactions = (transactionResult.data ?? []).map(
      mapTransactionRow,
    );
    const last = mappedTransactions.at(-1);
    const balances = new Map(
      (balanceResult.data ?? []).map((row: any) => [row.account_id, row]),
    );
    const mappedAccounts = (accountResult.data ?? []).map((row: any) => {
      const balance: any = balances.get(row.id);
      return {
        id: row.id,
        name: row.name,
        type: row.type,
        openingBalance: Number(row.opening_balance_minor),
        currentBalance: Number(
          balance?.current_balance_minor ?? row.opening_balance_minor,
        ),
        creditLimit: Number(row.credit_limit_minor ?? 0),
        availableCredit: Number(balance?.available_credit_minor ?? 0),
        updatedAt: row.updated_at,
      } as FinanceAccount;
    });
    const mappedCategories = (categoryResult.data ?? []).map((row: any) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      icon: row.icon_key,
      color: row.color_token ?? "tide",
      parentId: row.parent_category_id ?? null,
      archived: Boolean(row.is_archived),
      updatedAt: row.updated_at,
    }));
    const activeCategories = mappedCategories.filter(
      (item: FinanceCategory) => !item.archived,
    );
    const nextArchivedCategories = mappedCategories.filter(
      (item: FinanceCategory) => item.archived,
    );
    const mappedMerchants = (merchantResult.data ?? []).map((row: any) => ({
      id: row.id,
      name: row.name,
      defaultCategoryId: row.default_category_id ?? null,
      archived: Boolean(row.is_archived),
    })) as FinanceMerchant[];
    const nextRawBudgets = budgetResult.data ?? [];
    const nextBudgetSpent = new Map<string, number>(
      (budgetSpendResult.data ?? []).map((row: any) => [
        row.budget_id,
        Number(row.spent_minor),
      ]),
    );
    const nextBudgetForecast = new Map<
      string,
      { rollover: number; projected: number; overrun: number }
    >(
      (budgetForecastResult.data ?? []).map((row: any) => [
        row.budget_id,
        {
          rollover: Number(row.rollover_minor),
          projected: Number(row.projected_minor),
          overrun: Number(row.projected_overrun_minor),
        },
      ]),
    );
    const nextSummary = mapFinanceSummary(summaryResult.data?.[0]);

    setTransactions(mappedTransactions);
    setCursor(last ? { occurredOn: last.occurredOn, id: last.id } : null);
    setHasMore((transactionResult.data ?? []).length === 50);
    setAccounts(mappedAccounts);
    setCategories(activeCategories);
    setArchivedCategories(nextArchivedCategories);
    setMerchants(mappedMerchants);
    setRawBudgets(nextRawBudgets);
    setBudgetSpent(nextBudgetSpent);
    setBudgetForecast(nextBudgetForecast);
    setSummary(nextSummary);
    setLoading(false);

    void writeFinanceCache(userId, {
      transactions: mappedTransactions,
      accounts: mappedAccounts,
      categories: activeCategories,
      archivedCategories: nextArchivedCategories,
      merchants: mappedMerchants,
      rawBudgets: nextRawBudgets,
      budgetSpent: [...nextBudgetSpent],
      budgetForecast: [...nextBudgetForecast],
      summary: nextSummary,
    }).catch(() => undefined);
  }, [session?.user.id, transactionQuery]);

  const loadMore = useCallback(async () => {
    const userId = session?.user.id;
    if (!userId || !cursor || !hasMore || loadingMore) return;
    setLoadingMore(true);
    let { data, error: queryError } = await supabase.rpc(
      "search_transactions",
      {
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
      },
    );
    if (isSearchRpcMissing(queryError))
      ({ data, error: queryError } = await legacyTransactionQuery(
        userId,
        transactionQuery,
        cursor,
      ));
    if (queryError) {
      setLoadingMore(false);
      setError(toVietnameseErrorMessage(queryError, "Chưa thể tải thêm giao dịch."));
      throw queryError;
    }
    const mapped = (data ?? []).map(mapTransactionRow);
    setTransactions((current) => [...current, ...mapped]);
    const last = mapped.at(-1);
    setCursor(last ? { occurredOn: last.occurredOn, id: last.id } : cursor);
    setHasMore(mapped.length === 50);
    setLoadingMore(false);
  }, [cursor, hasMore, loadingMore, session?.user.id, transactionQuery]);

  const hydrateFromCache = useCallback((cache: FinanceCachePayload) => {
    const cachedTransactions = cache.transactions as FinanceTransaction[];
    const last = cachedTransactions.at(-1);
    setTransactions(cachedTransactions);
    setCursor(last ? { occurredOn: last.occurredOn, id: last.id } : null);
    setHasMore(cachedTransactions.length >= 50);
    setAccounts(cache.accounts as FinanceAccount[]);
    setCategories(cache.categories as FinanceCategory[]);
    setArchivedCategories(cache.archivedCategories as FinanceCategory[]);
    setMerchants(cache.merchants as FinanceMerchant[]);
    setRawBudgets(cache.rawBudgets);
    setBudgetSpent(new Map(cache.budgetSpent));
    setBudgetForecast(new Map(cache.budgetForecast));
    setSummary(cache.summary as FinanceSummary);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    const userId = session?.user.id;
    let active = true;
    setLoading(true);

    if (!userId) {
      void refresh().catch(() => undefined);
      return;
    }

    void readFinanceCache(userId)
      .then((cache) => {
        if (!active) return;
        if (cache) hydrateFromCache(cache);
        if (isOnline) return refresh();
        setLoading(false);
      })
      .catch(() => {
        if (active && isOnline) return refresh().catch(() => undefined);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      transactionAbortRef.current?.abort();
    };
  }, [authLoading, hydrateFromCache, isOnline, refresh, session?.user.id]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!isOnline || !userId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const syncQueue = async () => {
      const queue = await readOfflineQueue(userId);
      if (!queue.length || cancelled) return;
      const remaining = [];
      let synced = false;

      for (let index = 0; index < queue.length; index += 1) {
        const operation = queue[index];
        if (cancelled) return;
        if (operation.nextAttemptAt > Date.now()) {
          remaining.push(operation);
          continue;
        }
        const { error: syncError } = await supabase.rpc(
          "create_finance_transaction_offline",
          offlineRpcParams(operation.payload),
        );
        if (!syncError) {
          synced = true;
          continue;
        }
        remaining.push(failOfflineOperation(operation));
        if (isRetryableNetworkError(syncError)) {
          remaining.push(...queue.slice(index + 1));
          break;
        }
        setError(
          `Chưa thể đồng bộ một giao dịch: ${toVietnameseErrorMessage(syncError, "máy chủ chưa phản hồi")}. Dữ liệu vẫn nằm trong hàng đợi.`,
        );
      }

      await replaceOfflineQueue(userId, remaining);
      await refreshPending();
      if (synced && !cancelled) await refresh();
      if (remaining.length && !cancelled) {
        const nextAttemptAt = Math.min(
          ...remaining.map((operation) => operation.nextAttemptAt),
        );
        retryTimer = setTimeout(
          () => void syncQueue().catch(() => undefined),
          Math.max(250, nextAttemptAt - Date.now()),
        );
      }
    };

    void syncQueue().catch(() => undefined);
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [isOnline, refresh, refreshPending, session?.user.id]);

  const budgets = useMemo<FinanceBudget[]>(
    () =>
      rawBudgets.map((row) => {
        const category = Array.isArray(row.categories)
          ? row.categories[0]
          : row.categories;
        const spent = budgetSpent.get(row.id) ?? 0;
        const forecast = budgetForecast.get(row.id);
        const today = new Date();
        const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        const remainingDays =
          row.period_end < todayIso
            ? 0
            : Math.max(
                1,
                Math.ceil(
                  (new Date(`${row.period_end}T12:00:00`).getTime() -
                    new Date(`${todayIso}T12:00:00`).getTime()) /
                    86400000,
                ) + 1,
              );
        const effectiveLimit =
          Number(row.limit_minor) +
          (forecast?.rollover ?? Number(row.rollover_minor ?? 0));
        return {
          id: row.id,
          categoryId: row.category_id ?? null,
          scope: row.scope ?? "category",
          periodType: row.period_type ?? "custom",
          autoRenew: Boolean(row.auto_renew),
          name:
            row.scope === "total"
              ? "Tổng chi tiêu"
              : (category?.name ?? "Chưa phân loại"),
          icon:
            row.scope === "total"
              ? "wallet-outline"
              : (category?.icon_key ?? "pie-chart-outline"),
          spent,
          limit: Number(row.limit_minor),
          periodStart: row.period_start,
          periodEnd: row.period_end,
          rolloverEnabled: Boolean(row.rollover_enabled),
          rollover: forecast?.rollover ?? Number(row.rollover_minor ?? 0),
          projected: forecast?.projected ?? spent,
          projectedOverrun: forecast?.overrun ?? 0,
          daysRemaining: remainingDays,
          remainingPerDay: remainingBudgetPerDay(
            effectiveLimit - spent,
            remainingDays,
          ),
        };
      }),
    [budgetForecast, budgetSpent, rawBudgets],
  );

  const balance = summary.balance;
  const monthIncome = summary.periodIncome;
  const monthExpense = summary.periodExpense;

  useEffect(() => {
    if (!session?.user.id) {
      void clearBalanceWidget().catch(() => undefined);
      return;
    }
    void updateBalanceWidget({ balance, monthIncome, monthExpense }).catch(
      () => undefined,
    );
  }, [balance, monthExpense, monthIncome, session?.user.id]);

  const value = useMemo<FinanceContextValue>(
    () => ({
      transactions,
      accounts,
      categories,
      archivedCategories,
      merchants,
      budgets,
      balance,
      monthIncome,
      monthExpense,
      transactionCount: summary.transactionCount,
      loading,
      error,
      addTransaction: async ({
        kind,
        amountInput,
        note,
        account,
        category,
        occurredOn,
        destinationAccount,
        merchantId,
      }) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để lưu giao dịch");
        const accountRow = accounts.find((item) => item.name === account);
        const dbKind =
          kind === "Thu"
            ? "income"
            : kind === "Chuyển"
              ? "transfer"
              : "expense";
        const expectedCategory =
          dbKind === "income"
            ? "Thu nhập"
            : dbKind === "transfer"
              ? "Chuyển khoản"
              : category;
        const categoryRow = categories.find(
          (item) => item.name === expectedCategory && item.kind === dbKind,
        );
        if (!accountRow || !categoryRow)
          throw new Error("Tài khoản hoặc danh mục không còn khả dụng");
        const destination =
          dbKind === "transfer"
            ? accounts.find((item) => item.name === destinationAccount)
            : undefined;
        if (dbKind === "transfer" && !destination)
          throw new Error("Chọn tài khoản nhận tiền");

        const payload: OfflineTransactionPayload = {
          requestId: Crypto.randomUUID(),
          kind: dbKind,
          amountMinor: parseVndToMinor(amountInput),
          note: note.trim(),
          occurredOn,
          accountId: accountRow.id,
          categoryId: categoryRow.id,
          destinationAccountId: destination?.id ?? null,
          merchantId: dbKind === "transfer" ? null : merchantId || null,
        };
        if (!isOnline) {
          await enqueueOfflineTransaction(userId, payload);
          await refreshPending();
          return "queued";
        }

        const { error: insertError } = await supabase.rpc(
          "create_finance_transaction_offline",
          offlineRpcParams(payload),
        );
        if (insertError) {
          if (!isRetryableNetworkError(insertError)) throw insertError;
          await enqueueOfflineTransaction(userId, payload);
          await refreshPending();
          return "queued";
        }
        await refresh();
        return "synced";
      },
      getTransactionDetails: async (id) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để xem giao dịch");
        const { data, error: detailError } = await supabase
          .from("transactions")
          .select(
            "id,kind,amount_minor,currency,note,occurred_on,account_id,category_id,merchant_id,transfer_pair_id,transfer_direction,labels,recurring_rule_id,recurring_occurrence_on,created_at,updated_at,accounts(name),categories(name,icon_key),merchants(name)",
          )
          .eq("owner_id", userId)
          .eq("id", id)
          .single();
        if (detailError || !data)
          throw detailError ?? new Error("Không tìm thấy giao dịch");
        const transaction = mapTransactionRow(data);
        if (!transaction.transferPairId) {
          return {
            transaction,
            sourceAccountId: transaction.accountId,
            destinationAccountId: null,
          };
        }
        const { data: pair, error: pairError } = await supabase
          .from("transactions")
          .select("account_id,transfer_direction")
          .eq("owner_id", userId)
          .eq("transfer_pair_id", transaction.transferPairId);
        if (pairError) throw pairError;
        const sourceAccountId = pair?.find(
          (item) => item.transfer_direction === "out",
        )?.account_id;
        const destinationAccountId = pair?.find(
          (item) => item.transfer_direction === "in",
        )?.account_id;
        if (!sourceAccountId || !destinationAccountId)
          throw new Error(
            "Cặp chuyển khoản không còn đầy đủ. Không thể chỉnh sửa an toàn.",
          );
        return { transaction, sourceAccountId, destinationAccountId };
      },
      updateTransaction: async ({
        id,
        expectedUpdatedAt,
        kind,
        amountInput,
        note,
        account,
        category,
        occurredOn,
        destinationAccount,
        merchantId,
      }) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để sửa giao dịch");
        const accountRow = accounts.find((item) => item.name === account);
        const dbKind =
          kind === "Thu"
            ? "income"
            : kind === "Chuyển"
              ? "transfer"
              : "expense";
        const expectedCategory =
          dbKind === "income"
            ? "Thu nhập"
            : dbKind === "transfer"
              ? "Chuyển khoản"
              : category;
        const categoryRow = categories.find(
          (item) => item.name === expectedCategory && item.kind === dbKind,
        );
        const destination =
          dbKind === "transfer"
            ? accounts.find((item) => item.name === destinationAccount)
            : undefined;
        if (
          !accountRow ||
          !categoryRow ||
          (dbKind === "transfer" && !destination)
        )
          throw new Error("Tài khoản hoặc danh mục không còn khả dụng");
        const { error: updateError } = await supabase.rpc(
          "update_finance_transaction",
          {
            p_transaction_id: id,
            p_expected_updated_at: expectedUpdatedAt,
            p_kind: dbKind,
            p_amount_minor: parseVndToMinor(amountInput),
            p_note: note.trim(),
            p_occurred_on: occurredOn,
            p_account_id: accountRow.id,
            p_category_id: categoryRow.id,
            p_destination_account_id: destination?.id ?? null,
          },
        );
        if (updateError) {
          if (
            updateError.code === "40001" ||
            updateError.message
              .toLowerCase()
              .includes("thay đổi trên thiết bị khác")
          ) {
            throw new Error(
              "Giao dịch vừa được thay đổi trên thiết bị khác. Hãy tải lại trước khi lưu.",
            );
          }
          throw updateError;
        }
        if (dbKind !== "transfer") {
          const { error: merchantError } = await supabase
            .from("transactions")
            .update({ merchant_id: merchantId || null })
            .eq("id", id)
            .eq("owner_id", userId);
          if (merchantError) throw merchantError;
        }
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
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để xóa giao dịch");
        const uniqueIds = [...new Set(ids)];
        if (!uniqueIds.length) return { transactions: [] };
        const { data, error: deleteError } = await supabase.rpc(
          "delete_finance_transactions",
          { p_transaction_ids: uniqueIds },
        );
        if (deleteError) throw deleteError;
        const deleted = Array.isArray(data) ? data.map(mapTransactionRow) : [];
        await refresh();
        return { transactions: deleted };
      },
      restoreDeletedTransactions: async ({ transactions: deleted }) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để hoàn tác");
        if (!deleted.length) return;
        const { error: restoreError } = await supabase.rpc(
          "restore_finance_transactions",
          {
            p_transactions: deleted.map((item) => ({
              id: item.id,
              account_id: item.accountId,
              category_id: item.categoryId,
              kind: item.kind,
              amount_minor: Math.abs(item.amount),
              currency: item.currency,
              note: item.rawNote,
              occurred_on: item.occurredOn,
              transfer_pair_id: item.transferPairId,
              transfer_direction: item.transferDirection,
              labels: item.labels,
              recurring_rule_id: item.recurringRuleId,
              recurring_occurrence_on: item.recurringOccurrenceOn,
              created_at: item.createdAt,
              updated_at: item.updatedAt,
            })),
          },
        );
        if (restoreError) throw restoreError;
        await Promise.all(
          deleted
            .filter((item) => item.merchantId)
            .map((item) =>
              supabase
                .from("transactions")
                .update({ merchant_id: item.merchantId })
                .eq("id", item.id)
                .eq("owner_id", userId),
            ),
        );
        await refresh();
      },
      duplicateTransaction: async (id) => {
        const source = transactions.find((item) => item.id === id);
        const userId = session?.user.id;
        if (!source || !userId) throw new Error("Không tìm thấy giao dịch");
        if (source.kind === "transfer")
          throw new Error(
            "Không thể nhân bản riêng một nửa của giao dịch chuyển khoản.",
          );
        const sourceNote = source.rawNote.trim();
        const { error: insertError } = await supabase
          .from("transactions")
          .insert({
            owner_id: userId,
            account_id: source.accountId,
            category_id: source.categoryId,
            merchant_id: source.merchantId,
            kind: source.kind,
            amount_minor: Math.abs(source.amount),
            currency: source.currency,
            note: (sourceNote
              ? `${sourceNote} (bản sao)`
              : "Bản sao giao dịch"
            ).slice(0, 500),
            occurred_on: source.occurredOn,
            labels: source.labels,
          });
        if (insertError) throw insertError;
        await refresh();
      },
      getBulkTransactionSelection: async (query = transactionQuery) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để chọn giao dịch");
        const { data, error: selectionError } = await supabase.rpc(
          "get_bulk_transaction_selection",
          {
            p_owner_id: userId,
            p_search: query.search?.trim() || null,
            p_kind: query.kind ?? null,
            p_account_id: query.accountId ?? null,
            p_category_id: query.categoryId ?? null,
            p_amount_min: query.amountMin ?? null,
            p_amount_max: query.amountMax ?? null,
            p_date_start: query.dateStart ?? null,
            p_date_end: query.dateEnd ?? null,
          },
        );
        if (selectionError) throw selectionError;
        return (data ?? []).map((row: any) => ({
          id: row.id,
          kind: row.kind as FinanceTransaction["kind"],
        }));
      },
      bulkUpdateTransactions: async (ids, changes) => {
        const uniqueIds = [...new Set(ids)];
        if (!uniqueIds.length) throw new Error("Chưa chọn giao dịch");
        const { data, error: updateError } = await supabase.rpc(
          "bulk_update_finance_transactions",
          {
            p_transaction_ids: uniqueIds,
            p_account_id: changes.accountId ?? null,
            p_category_id: changes.categoryId ?? null,
            p_label: changes.label ?? null,
          },
        );
        if (updateError) throw updateError;
        const result = Array.isArray(data) ? data[0] : data;
        await refresh();
        return {
          updatedCount: Number(result?.updated_count ?? 0),
          skippedTransferCount: Number(result?.skipped_transfer_count ?? 0),
        };
      },
      bulkDuplicateTransactions: async (ids) => {
        const uniqueIds = [...new Set(ids)];
        if (!uniqueIds.length) throw new Error("Chưa chọn giao dịch");
        const { data, error: duplicateError } = await supabase.rpc(
          "bulk_duplicate_finance_transactions",
          { p_transaction_ids: uniqueIds },
        );
        if (duplicateError) throw duplicateError;
        const result = Array.isArray(data) ? data[0] : data;
        await refresh();
        return {
          duplicatedCount: Number(result?.duplicated_count ?? 0),
          skippedTransferCount: Number(result?.skipped_transfer_count ?? 0),
        };
      },
      restoreDeletedTransaction: async (transaction) => {
        const userId = session?.user.id;
        if (!userId)
          throw new Error("Bạn cần đăng nhập để khôi phục giao dịch");
        const { error: insertError } = await supabase
          .from("transactions")
          .insert({
            id: transaction.id,
            owner_id: userId,
            account_id: transaction.accountId,
            category_id: transaction.categoryId,
            kind: transaction.kind,
            amount_minor: Math.abs(transaction.amount),
            currency: transaction.currency,
            note: transaction.rawNote,
            occurred_on: transaction.occurredOn,
            transfer_pair_id: transaction.transferPairId,
            transfer_direction: transaction.transferDirection,
            labels: transaction.labels,
            recurring_rule_id: transaction.recurringRuleId,
            recurring_occurrence_on: transaction.recurringOccurrenceOn,
            created_at: transaction.createdAt,
            updated_at: transaction.updatedAt,
          });
        if (insertError) throw insertError;
        await refresh();
      },
      createAccount: async ({
        name,
        type,
        openingBalanceInput,
        creditLimitInput = "0",
      }) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để tạo tài khoản");
        if (
          accounts.some(
            (item) => normalizedName(item.name) === normalizedName(name),
          )
        )
          throw new Error("Tên tài khoản đã tồn tại. Hãy chọn tên khác.");
        const { error: insertError } = await supabase
          .from("accounts")
          .insert({
            owner_id: userId,
            name: name.trim(),
            type,
            opening_balance_minor: parseNonNegativeVnd(openingBalanceInput),
            credit_limit_minor:
              type === "credit_card"
                ? parseNonNegativeVnd(creditLimitInput)
                : 0,
          });
        if (insertError) throw insertError;
        await refresh();
      },
      updateAccount: async (
        id,
        { name, type, openingBalanceInput, creditLimitInput = "0" },
      ) => {
        const current = accounts.find((item) => item.id === id);
        if (!current) throw new Error("Tài khoản không còn khả dụng");
        if (
          accounts.some(
            (item) =>
              item.id !== id &&
              normalizedName(item.name) === normalizedName(name),
          )
        )
          throw new Error("Tên tài khoản đã tồn tại. Hãy chọn tên khác.");
        const { data, error: updateError } = await supabase
          .from("accounts")
          .update({
            name: name.trim(),
            type,
            opening_balance_minor: parseNonNegativeVnd(openingBalanceInput),
            credit_limit_minor:
              type === "credit_card"
                ? parseNonNegativeVnd(creditLimitInput)
                : 0,
          })
          .eq("id", id)
          .eq("updated_at", current.updatedAt)
          .select("id");
        if (updateError) throw updateError;
        if (!data?.length)
          throw new Error(
            "Tài khoản vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.",
          );
        await refresh();
      },
      deleteAccount: async (id) => {
        const current = accounts.find((item) => item.id === id);
        if (!current) throw new Error("Tài khoản không còn khả dụng");
        const { data, error: deleteError } = await supabase
          .from("accounts")
          .update({ is_archived: true })
          .eq("id", id)
          .eq("updated_at", current.updatedAt)
          .select("id");
        if (deleteError) throw deleteError;
        if (!data?.length)
          throw new Error(
            "Tài khoản vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.",
          );
        await refresh();
      },
      createCategory: async ({
        name,
        kind,
        icon,
        color = "tide",
        parentId = null,
      }) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để tạo danh mục");
        if (
          categories.some(
            (item) =>
              item.kind === kind &&
              normalizedName(item.name) === normalizedName(name),
          )
        )
          throw new Error("Danh mục cùng loại và cùng tên đã tồn tại.");
        if (
          parentId &&
          !categories.some((item) => item.id === parentId && item.kind === kind)
        )
          throw new Error("Danh mục cha phải cùng loại giao dịch.");
        const { error: insertError } = await supabase
          .from("categories")
          .insert({
            owner_id: userId,
            name: name.trim(),
            kind,
            icon_key: icon,
            color_token: color,
            parent_category_id: parentId,
          });
        if (insertError) throw insertError;
        await refresh();
      },
      updateCategory: async (
        id,
        { name, kind, icon, color = "tide", parentId = null },
      ) => {
        const current = categories.find((item) => item.id === id);
        if (!current) throw new Error("Danh mục không còn khả dụng");
        if (
          categories.some(
            (item) =>
              item.id !== id &&
              item.kind === kind &&
              normalizedName(item.name) === normalizedName(name),
          )
        )
          throw new Error("Danh mục cùng loại và cùng tên đã tồn tại.");
        if (parentId === id)
          throw new Error("Danh mục không thể làm cha của chính nó.");
        if (
          parentId &&
          !categories.some((item) => item.id === parentId && item.kind === kind)
        )
          throw new Error("Danh mục cha phải cùng loại giao dịch.");
        let updateQuery = supabase
          .from("categories")
          .update({
            name: name.trim(),
            kind,
            icon_key: icon,
            color_token: color,
            parent_category_id: parentId,
          })
          .eq("id", id);
        if (current.updatedAt)
          updateQuery = updateQuery.eq("updated_at", current.updatedAt);
        const { data, error: updateError } = await updateQuery.select("id");
        if (updateError) throw updateError;
        if (!data?.length)
          throw new Error(
            "Danh mục vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.",
          );
        await refresh();
      },
      deleteCategory: async (id) => {
        const { error: deleteError } = await supabase.rpc(
          "archive_finance_category",
          { p_category_id: id },
        );
        if (deleteError) throw deleteError;
        await refresh();
      },
      restoreCategory: async (id) => {
        const { data, error: restoreError } = await supabase.rpc(
          "restore_finance_category",
          { p_category_id: id },
        );
        if (restoreError) throw restoreError;
        if (!data)
          throw new Error(
            "Chưa thể khôi phục. Hãy kiểm tra danh mục cha hoặc tên bị trùng.",
          );
        await refresh();
      },
      mergeCategories: async (sourceId, targetId) => {
        const { data, error: mergeError } = await supabase.rpc(
          "merge_finance_categories",
          { p_source_id: sourceId, p_target_id: targetId },
        );
        if (mergeError) throw mergeError;
        await refresh();
        return Number(data ?? 0);
      },
      reconcileAccount: async (
        accountId,
        actualBalanceInput,
        categoryId,
        occurredOn,
        note,
      ) => {
        const account = accounts.find((item) => item.id === accountId);
        if (!account) throw new Error("Tài khoản không còn khả dụng");
        const entered = parseNonNegativeVnd(actualBalanceInput);
        const { error: reconcileError } = await supabase.rpc(
          "reconcile_account_balance",
          {
            p_account_id: accountId,
            p_actual_balance_minor: account.type === "credit_card" ? -entered : entered,
            p_category_id: categoryId,
            p_occurred_on: occurredOn,
            p_note: note.trim(),
          },
        );
        if (reconcileError) throw reconcileError;
        await refresh();
      },
      createMerchant: async (name, defaultCategoryId = null) => {
        const userId = session?.user.id;
        if (!userId)
          throw new Error("Bạn cần đăng nhập để tạo người nhận thanh toán");
        const trimmed = name.trim();
        if (trimmed.length < 2)
          throw new Error("Tên merchant cần ít nhất 2 ký tự.");
        const normalized = normalizedName(trimmed)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const { error: merchantError } = await supabase
          .from("merchants")
          .insert({
            owner_id: userId,
            name: trimmed,
            normalized_name: normalized,
            default_category_id: defaultCategoryId,
          });
        if (merchantError) throw merchantError;
        await refresh();
      },
      archiveMerchant: async (id) => {
        const { error: merchantError } = await supabase
          .from("merchants")
          .update({ is_archived: true })
          .eq("id", id);
        if (merchantError) throw merchantError;
        await refresh();
      },
      createBudget: async ({
        categoryId,
        scope,
        periodType,
        limitInput,
        periodStart,
        periodEnd,
        rolloverEnabled = false,
        autoRenew = false,
      }) => {
        const userId = session?.user.id;
        if (!userId) throw new Error("Bạn cần đăng nhập để tạo ngân sách");
        if (scope === "category" && !categoryId)
          throw new Error("Chọn danh mục cho ngân sách.");
        if (
          rawBudgets.some(
            (item) =>
              (scope === "total"
                ? item.scope === "total"
                : item.category_id === categoryId) &&
              item.period_start === periodStart &&
              item.period_end === periodEnd,
          )
        )
          throw new Error(
            "Ngân sách cùng phạm vi và khoảng thời gian này đã tồn tại.",
          );
        const { error: insertError } = await supabase
          .from("budgets")
          .insert({
            owner_id: userId,
            category_id: scope === "total" ? null : categoryId,
            scope,
            period_type: periodType,
            limit_minor: parseVndToMinor(limitInput),
            period_start: periodStart,
            period_end: periodEnd,
            rollover_enabled: rolloverEnabled,
            auto_renew: autoRenew,
          });
        if (insertError) throw insertError;
        await refresh();
      },
      updateBudget: async (
        id,
        {
          categoryId,
          scope,
          periodType,
          limitInput,
          periodStart,
          periodEnd,
          rolloverEnabled = false,
          autoRenew = false,
        },
      ) => {
        const current = rawBudgets.find((item) => item.id === id);
        if (!current?.updated_at)
          throw new Error("Ngân sách không còn khả dụng");
        if (scope === "category" && !categoryId)
          throw new Error("Chọn danh mục cho ngân sách.");
        if (
          rawBudgets.some(
            (item) =>
              item.id !== id &&
              (scope === "total"
                ? item.scope === "total"
                : item.category_id === categoryId) &&
              item.period_start === periodStart &&
              item.period_end === periodEnd,
          )
        )
          throw new Error(
            "Ngân sách cùng phạm vi và khoảng thời gian này đã tồn tại.",
          );
        const { data, error: updateError } = await supabase
          .from("budgets")
          .update({
            category_id: scope === "total" ? null : categoryId,
            scope,
            period_type: periodType,
            limit_minor: parseVndToMinor(limitInput),
            period_start: periodStart,
            period_end: periodEnd,
            rollover_enabled: rolloverEnabled,
            auto_renew: autoRenew,
          })
          .eq("id", id)
          .eq("updated_at", current.updated_at)
          .select("id");
        if (updateError) throw updateError;
        if (!data?.length)
          throw new Error(
            "Ngân sách vừa được thay đổi trên thiết bị khác. Hãy tải lại và thử lại.",
          );
        await refresh();
      },
      deleteBudget: async (id) => {
        const { error: deleteError } = await supabase
          .from("budgets")
          .delete()
          .eq("id", id);
        if (deleteError) throw deleteError;
        await refresh();
      },
      copyPreviousMonthBudgets: async (targetMonth) => {
        const date = targetMonth ?? new Date().toISOString().slice(0, 10);
        const { data, error: copyError } = await supabase.rpc(
          "copy_previous_month_budgets",
          { p_target_month: date },
        );
        if (copyError) throw copyError;
        await refresh();
        return Number(data ?? 0);
      },
      refresh,
      searchTransactions: async (search) => {
        const userId = session?.user.id;
        const trimmedSearch = search.trim().slice(0, 80);
        if (!userId || !trimmedSearch) return [];
        let result: any = await supabase.rpc("search_transactions", {
          p_owner_id: userId,
          p_search: trimmedSearch,
          p_kind: null,
          p_account_id: null,
          p_category_id: null,
          p_amount_min: null,
          p_amount_max: null,
          p_date_start: null,
          p_date_end: null,
          p_cursor_occurred_on: null,
          p_cursor_id: null,
          p_limit: 50,
        });
        if (isSearchRpcMissing(result.error))
          result = await legacyTransactionQuery(
            userId,
            { search: trimmedSearch },
            null,
          );
        if (result.error) throw result.error;
        return (result.data ?? []).map(mapTransactionRow);
      },
      loadMore,
      hasMore,
      loadingMore,
      transactionQuery,
      setTransactionQuery,
    }),
    [
      accounts,
      archivedCategories,
      balance,
      budgets,
      categories,
      error,
      hasMore,
      isOnline,
      loadMore,
      loading,
      loadingMore,
      merchants,
      monthExpense,
      monthIncome,
      rawBudgets,
      refresh,
      refreshPending,
      session?.user.id,
      summary.transactionCount,
      transactionQuery,
      transactions,
    ],
  );

  return (
    <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
  );
}

export function useFinance() {
  const value = useContext(FinanceContext);
  if (!value)
    throw new Error("useFinance phải được dùng bên trong FinanceProvider");
  return value;
}
