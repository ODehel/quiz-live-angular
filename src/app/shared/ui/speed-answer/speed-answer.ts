import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../icon/icon';

// Où en est la question SPEED : personne n'a buzzé, un joueur a la main, ou elle est close.
export type SpeedStep = 'waiting' | 'buzzed' | 'closed';

// La réponse attendue sous la ligne de la question ; au buzz, « Invalider » et « Valider » à sa droite (US-ANG-008 CA-24, CA-28, CA-29, CA-76, décision #138).
// Elle ne lit rien : le pilotage et l'aperçu d'une question (US-ANG-003 CA-52) lui donnent tout.
@Component({
  selector: 'app-speed-answer',
  imports: [Icon],
  templateUrl: './speed-answer.html',
  styleUrl: './speed-answer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpeedAnswer {
  // `null` tant qu'elle est inconnue (chargement ou échec).
  readonly answer = input.required<string | null>();
  readonly step = input.required<SpeedStep>();
  // Le nom de qui a la main.
  readonly buzzer = input<string | null>(null);
  readonly disabled = input(false);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
}
