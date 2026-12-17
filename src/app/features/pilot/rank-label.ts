// Le rang « #N » du dernier classement reçu, sur la tuile du buzzeur SPEED (US-ANG-008 CA-79) : aucun avant la première correction.
export const rankLabel = (rank: number | undefined): string | null => (rank === undefined ? null : `#${rank}`);
