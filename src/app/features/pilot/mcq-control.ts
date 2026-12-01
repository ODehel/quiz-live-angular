import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Chrono } from './chrono';

// Le hub envoie les propositions dans l'ordre A, B, C, D (`choices` de la question).
const LETTERS = ['A', 'B', 'C', 'D'];

@Component({
  selector: 'app-mcq-control',
  imports: [Chrono],
  templateUrl: './mcq-control.html',
  styleUrl: './mcq-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class McqControl {
  protected readonly gameState = inject(GameStateService);
  protected readonly letters = LETTERS;
  readonly waiting = input(false);
  readonly triggerChoices = output();
  readonly triggerCorrection = output();
  readonly triggerNext = output();

  // Avant la correction une proposition n'est ni juste ni fausse : `undefined` n'écrit pas l'attribut.
  protected choiceState(index: number): 'correct' | 'wrong' | undefined {
    if (this.gameState.status() !== 'QUESTION_CLOSED') return undefined;
    return LETTERS[index] === this.gameState.state().lastSummaryMcq?.correct_answer ? 'correct' : 'wrong';
  }
}
