// Le rang « #N » du dernier classement reçu, sur le bandeau comme dans le spotlight (US-ANG-008 CA-64, CA-67) : aucun avant la première correction.
export const rankLabel = (rank: number | undefined): string | null => (rank === undefined ? null : `#${rank}`);
