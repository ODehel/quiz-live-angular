// L'initiale d'un joueur, comme ses avatars la montrent : la première lettre de son nom, rien pour un nom vide.
export const initialOf = (name: string): string => name[0] ?? '';
