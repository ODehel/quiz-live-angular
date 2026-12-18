import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Le classement permanent de la colonne de droite (`.panel.ranking` de `docs/quiz-buzzer-pilotage.html`, US-ANG-008 CA-83 à CA-85),
// au-dessus du panneau des sons, dans tous les états du pilotage.
@Component({
  selector: 'app-ranking-panel',
  imports: [Icon],
  templateUrl: './ranking-panel.html',
  styleUrl: './ranking-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPanel {}
