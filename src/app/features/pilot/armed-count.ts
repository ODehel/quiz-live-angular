// « N / M » d'une SPEED ouverte (US-ANG-008 CA-69, CA-77) : M joueurs connectés, N d'entre eux non invalidés sur la question (décision #310, point 4) ;
// M s'écrit « — » quand la liste des buzzers est inconnue (règle du CA-13b).
export const armedCount = (connected: number[], invalidated: number[], known: boolean): string =>
  `${connected.filter(order => !invalidated.includes(order)).length} / ${known ? connected.length : '—'}`;
