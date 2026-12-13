/**
 * Partner rate cards are declared as `{ type: Map, of: Number }` in the schema.
 * Hydrated documents expose a Map, but `.lean()` queries return the raw BSON
 * subdocument as a plain object. Support both shapes.
 */
export type RateCard = Map<string, number> | Record<string, number> | null | undefined;

export function rateCardPrice(rateCard: RateCard, planSlug: string): number | undefined {
  if (!rateCard) return undefined;
  const raw =
    rateCard instanceof Map
      ? rateCard.get(planSlug)
      : Object.prototype.hasOwnProperty.call(rateCard, planSlug)
        ? rateCard[planSlug]
        : undefined;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
}
