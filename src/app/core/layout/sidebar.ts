import { ChangeDetectionStrategy, Component, Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, isActive } from '@angular/router';
import { Observable, catchError, filter, map, of, startWith, switchMap } from 'rxjs';
import { GameStateService } from '../game-state/game-state.service';
import { WebSocketService } from '../websocket/websocket.service';
import { ThemeService } from '../../features/themes/theme.service';
import { QuestionService } from '../../features/questions/question.service';
import { QuizService } from '../../features/quizzes/quiz.service';
import { SoundService } from '../../features/sounds/sound.service';

@Component({
    selector: 'app-sidebar',
    templateUrl: './sidebar.html',
    styleUrl: './sidebar.scss',
    imports: [RouterLink, RouterLinkActive],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Sidebar {
    private readonly gameState = inject(GameStateService);
    private readonly webSocket = inject(WebSocketService);
    private readonly router = inject(Router);
    private readonly themes = inject(ThemeService);
    private readonly questions = inject(QuestionService);
    private readonly quizzes = inject(QuizService);
    private readonly sounds = inject(SoundService);
    private readonly navigationEnds = this.router.events.pipe(filter(event => event instanceof NavigationEnd));
    protected readonly lockedTooltip = 'Indisponible pendant une partie';
    // Liens du groupe Contenu : coupés pendant une partie, sauf en état « Déconnecté » (aucune partie connue).
    protected readonly contentLocked = computed(() => this.gameState.isPiloting() && !this.webSocket.isDisconnected());
    // Un lien de contenu désactivé n'a plus de routerLink (pas d'href, inactivable au clavier) : routerLinkActive ne le marque plus.
    // La mise en évidence se dérive donc de l'URL courante, verrouillé ou non (mêmes options de correspondance que routerLinkActive).
    // Liens du groupe Contenu dont la route existe, dans l'ordre de la maquette ; chacun suit les mêmes règles (CA-20, CA-21, CA-29).
    // Chacun porte le total de sa liste, relu à chaque fin de navigation ; `null` (lecture en cours ou en échec) : le gabarit affiche `—`.
    protected readonly contentLinks = [
        this.contentLink('nav-themes', 'Thèmes', '/content/themes', () => this.themes.count()),
        this.contentLink('nav-questions', 'Questions', '/content/questions', () => this.questions.count()),
        this.contentLink('nav-quizzes', 'Quiz', '/content/quizzes', () => this.quizzes.getAll({ page: 1, limit: 1 }).pipe(map(page => page.total))),
        this.contentLink('nav-sounds', 'Jingles', '/content/sounds', () => this.sounds.getAll({ limit: 1 }).pipe(map(page => page.total)))
    ];

    private contentLink(testId: string, label: string, url: string, readTotal: () => Observable<number>) {
        return { testId, label, url, active: isActive(url, this.router), count: this.countOf(readTotal) };
    }

    private countOf(readTotal: () => Observable<number>): Signal<number | null> {
        return toSignal(this.navigationEnds.pipe(switchMap(() => readTotal().pipe(catchError(() => of(null)), startWith(null)))), { initialValue: null });
    }
}
