const seconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Une durée du hub, en millisecondes, comme le maître la lit : « 18,2 s ».
export const timeOf = (ms: number): string => `${seconds.format(ms / 1000)} s`;
