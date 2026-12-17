// « N / M » d'une MCQ (US-ANG-008 CA-13, CA-61, CA-77) : N réponses reçues, M joueurs dont le buzzer est connecté ;
// M s'écrit « — » quand la liste des buzzers est inconnue (CA-13b).
export const voteCount = (answered: number, connected: number, known: boolean): string => `${answered} / ${known ? connected : '—'}`;
