import { z } from "zod";

export const createSearchSchema = z.object({
  origin: z.string().trim().length(3).transform((v) => v.toUpperCase()),
  destination: z.string().trim().length(3).transform((v) => v.toUpperCase()),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  adults: z.number().int().min(1).max(9).default(1),
  children: z.number().int().min(0).max(9).default(0),
  infants: z.number().int().min(0).max(9).default(0),
  cabinClass: z
    .enum(["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"])
    .default("ECONOMY"),
  directOnly: z.boolean().default(false),
  checkedBaggage: z.boolean().default(false),
  currency: z.string().default("BRL"),
  targetPrice: z.number().positive().nullable().optional(),
  maxPrice: z.number().positive().nullable().optional(),
  preferredAirlines: z.array(z.string()).default([]),
  excludedAirlines: z.array(z.string()).default([]),
  flexibleDates: z.boolean().default(false),
  flexibleStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  flexibleEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  maxStops: z.number().int().min(0).max(3).nullable().optional(),
  monitoringEnabled: z.boolean().default(true),
  monitoringInterval: z
    .union([
      z.literal(15),
      z.literal(30),
      z.literal(60),
      z.literal(180),
      z.literal(360),
      z.literal(720),
      z.literal(1440),
    ])
    .default(30),
  alertCooldownMinutes: z.number().int().min(15).max(1440).default(120),
  alertRules: z
    .object({
      anyDrop: z.boolean().optional(),
      dropPercent10: z.boolean().optional(),
      dropPercent20: z.boolean().optional(),
      newHistoricalLow: z.boolean().optional(),
      belowTarget: z.boolean().optional(),
      dealScoreAbove80: z.boolean().optional(),
      dealScoreAbove90: z.boolean().optional(),
    })
    .optional(),
  originAlternatives: z.array(z.string().length(3)).default([]),
  destinationAlternatives: z.array(z.string().length(3)).default([]),
});

export const updateSearchSchema = createSearchSchema.partial();

export type CreateSearchInput = z.infer<typeof createSearchSchema>;
