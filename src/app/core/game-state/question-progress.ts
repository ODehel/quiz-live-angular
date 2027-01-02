// « Question N / total » du dashboard et du pilotage (décisions #96, #157 et #260). `questionIndex` part de 0 côté hub : le maître compte à partir de 1.
// Tant que le total est inconnu (chargement ou échec), pas de position : l'index n'est jamais montré sans le total.
// Le numéro ne dépasse pas le total : après la dernière question, `OPEN` dure le temps que le hub réponde `game_completed`, aucune question ne suit (décision #352).
export function questionPosition(questionIndex: number, total: number | null): { number: number; total: number } | null {
  return total === null ? null : { number: Math.min(questionIndex + 1, total), total };
}

// La position en texte ; `—` seul tant que le total est inconnu.
export function questionProgress(questionIndex: number, total: number | null): string {
  const position = questionPosition(questionIndex, total);
  return position === null ? '—' : `Question ${position.number} / ${position.total}`;
}

// En `OPEN`, l'état tient la dernière question jouée, `null` avant la première (décision #306) : l'indice de la prochaine à lancer.
export function comingQuestionIndex(lastPlayed: number | null): number {
  return lastPlayed === null ? 0 : lastPlayed + 1;
}
