import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Un joueur comme la scène le montre : son initiale et son nom.
export interface PlayerBadge {
  order: number;
  initial: string;
  name: string;
}

// Corrigée : gagnant (et ses points), perdant, ou absent (sans réponse) ; pendant le vote, `null` : ni l'un ni l'autre (CA-58, CA-60).
type PillOutcome = { kind: 'winner'; points: string } | { kind: 'loser' } | { kind: 'absent' } | null;

export interface PillPlayer extends PlayerBadge {
  // Le temps de réponse d'un votant ; `null` pour un joueur sans réponse.
  time: string | null;
  outcome: PillOutcome;
}

// La pastille d'un joueur de la scène MCQ : votant d'un choix, ou non-votant. Elle ne lit rien.
@Component({
  selector: 'app-mcq-player-pill',
  imports: [Icon],
  templateUrl: './mcq-player-pill.html',
  styleUrl: './mcq-player-pill.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-testid]': "player().outcome?.kind === 'absent' ? 'non-voter' : 'voter'", '[attr.data-outcome]': 'player().outcome?.kind', '[attr.data-buzzer]': 'player().order', '[attr.title]': 'tooltip()' },
})
export class McqPlayerPill {
  readonly player = input.required<PillPlayer>();
  // L'infobulle d'un votant : « Nom · temps », suivi de ses points une fois corrigée (CA-57) ; aucune pour un non-votant.
  protected readonly tooltip = computed(() => {
    const { name, time, outcome } = this.player();
    if (outcome?.kind === 'absent') return null;
    const points = outcome === null ? [] : [outcome.kind === 'winner' ? `${outcome.points} pts` : '0 pt'];
    return [name, time, ...points].join(' · ');
  });
}
