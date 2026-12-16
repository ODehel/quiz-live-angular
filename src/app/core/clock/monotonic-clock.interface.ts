/** Une horloge qui ne recule jamais, en millisecondes : seule la différence de deux lectures a un sens. */
export interface MonotonicClock {
  now(): number;
}
