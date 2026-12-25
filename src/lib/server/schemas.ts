import "server-only";
import { z } from "zod";
import { ASSET_KINDS, type AssetKind } from "@/lib/assets";
import { f } from "./api";

export const PORTFOLIO_TYPES = ["PEA", "CTO", "CRYPTO", "EPARGNE", "ASSURANCE_VIE", "PER", "OTHER"] as const;
export const ASSET_TYPES = ["stock", "etf", "crypto", "bond", "other"] as const;

export const portfolioSchema = z.object({
  name: f.text.max(60), type: z.enum(PORTFOLIO_TYPES), description: f.longText.nullish(), currency: f.currency.default("EUR"), color: f.color.default("green"),
  cash: f.zeroPlus.default(0), openedAt: f.day.nullish(), feeRate: z.number().min(0).max(10).nullish(),
  assuranceVie: z.object({
    assureur: f.text.max(60), dateOuverture: f.day, versementsTotal: f.zeroPlus.default(0), valeurRachat: f.zeroPlus.default(0),
    tauxRendement: z.number().min(-100).max(100).nullish(), typeFond: z.enum(["euros", "UC", "mixte"]).default("mixte"), fraisGestion: z.number().min(0).max(10).default(0.8),
  }).nullish(),
});

export const holdingSchema = z.object({
  portfolioId: f.id, symbol: f.text.max(30).transform((s) => s.toUpperCase()), name: f.text.max(120), quantity: f.positive, averagePrice: f.zeroPlus,
  currency: f.currency.default("EUR"), assetType: z.enum(ASSET_TYPES), manualPrice: f.zeroPlus.nullish(), feeRate: z.number().min(0).max(10).nullish(),
});

export const loanSchema = z.object({
  name: f.text.max(60), lender: z.string().trim().max(60).default(""), type: z.enum(["immobilier", "consommation", "auto", "etudiant", "autre"]).default("immobilier"),
  initialAmount: f.positive, interestRate: z.number().min(0).max(50), insurance: f.zeroPlus.default(0), startDate: f.day, durationMonths: z.number().int().min(1).max(480),
});

export const realEstateSchema = z.object({
  name: f.text.max(60), type: z.enum(["residence_principale", "secondaire", "locatif", "sci", "autre"]).default("residence_principale"),
  purchasePrice: f.positive, currentValue: f.positive, purchaseDate: f.day, surface: f.positive.nullish(), address: z.string().trim().max(200).nullish(),
  loanId: f.id.nullish(), monthlyRent: f.zeroPlus.nullish(), monthlyCharges: f.zeroPlus.nullish(), share: z.number().positive().max(100).default(100),
});

export const assetSchema = z.object({
  name: f.text.max(60), type: z.enum(Object.keys(ASSET_KINDS) as [AssetKind, ...AssetKind[]]), purchasePrice: f.zeroPlus, purchaseDate: f.day,
  currentValue: f.zeroPlus, valuedAt: f.day, yearlyChange: z.number().min(-90).max(50).default(0), share: z.number().positive().max(100).default(100), notes: f.longText.nullish(),
});
