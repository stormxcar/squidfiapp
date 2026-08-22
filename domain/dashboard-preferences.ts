export const dashboardSectionIds = ["insights", "budgets", "charts", "recent"] as const;
export type DashboardSectionId = (typeof dashboardSectionIds)[number];

export type DashboardPreferences = {
  showQuickActions: boolean;
  order: DashboardSectionId[];
  hidden: DashboardSectionId[];
};

export const defaultDashboardPreferences: DashboardPreferences = {
  showQuickActions: true,
  order: [...dashboardSectionIds],
  hidden: [],
};

export function normalizeDashboardPreferences(value: unknown): DashboardPreferences {
  if (!value || typeof value !== "object") return defaultDashboardPreferences;
  const input = value as Partial<DashboardPreferences>;
  const valid = new Set<DashboardSectionId>(dashboardSectionIds);
  const order = Array.from(new Set((Array.isArray(input.order) ? input.order : []).filter((item): item is DashboardSectionId => valid.has(item as DashboardSectionId))));
  for (const id of dashboardSectionIds) if (!order.includes(id)) order.push(id);
  const hidden = Array.from(new Set((Array.isArray(input.hidden) ? input.hidden : []).filter((item): item is DashboardSectionId => valid.has(item as DashboardSectionId))));
  return { showQuickActions: input.showQuickActions !== false, order, hidden };
}

export function moveDashboardSection(order: DashboardSectionId[], id: DashboardSectionId, direction: -1 | 1) {
  const current = order.indexOf(id);
  const target = current + direction;
  if (current < 0 || target < 0 || target >= order.length) return [...order];
  const next = [...order];
  [next[current], next[target]] = [next[target], next[current]];
  return next;
}
