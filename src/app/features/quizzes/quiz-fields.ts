// Le nom tel que le hub le compte : sans espaces autour, chaque suite de blancs réduite à une espace (US-ANG-011 CA-13).
export function cleanedName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}
