// La taille d'une tuile (`.seat` de la maquette) et la marge gardée en haut du plan pour l'étiquette du buzzeur (`px` de la maquette,
// CA-82), écrites ici seulement : `PilotTable` les pose sur le plan (`--seat-width`, `--seat-height`, `--plan-top`), les feuilles les y lisent.
export const SEAT = { width: 150, height: 58 };
export const PLAN_TOP = 14;

// La place d'une tuile sur un axe du plan : une proportion de sa largeur (ou de sa hauteur) plus un décalage en pixels. La feuille la
// rend sans mesurer le plan (`left` et `top` de `pilot-table.scss`), et la borne dans le plan comme `px` de la maquette (CA-82).
interface Axis {
  ratio: number;
  offset: number;
}

// Le coin haut gauche d'une tuile (`SEAT`).
export interface Place {
  x: Axis;
  y: Axis;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

// La place de la tuile de rang `index` sur l'ovale par défaut (`defaultLayout` de la maquette, CA-82) : la première en haut, puis dans le
// sens des aiguilles d'une montre ; ovale de rayons « demi-largeur − 110 px » et « demi-hauteur − 60 px », centre abaissé de 4 px,
// tuile centrée sur son point.
export function ovalPlace(index: number, count: number): Place {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  const cos = round(Math.cos(angle));
  const sin = round(Math.sin(angle));
  return {
    x: { ratio: round(0.5 + cos / 2), offset: round(-110 * cos - SEAT.width / 2) },
    y: { ratio: round(0.5 + sin / 2), offset: round(4 - 60 * sin - SEAT.height / 2) },
  };
}

// Une place gardée dans le navigateur, en proportion de la largeur et de la hauteur du plan (CA-82).
export interface Position {
  x: number;
  y: number;
}

// La place d'une position gardée.
export const keptPlace = ({ x, y }: Position): Place => ({ x: { ratio: x, offset: 0 }, y: { ratio: y, offset: 0 } });

// La position d'une place dans un plan de `width` × `height` px : ce qui est gardé dans le navigateur.
export const positionOf = ({ x, y }: Place, width: number, height: number): Position => ({
  x: x.ratio + x.offset / width,
  y: y.ratio + y.offset / height,
});

// Une place en pixels depuis le coin haut gauche du plan : celle d'une tuile glissée.
export const pixelPlace = (x: number, y: number): Place => ({ x: { ratio: 0, offset: x }, y: { ratio: 0, offset: y } });

// L'aimant du glisser : la place arrondie aux 10 px les plus proches (`Math.round(x / 10) * 10` de la maquette, CA-81), puis gardée dans
// un plan de `width` × `height` px, entre 0 et le plan moins la tuile, `PLAN_TOP` en haut : les bornes du rendu (`pilot-table.scss`).
export const snapWithin = (x: number, y: number, width: number, height: number): { x: number; y: number } => ({
  x: within(snap(x), 0, width - SEAT.width),
  y: within(snap(y), PLAN_TOP, height - SEAT.height),
});

const snap = (value: number): number => Math.round(value / 10) * 10;
const within = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
