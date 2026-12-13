import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Le panneau « Formulations à accepter » de la scène SPEED (CA-67, CA-68) : la réponse principale (la réponse attendue, #170), puis « Invalider » et
// « Valider » seulement quand un buzzer tient la question. Le hub ne stocke qu'une réponse : pas de formulations équivalentes (choix 7 d'Olivier).
@Component({
  selector: 'app-speed-answer-panel',
  imports: [Icon],
  templateUrl: './speed-answer-panel.html',
  styleUrl: './speed-answer-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'answer-panel' },
})
export class SpeedAnswerPanel {
  // `null` tant que la réponse est inconnue (lecture en cours ou échec) : le bloc est absent.
  readonly answer = input<string | null>(null);
  // Les boutons de décision : présents seulement quand un buzzer tient la question, absents avant le buzz et une fois la question close (CA-24, CA-66, CA-68).
  readonly decides = input(false);
  // Désactivés tant qu'une décision est attendue du hub (CA-26, CA-28, CA-29, décision #139).
  readonly canDecide = input(false);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
}
