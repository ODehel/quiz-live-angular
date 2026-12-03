import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { QuizService } from '../quizzes/quiz.service';
import { GameListPage, GameService } from './game.service';

@Component({
    selector: 'app-game-list',
    templateUrl: './game-list.html',
    styleUrl: './game-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, StatusBadge]
})
export class GameList {
    protected readonly loaded = signal<{ page: GameListPage; quizNames: Map<string, string> } | null>(null);

    protected readonly failed = signal(false);

    protected readonly rows = computed(() => {
        const loaded = this.loaded();
        return (loaded?.page.games ?? []).map(game => ({
            ...game,
            quizName: loaded?.quizNames.get(game.quizId) ?? game.quizId
        }));
    });

    constructor() {
        forkJoin({ page: inject(GameService).getAll(1), quizzes: inject(QuizService).list() })
            .pipe(takeUntilDestroyed())
            .subscribe({
                next: ({ page, quizzes }) => this.loaded.set({
                    page,
                    quizNames: new Map(quizzes.map(quiz => [quiz.id, quiz.name]))
                }),
                error: () => this.failed.set(true)
            });
    }
}
