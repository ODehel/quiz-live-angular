// « vote » ou « votes », « a » ou « ont »… : le singulier jusqu'à 1, comme « vote(s) » du CA-57 (décision #273, point 5).
export const byCount = (count: number, one: string, many: string): string => (count < 2 ? one : many);
export const unitOf = (count: number, noun: string): string => byCount(count, noun, `${noun}s`);
