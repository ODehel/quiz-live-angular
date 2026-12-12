// « Question N / total » du dashboard et du pilotage (décisions #96, #157 et #260). `questionIndex` part de 0 côté hub : le maître compte à partir de 1.
// Tant que le total est inconnu (chargement ou échec), `—` seul : l'index n'est jamais montré sans le total.
export function questionProgress(questionIndex: number, total: number | null): string {
    return total === null ? '—' : `Question ${questionIndex + 1} / ${total}`;
}
