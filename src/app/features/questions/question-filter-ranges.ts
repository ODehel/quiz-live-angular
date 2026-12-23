import { QuestionFilters } from '../../core/questions/question.service';
import { LEVEL_BOUNDS } from '../../shared/domain/level-dots/level-dots';
import { POINTS_BOUNDS, TIME_LIMIT_BOUNDS } from './question-fields';

export type RangeKey = 'levelMin' | 'levelMax' | 'timeLimitMin' | 'timeLimitMax' | 'pointsMin' | 'pointsMax';

export interface FilterRange {
    id: 'level' | 'duration' | 'points';
    label: string;
    minKey: RangeKey;
    maxKey: RangeKey;
    bounds: { min: number; max: number };
}

export const LEVEL_RANGE: FilterRange = { id: 'level', label: 'Niveau', minKey: 'levelMin', maxKey: 'levelMax', bounds: LEVEL_BOUNDS };

// Les plages saisies en nombres ; le niveau, lui, se choisit dans une liste.
export const NUMBER_RANGES: FilterRange[] = [
    { id: 'duration', label: 'Durée (secondes)', minKey: 'timeLimitMin', maxKey: 'timeLimitMax', bounds: TIME_LIMIT_BOUNDS },
    { id: 'points', label: 'Points', minKey: 'pointsMin', maxKey: 'pointsMax', bounds: POINTS_BOUNDS }
];

export const RANGES = [LEVEL_RANGE, ...NUMBER_RANGES];

// Les bornes à ne pas envoyer (CA-5) : hors du domaine ou non entières (le hub refuserait la liste), ou un minimum au-dessus de son maximum.
export function invalidBounds(filters: QuestionFilters): Set<RangeKey> {
    return new Set(RANGES.flatMap(({ minKey, maxKey, bounds }) => {
        const min = filters[minKey];
        const max = filters[maxKey];
        if (min !== undefined && max !== undefined && min > max) return [minKey, maxKey];
        return [minKey, maxKey].filter(key => {
            const value = filters[key];
            return value !== undefined && !(Number.isInteger(value) && value >= bounds.min && value <= bounds.max);
        });
    }));
}

// Comme la maquette : « Tous », ou de la borne basse à la borne haute, une borne vide valant celle du domaine.
export function rangeSummary(filters: QuestionFilters, { minKey, maxKey, bounds }: FilterRange): string {
    const min = filters[minKey];
    const max = filters[maxKey];
    return min === undefined && max === undefined ? 'Tous' : `${min ?? bounds.min} → ${max ?? bounds.max}`;
}

// Le nombre de plages qui filtrent la liste : la pastille du bouton « Filtres avancés ».
export function activeRangeCount(filters: QuestionFilters): number {
    return RANGES.filter(({ minKey, maxKey }) => filters[minKey] !== undefined || filters[maxKey] !== undefined).length;
}
