// Bornes du niveau d'une question (CA-23) : celles du curseur du formulaire et des points de la carte de la liste.
export const LEVEL_BOUNDS = { min: 1, max: 5, step: 1 };

const LEVEL_RANKS = Array.from({ length: LEVEL_BOUNDS.max - LEVEL_BOUNDS.min + 1 }, (_, index) => LEVEL_BOUNDS.min + index);

// Les cinq points d'un niveau de 1 à 5 : pleins jusqu'au niveau, vides après (carte de la liste et curseur du formulaire).
export function levelDots(level: number): boolean[] {
    return LEVEL_RANKS.map(rank => rank <= level);
}
