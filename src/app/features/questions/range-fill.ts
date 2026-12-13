// La part de la piste d'un curseur remplie jusqu'à sa valeur, de 0 (minimum) à 1 (maximum) : le dégradé du design system § 9.
export function rangeFill(value: number, bounds: { min: number; max: number }): number {
    return (value - bounds.min) / (bounds.max - bounds.min);
}
