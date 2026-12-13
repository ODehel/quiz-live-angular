// « N / M » d'une SPEED (US-ANG-008 CA-65, CA-69) : M joueurs connectés (hors buzzeur au buzz), N d'entre eux non invalidés sur la question.
export const armedCount = (connected: number[], invalidated: number[]): string =>
  `${connected.filter(order => !invalidated.includes(order)).length} / ${connected.length}`;
