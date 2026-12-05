const LEVEL_RANKS = [1, 2, 3, 4, 5];

// Les cinq points d'un niveau de 1 à 5 : pleins jusqu'au niveau, vides après (carte de la liste et curseur du formulaire).
export function levelDots(level: number): boolean[] {
    return LEVEL_RANKS.map(rank => rank <= level);
}
