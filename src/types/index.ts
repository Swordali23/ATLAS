export type AccountType = "checking" | "savings" | "credit" | "cash";
export type TransactionType = "income" | "expense" | "transfer";
export type PortfolioType = "PEA" | "CTO" | "CRYPTO" | "EPARGNE" | "OTHER";
export type AssetType = "stock" | "etf" | "crypto" | "bond" | "other";
export type InvestmentTransactionType = "buy" | "sell" | "dividend" | "coupon";

export interface MarketQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  marketCap?: number;
  volume?: number;
  high52w?: number;
  low52w?: number;
  lastUpdated: Date;
}

export interface HoldingWithQuote {
  id: string;
  portfolioId: string;
  symbol: string;
  name: string;
  quantity: number;
  averagePrice: number;
  currency: string;
  assetType: string;
  currentPrice?: number;
  currentValue?: number;
  gainLoss?: number;
  gainLossPercent?: number;
  change?: number;
  changePercent?: number;
}

export interface PortfolioSummary {
  id: string;
  name: string;
  type: string;
  totalValue: number;
  totalInvested: number;
  gainLoss: number;
  gainLossPercent: number;
  currency: string;
  color: string;
}

export interface DashboardStats {
  totalAssets: number;
  totalInvested: number;
  totalGainLoss: number;
  totalGainLossPercent: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySavings: number;
  savingsRate: number;
}
