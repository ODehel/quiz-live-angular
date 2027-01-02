import { Routes } from '@angular/router';
import { authGuard } from './core/authentication/auth.guard';
import { Shell } from './core/layout/shell';
import { Dashboard } from './features/dashboard/dashboard';
import { Playground } from './features/playground/playground';
import { ThemeList } from './features/themes/theme-list';
import { QuestionList } from './features/questions/question-list';
import { QuizList } from './features/quizzes/quiz-list';
import { SoundList } from './features/sounds/sound-list';
import { QuestionForm } from './features/questions/question-form';
import { QuizForm } from './features/quizzes/quiz-form';
import { GameCreate } from './features/games/game-create';
import { GameList } from './features/games/game-list';
import { Lobby } from './features/lobby/lobby';
import { Play } from './features/pilot/play';
import { GameResults } from './features/games/game-results';
import { BuzzerAdd } from './features/buzzers/buzzer-add';
import { activeGameGuard } from './core/game-state/active-game.guard';
import { startedGameGuard } from './core/game-state/started-game.guard';
import { noActiveGameGuard } from './core/game-state/no-active-game.guard';
import { completedGameGuard } from './core/game-state/completed-game.guard';
import { unsavedChangesGuard } from './core/unsaved-changes/unsaved-changes.guard';
import { errorPageGuard } from './core/error/error-page.guard';
import { ErrorPage } from './core/error/error-page';

export const routes: Routes = [
    { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    // Les pages protégées par `authGuard` sont les enfants de cette route : elles portent la topbar (CA-35).
    // `data.breadcrumb` : la section puis la page que la topbar affiche après « Accueil » (US-ANG-002 CA-39).
    {
        path: '',
        component: Shell,
        canActivate: [authGuard],
        children: [
            { path: 'dashboard', component: Dashboard, data: { breadcrumb: ['Tableau de bord'] } },
            // Liste des parties (US-ANG-006 CA-1 à CA-3) : ouverte pendant une partie, sans garde (décision #186).
            { path: 'games', component: GameList, data: { breadcrumb: ['Parties'] } },
            // Création d'une partie (US-ANG-006 CA-13 à CA-28) : sans `noActiveGameGuard`, le hub refuse une seconde partie active (`409`, CA-26 ; CA-14 repoussé, décision #148).
            { path: 'games/new', component: GameCreate, data: { breadcrumb: ['Parties', 'Nouvelle partie'] } },
            // Lobby (US-ANG-007) puis pilotage (US-ANG-008) : tous deux ne s'ouvrent que pour une partie en cours (CA-1) ; le lobby renvoie au pilotage une partie déjà démarrée (CA-2).
            { path: 'pilot/lobby', component: Lobby, canActivate: [activeGameGuard, startedGameGuard], data: { breadcrumb: ['Parties', 'Lobby'] } },
            { path: 'pilot/play', component: Play, canActivate: [activeGameGuard], data: { breadcrumb: ['Parties', 'Pilotage'] } },
            // Résultats d'une partie terminée, relus du hub (US-ANG-006 CA-4, US-ANG-008 CA-41 et CA-43) : sans garde, rien n'est lu en mémoire, un rechargement les rouvre.
            { path: 'games/:id/results', component: GameResults, data: { breadcrumb: ['Parties', 'Résultats finaux'] } },
            // Résultats finaux (US-ANG-008 CA-6, CA-22, CA-44, CA-47) : seulement pour une partie terminée par `game_completed` ; sinon retour au dashboard (décision #173).
            { path: 'pilot/results', component: GameResults, canActivate: [completedGameGuard], data: { breadcrumb: ['Parties', 'Résultats finaux'] } },
            // Ajouter un buzzer par Bluetooth (US-ANG-012) : sans garde de partie, un buzzer visible en Bluetooth n'a pas de hub (CA-2).
            { path: 'buzzers/add', component: BuzzerAdd, data: { breadcrumb: ['Buzzers', 'Ajouter'] } },
            // Groupe Contenu (décision #101) : `noActiveGameGuard` est joué à chaque navigation vers un enfant de `content`, d'une page de contenu à une autre aussi (CA-22, décisions #117 et #118) ; `authGuard` reste sur `Shell`.
            {
                path: 'content',
                canActivateChild: [noActiveGameGuard],
                children: [
                    { path: 'themes', component: ThemeList, data: { breadcrumb: ['Thèmes'] } },
                    { path: 'questions', component: QuestionList, data: { breadcrumb: ['Questions'] } },
                    // Les formulaires de question et de quiz ne se quittent pas sans confirmation quand leur saisie serait perdue (US-ANG-003 CA-61, US-ANG-011 CA-30).
                    { path: 'questions/new', component: QuestionForm, canDeactivate: [unsavedChangesGuard], data: { breadcrumb: ['Questions', 'Nouvelle question'] } },
                    { path: 'questions/:id', component: QuestionForm, canDeactivate: [unsavedChangesGuard], data: { breadcrumb: ['Questions', 'Modifier la question'] } },
                    { path: 'quizzes', component: QuizList, data: { breadcrumb: ['Quiz'] } },
                    { path: 'quizzes/new', component: QuizForm, canDeactivate: [unsavedChangesGuard], data: { breadcrumb: ['Quiz', 'Nouveau quiz'] } },
                    { path: 'quizzes/:id', component: QuizForm, canDeactivate: [unsavedChangesGuard], data: { breadcrumb: ['Quiz', 'Modifier le quiz'] } },
                    { path: 'sounds', component: SoundList, data: { breadcrumb: ['Jingles'] } }
                ]
            }
        ]
    },
    { path: 'playground', component: Playground },
    { path: 'error', component: ErrorPage, canActivate: [errorPageGuard] }
];
