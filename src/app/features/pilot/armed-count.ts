// « N / M » d'une SPEED (US-ANG-008 CA-65, CA-69) : M joueurs connectés (hors buzzeur au buzz), N d'entre eux non invalidés sur la question ;
// M s'écrit « — » quand la liste des buzzers est inconnue (règle du CA-13b).
export const armedCount = (connected: number[], invalidated: number[], known: boolean): string =>
  `${connected.filter(order => !invalidated.includes(order)).length} / ${known ? connected.length : '—'}`;
