export type UserRole = 'admin' | 'seller';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  created_at?: string;
  created_by_username?: string | null;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  category: string;
  quantity: number;
  investment_unit_cost: number;
  total_investment: number;
  sale_price: number;
  created_by_username?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaleRecord {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  quantity: number;
  sale_price: number;
  subtotal: number;
  home_money: number;
  total: number;
  note: string;
  sold_by_username?: string | null;
  sale_date: string;
}

export interface InventoryMovement {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  movement_type: 'initial' | 'added' | 'sold';
  quantity: number;
  unit_price: number;
  total_amount: number;
  sale_id: number | null;
  note: string;
  created_by_username?: string | null;
  created_at: string;
}

export interface ProfitItem {
  id: number;
  name: string;
  sku: string;
  current_stock: number;
  investment_unit_cost: number;
  total_investment: number;
  sale_price: number;
  units_sold: number;
  gross_revenue: number;
  total_home_money: number;
  net_sales_total: number;
  cogs: number;
  gross_profit: number;
  net_profit_after_home: number;
}

export interface ProfitReport {
  summary: {
    total_investment: number;
    total_cogs: number;
    total_gross_revenue: number;
    total_home_money: number;
    total_net_sales: number;
    total_gross_profit: number;
    total_net_profit_after_home: number;
    total_units_sold: number;
  };
  items: ProfitItem[];
}

export interface MonthlyReport {
  summary: {
    month: string;
    total_sales_count: number;
    total_units_sold: number;
    total_gross_revenue: number;
    total_home_money: number;
    total_net_sales: number;
    total_cogs: number;
    total_investment_added: number;
    total_units_added: number;
    estimated_profit: number;
  };
  sales: Array<SaleRecord & { investment_unit_cost: number }>;
  added_movements: Array<{
    id: number;
    product_name: string;
    product_sku: string;
    movement_type: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    created_at: string;
  }>;
}

export interface YearlyReport {
  summary: {
    year: string;
    sales_count: number;
    units_sold: number;
    gross_revenue: number;
    home_money: number;
    net_sales: number;
    cogs: number;
    profit: number;
    units_added: number;
    investment_added: number;
  };
  months: Array<{
    month: string;
    sales_count: number;
    units_sold: number;
    gross_revenue: number;
    home_money: number;
    net_sales: number;
    cogs: number;
    profit: number;
    units_added: number;
    investment_added: number;
  }>;
}
