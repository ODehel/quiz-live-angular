export interface Timer {
    // Renvoie l'annulation du rendez-vous : sans effet une fois le rappel tenu.
    schedule(callback: () => void, delay: number): () => void;
}
