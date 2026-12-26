import type { ShelterTwinArchetype } from '../types';

export interface TwinMatchQuery {
  petName: string;
  species: 'Dog' | 'Cat';
  colorId: number;
  stateId: number;
}

export function normalizePetName(name: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function colorFamilyForId(colorId: number): string {
  if (colorId === 1) return 'Black';
  if (colorId === 2) return 'Brown';
  if (colorId === 3 || colorId === 4) return 'Golden/Yellow';
  return 'Light/Gray';
}

/**
 * Matches a user's pet to the highest-priority distinct Malaysian Shelter Twin.
 * Name Collision Guard: NEVER matches an archetype with the exact same normalized name
 * (e.g., demo pet "Oyen" matches a distinct high-risk Malaysian ginger cat such as "Manja",
 * rather than another shelter pet also named "Oyen").
 */
export function matchShelterTwin(
  archetypes: ShelterTwinArchetype[],
  query: TwinMatchQuery
): ShelterTwinArchetype {
  const normQueryName = normalizePetName(query.petName);
  const nonColliding = normQueryName
    ? archetypes.filter((a) => normalizePetName(a.name) !== normQueryName)
    : archetypes;
  const pool = nonColliding.length > 0 ? nonColliding : archetypes;

  const targetFamily = colorFamilyForId(query.colorId);

  const scoreTwin = (twin: ShelterTwinArchetype): number => {
    let score = twin.capacity_adjusted_risk * 10;

    // 1. Exact species match dominates
    if (twin.species === query.species) score += 30;

    // 2. Coat visual similarity (exact primary color > secondary or shared coat family e.g. ginger Yellow/Golden)
    if (twin.listing_input.Color1 === query.colorId) {
      score += 16;
    } else if (
      twin.listing_input.Color2 === query.colorId ||
      twin.color_group === targetFamily
    ) {
      score += 14;
    }

    // 3. Malaysian state proximity
    if (twin.listing_input.State === query.stateId) {
      score += 8;
    }

    return score;
  };

  let best = pool[0];
  let bestScore = -Infinity;
  for (const candidate of pool) {
    const sc = scoreTwin(candidate);
    if (sc > bestScore) {
      bestScore = sc;
      best = candidate;
    }
  }
  return best;
}
