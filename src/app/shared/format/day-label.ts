const date = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

const startOfDay = (value: Date): Date => new Date(value.getFullYear(), value.getMonth(), value.getDate());

// Un jour comme le maître le lit, à placer après un verbe : « aujourd'hui », « hier » ou « le 04/12/2026 » (jours du navigateur).
export function dayLabel(iso: string, now: Date): string {
    const day = new Date(iso);
    const daysAgo = Math.round((startOfDay(now).getTime() - startOfDay(day).getTime()) / 86_400_000);
    if (daysAgo === 0) return 'aujourd\'hui';
    if (daysAgo === 1) return 'hier';
    return `le ${date.format(day)}`;
}
