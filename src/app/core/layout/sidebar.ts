import { ChangeDetectionStrategy, Component, Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, isActive } from '@angular/router';
import { Observable, catchError, filter, map, of, startWith, switchMap } from 'rxjs';
import { GameStateService } from '../game-state/game-state.service';
import { activeGameRoute } from '../game-state/active-game-route';
import { WebSocketService } from '../websocket/websocket.service';
import { ThemeService } from '../../features/themes/theme.service';
import { QuestionService } from '../../features/questions/question.service';
import { QuizService } from '../../features/quizzes/quiz.service';
import { SoundService } from '../../features/sounds/sound.service';
import { Icon } from '../../shared/ui/icon/icon';

// Le total d'une réponse paginée du hub (Quiz et Jingles, lus à `limit=1`).
const totalOfPage = map((page: { total: number }) => page.total);

@Component({
    selector: 'app-sidebar',
    templateUrl: './sidebar.html',
    styleUrl: './sidebar.scss',
    imports: [RouterLink, RouterLinkActive, Icon],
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
    // Une partie est en cours, sauf en état « Déconnecté » (aucune partie connue, CA-29) : les liens du groupe Contenu sont coupés (CA-21).
    protected readonly gameInProgress = computed(() => this.gameState.isPiloting() && !this.webSocket.isDisconnected());
    // Pendant une partie, « Pilotage » remplace « Nouvelle partie » : il mène où mène la bannière (CA-8, décision #262)
    // et reste mis en évidence sur toute page `/pilot/*`, celle de sa cible ou non.
    protected readonly pilotRoute = computed(() => activeGameRoute(this.gameState.status()));
    protected readonly pilotActive = isActive('/pilot', this.router);
    // Un lien de contenu désactivé n'a plus de routerLink (pas d'href, inactivable au clavier) : routerLinkActive ne le marque plus.
    // La mise en évidence se dérive donc de l'URL courante, verrouillé ou non (mêmes options de correspondance que routerLinkActive).
    // Liens du groupe Contenu dont la route existe, dans l'ordre de la maquette ; chacun suit les mêmes règles (CA-20, CA-21, CA-29).
    // Chacun porte le total de sa liste, relu à chaque fin de navigation ; `null` (lecture en cours ou en échec) : le gabarit affiche `—`.
    protected readonly contentLinks = [
        this.contentLink('nav-themes', 'Thèmes', '/content/themes', 'folder-tree', () => this.themes.count()),
        this.contentLink('nav-questions', 'Questions', '/content/questions', 'circle-help', () => this.questions.count()),
        this.contentLink('nav-quizzes', 'Quiz', '/content/quizzes', 'book-open', () => this.quizzes.getAll({ page: 1, limit: 1 }).pipe(totalOfPage)),
        this.contentLink('nav-sounds', 'Jingles', '/content/sounds', 'music-2', () => this.sounds.getAll({ limit: 1 }).pipe(totalOfPage))
    ];

    private contentLink(testId: string, label: string, url: string, icon: string, readTotal: () => Observable<number>) {
        return { testId, label, url, icon, active: isActive(url, this.router), count: this.countOf(readTotal) };
    }

    private countOf(readTotal: () => Observable<number>): Signal<number | null> {
        return toSignal(this.navigationEnds.pipe(switchMap(() => readTotal().pipe(catchError(() => of(null)), startWith(null)))), { initialValue: null });
    }
}
