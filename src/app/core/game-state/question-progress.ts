// « Question N / total » du dashboard et du pilotage (décisions #96, #157 et #260). `questionIndex` part de 0 côté hub : le maître compte à partir de 1.
// Tant que le total est inconnu (chargement ou échec), pas de position : l'index n'est jamais montré sans le total.
export function questionPosition(questionIndex: number, total: number | null): { number: number; total: number } | null {
  return total === null ? null : { number: questionIndex + 1, total };
}

// La position en texte ; `—` seul tant que le total est inconnu.
export function questionProgress(questionIndex: number, total: number | null): string {
  const position = questionPosition(questionIndex, total);
  return position === null ? '—' : `Question ${position.number} / ${position.total}`;
}
