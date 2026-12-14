export type UserRole = 'admin' | 'seller';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  created_at?: string;
  created_by_username?: string | null;
}

export interface PurchaseRecord {
  id: number;
  purchase_date: string;
  item_name: string;
  price_per_viss: number;
  qty_viss: number;
  total_cost: number;
  note: string;
  created_by_username?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailySaleItem {
  id: number;
  daily_sale_id: number;
  item_name: string;
  starting_qty: number;
  unit_price: number;
  ending_qty: number | null;
  sold_qty: number | null;
  sales_amount: number | null;
}

export interface DailySaleSession {
  id: number;
  sale_date: string;
  extra_pack_start: number;
  change_taken: number;
  cash_returned: number | null;
  extra_pack_left: number | null;
  net_sales_revenue: number;
  expected_total_cash: number | null;
  leftovers_recorded: number;
  status: 'out' | 'returned';
  note: string;
  created_by_username?: string | null;
  created_at: string;
  updated_at: string;
  items: DailySaleItem[];
}

export interface InventoryUpdateItem {
  id: number;
  update_id: number;
  item_name: string;
  current_left: number;
}

export interface InventoryUpdateRecord {
  id: number;
  update_date: string;
  update_time: string;
  updater_name: string;
  updater_username: string;
  extra_pack_left: number;
  daily_sale_id: number | null;
  linked_sale_date?: string | null;
  note: string;
  created_at: string;
  items: InventoryUpdateItem[];
}

export interface InventoryItemSummary {
  item_name: string;
  total_purchased_viss: number;
  total_purchase_cost: number;
  avg_price_per_viss: number;
  purchase_count: number;
  last_purchase_date: string | null;
  total_units_taken: number;
  total_units_sold: number;
  latest_units_left: number | null;
  total_item_sales_revenue: number;
  last_sale_date: string | null;
}

export interface InventorySummaryResponse {
  items: InventoryItemSummary[];
  latest_inventory_update: InventoryUpdateRecord | null;
  extra_pack_summary: {
    total_extra_pack_start: number;
    total_extra_pack_left: number;
    sessions_count: number;
  };
}

export interface MonthlyReportItemRow {
  item_name: string;
  purchased_viss: number;
  total_purchase_cost: number;
  units_taken: number;
  units_sold: number;
  units_left: number;
  item_sales_revenue: number;
  net_difference: number;
}

export interface MonthlyReportResponse {
  summary: {
    month: string;
    total_purchase_cost: number;
    total_purchased_viss: number;
    purchase_entries_count: number;
    total_cash_returned: number;
    total_change_taken: number;
    total_net_sales_revenue: number;
    total_itemized_sales_revenue: number;
    total_extra_pack_start: number;
    total_extra_pack_left: number;
    sale_sessions_count: number;
    pending_leftover_sessions: number;
    monthly_profit: number;
  };
  per_item: MonthlyReportItemRow[];
  purchases: PurchaseRecord[];
  daily_sales: DailySaleSession[];
}
