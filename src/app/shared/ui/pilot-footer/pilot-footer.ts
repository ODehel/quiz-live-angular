import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

// Le pied d'actions fixé en bas de l'écran (`.composer-footer` des maquettes) : à gauche le résumé de la scène (`footerLeft`), à droite ses boutons.
@Component({
  selector: 'app-pilot-footer',
  templateUrl: './pilot-footer.html',
  styleUrl: './pilot-footer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class PilotFooter {}
