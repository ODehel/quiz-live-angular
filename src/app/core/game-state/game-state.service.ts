import { computed, signal } from '@angular/core';
import { AsyncSubject, firstValueFrom, map, Observable, race, Subject, timer } from 'rxjs';
import { messageType } from '../websocket/message-type';
import { AnnouncedMedia, OutboundMessage } from '../websocket/websocket.service';

export type GameStatus =
    | 'PENDING'
    | 'OPEN'
    | 'QUESTION_TITLE'
    | 'QUESTION_OPEN'
    | 'QUESTION_BUZZED'
    | 'QUESTION_CLOSED'
    | 'COMPLETED'
    | 'IN_ERROR';

interface ParticipantState {
    order: number;
    name: string;
    cumulative_score: number;
    buzzer_username?: string | null;
    // Le rang du dernier `question_result_summary` ; absent avant la première correction (US-ANG-008 CA-79).
    rank?: number;
    // Les places gagnées depuis la correction précédente (rang d'avant moins rang), 0 à la première (CA-84).
    move?: number;
}

export interface GameState {
    phase: Phase;
    gameId: string | null;
    status: GameStatus | null;
    questionIndex: number | null;
    quizId: string | null;
    participants: ParticipantState[];
    startedAt: string | null;
    timeLimit: number | null;
    questionType: 'MCQ' | 'SPEED' | null;
    questionTitle: string | null;
    choices: string[];
    playerAnswers: PlayerAnswer[];
    allAnswered: boolean;
    timerEnded: boolean;
    lastSummaryMcq: McqSummary | null;
    nextQuestionRequested: boolean;
    currentBuzzer: Buzzer | null;
    remainingSeconds: number | null;
    lastSummarySpeed: SpeedSummary | null;
    // Les participants dont le buzzer a été invalidé sur la question SPEED ouverte, dans l'ordre : ils ne peuvent plus buzzer.
    invalidatedOrders: number[];
    // Le classement final de `game_completed` : tous les participants, sans `participant_order` ; `null` tant que la partie n'est pas finie (décision #136).
    finalRanking: RankingEntry[] | null;
    // Le détail de chaque question jouée, des `question_result_summary` reçus : en mémoire seulement, trié par `questionIndex` (US-ANG-008 CA-45, décision #256).
    questionDetails: QuestionDetail[];
    // La prochaine question du sync `OPEN` qui a repris la partie (« Voir », décision #306) ; `null` pour une partie qui n'a pas été reprise.
    resumedAt: number | null;
    // Le classement de droite (US-ANG-008 CA-83, CA-84) : le dernier reçu du hub ; `null` tant qu'aucune correction n'en a donné.
    standing: Standing | null;
    // Le nombre d'`intermediate_ranking` reçus pendant la partie : le classement de droite clignote à chacun (CA-85).
    rankingBroadcasts: number;
    // Les médias de la question à venir que le hub a confirmés aux buzzers (US-ANG-008 CA-87) ; oubliés quand une question commence.
    announcedMedia: AnnouncedMedia[];
}

// Un classement du hub et la question après laquelle il vaut (« après la question N », CA-83).
interface Standing {
    entries: IntermediateRankingEntry[];
    afterQuestion: number;
}

type QuestionDetail = { questionIndex: number; title: string } & DetailOfSummary;

type DetailOfSummary = { type: 'MCQ'; results: McqResult[] } | { type: 'SPEED'; winner: SpeedWinner | null };

// Le participant dont le buzzer tient la question SPEED.
interface Buzzer {
    order: number;
    name: string;
}

// Le buzzeur, tel que le disent `buzz_locked` et le `buzz_holder` d'un sync.
interface BuzzHolder {
    participant_order: number;
    participant_name: string;
}

export interface PlayerAnswer {
    participant_order: number;
    participant_name: string;
    answer: string;
    time_ms: number;
}

interface McqResult {
    participant_order: number;
    participant_name: string;
    answer: string | null;
    time_ms: number;
    correct: boolean;
    points_earned: number;
    cumulative_score: number;
}

export interface McqSummary {
    correct_answer: string | null;
    results: McqResult[];
}

// Du gagnant d'une SPEED, ce que l'écran lit ; `null` quand personne n'a gagné.
interface SpeedWinner {
    participant_order: number;
    participant_name: string;
    points_earned: number;
}

interface SpeedSummary {
    winner: SpeedWinner | null;
}

interface QuestionOpening {
    question_index: number;
    title: string;
    time_limit: number;
}

interface RankingEntry {
    rank: number;
    participant_name: string;
    cumulative_score: number;
    total_time_ms: number;
}

// Une ligne d'`intermediate_ranking` : seul ce message porte l'ordre du participant (hub US-014 CA-3, décision hub #186), qui donne la couleur de son buzzer (CA-70).
export interface IntermediateRankingEntry extends RankingEntry {
    participant_order?: number;
}

// Une question lue du quiz, de quoi remplacer ce que le sync d'une partie rechargée ne porte pas.
export interface ReadQuestion {
    questionIndex: number;
    type: 'MCQ' | 'SPEED';
    title: string;
    choices: string[];
    timeLimit: number;
}

export interface CreatedGame {
    id: string;
    quizId: string;
    participants: { order: number; name: string }[];
}

export interface StartedGame {
    participants: { order: number; buzzer_username: string | null }[];
}

export type Phase = 'setup' | 'lobby' | 'playing' | 'results' | 'error';

export interface HubChannel {
    readonly messages$: Observable<string>;
    send(message: OutboundMessage): void;
}

// Tout ce qui tient à une question : une nouvelle question l'oublie.
const NO_QUESTION = {
    timeLimit: null,
    questionType: null,
    questionTitle: null,
    choices: [],
    playerAnswers: [],
    allAnswered: false,
    timerEnded: false,
    lastSummaryMcq: null,
    nextQuestionRequested: false,
    currentBuzzer: null,
    remainingSeconds: null,
    invalidatedOrders: [],
    lastSummarySpeed: null,
    announcedMedia: [],
} satisfies Partial<GameState>;

const INITIAL_STATE: GameState = {
    ...NO_QUESTION,
    phase: 'setup',
    gameId: null,
    status: null,
    questionIndex: null,
    quizId: null,
    participants: [],
    startedAt: null,
    finalRanking: null,
    questionDetails: [],
    resumedAt: null,
    standing: null,
    rankingBroadcasts: 0,
};

export class GameStateService {
    readonly state = signal<GameState>(INITIAL_STATE);
    readonly status = computed(() => this.state().status);
    readonly isActive = computed(() => {
        const status = this.status();
        return status !== null && isActiveStatus(status);
    });
    readonly isPiloting = computed(() => {
        const status = this.status();
        return status !== null && isInProgressStatus(status);
    });
    readonly canCorrect = computed(() => this.status() === 'QUESTION_OPEN' && (this.state().allAnswered || this.state().timerEnded));
    private readonly hubErrors = new Subject<string>();
    // Le code de chaque `error` du hub : l'écran en tire un toast et réactive son bouton (décision #139).
    readonly hubErrors$ = this.hubErrors.asObservable();
    private readonly abandoned = new Subject<void>();
    // Émis quand le hub annonce abandonnée la partie pilotée (`game_abandoned`, US-ANG-008 CA-91) : l'écran en tire un toast et la sortie.
    readonly abandoned$ = this.abandoned.asObservable();
    private readonly buzzers = signal<string[]>([]);
    readonly connectedBuzzers = this.buzzers.asReadonly();
    // Les joueurs que le hub attend : un buzzer assigné au démarrage et connecté maintenant (décision #140).
    readonly connectedParticipants = computed(() =>
        this.state().participants.filter(({ buzzer_username }) => buzzer_username != null && this.buzzers().includes(buzzer_username)),
    );
    private readonly firstSync = new AsyncSubject<void>();
    // Le premier `game_state_sync` reçu, quel qu'il soit : un fait de la connexion, pas de la partie, que `reset()` n'efface pas (décision #195).
    readonly firstSync$ = this.firstSync.asObservable();
    // Chaque `game_state_sync` reçu, pour la reprise qui attend la réponse à sa demande (décision #306).
    private readonly syncs = new Subject<Record<string, unknown>>();
    private readonly known = signal(false);
    readonly buzzersKnown = this.known.asReadonly();

    // Un message de plus se traite en ajoutant une entrée ici : le type du message est la clé, rien d'autre ne change.
    private readonly handlers = new Map<unknown, (data: string) => void>([
        ['auth_success', () => this.requestSync()],
        ['game_state_sync', data => this.onSync(data)],
        ['buzzer_connected', data => this.onBuzzerEvent(data, username => this.addBuzzer(username))],
        ['buzzer_disconnected', data => this.onBuzzerEvent(data, username => this.removeBuzzer(username))],
        ['question_title', this.inGame(data => this.when(data, isQuestionTitle, message => this.openTitle(message)))],
        ['question_open', this.inGame(data => this.when(data, isQuestionOpen, message => this.openSpeed(message)))],
        ['buzz_locked', this.inGame(data => this.when(data, isBuzzHolder, message => this.lockOn(message)))],
        ['buzz_unlocked', this.inGame(data => this.when(data, hasTimeLeft, message => this.reopen(message)))],
        ['timer_tick', this.inGame(data => this.when(data, hasTimeLeft, message => this.resynchronize(message)))],
        ['question_choices', this.inGame(data => this.when(data, isQuestionChoices, message => this.openChoices(message)))],
        ['player_answered', this.inGame(data => this.when(data, isPlayerAnswer, message => this.recordAnswer(message)))],
        ['all_answered', this.inGame(() => this.state.update(state => ({ ...state, allAnswered: true })))],
        ['timer_end', this.inGame(() => this.state.update(state => ({ ...state, timerEnded: true })))],
        ['question_result_summary', this.inGame(data => this.onResultSummary(data))],
        ['game_completed', this.inGame(data => this.when(data, hasRanking, message => this.complete(message)))],
        ['intermediate_ranking', this.inGame(data => this.when(data, hasIntermediateRanking, message => this.broadcastRanking(message)))],
        ['question_media', this.inGame(data => this.when(data, isQuestionMedia, message => this.recordMedia(message)))],
        ['game_abandoned', this.inGame(data => this.when(data, isGameAbandoned, message => this.onAbandoned(message)))],
        ['error', data => this.when(data, isHubError, message => this.onHubError(message))],
    ]);

    // Une partie en erreur ne bouge plus : un message que le hub a émis avant `INTERNAL_ERROR` peut arriver après lui, il est ignoré (IN_ERROR est terminal, US-ANG-010 CA-24).
    private inGame(handler: (data: string) => void): (data: string) => void {
        return data => {
            if (this.status() !== 'IN_ERROR') handler(data);
        };
    }

    constructor(private readonly hub: HubChannel, private readonly now: () => number = Date.now) {
        hub.messages$.subscribe(data => this.handlers.get(messageType(data))?.(data));
    }

    // Un message dont un champ est mal typé est ignoré, comme un `game_state_sync` incomplet : le hub n'en envoie pas, et l'état ne se corrompt pas.
    private when<Message>(data: string, isValid: (message: unknown) => message is Message, apply: (message: Message) => void): void {
        const message: unknown = JSON.parse(data);
        if (isValid(message)) apply(message);
    }

    private onResultSummary(data: string): void {
        const message: unknown = JSON.parse(data);
        this.state.update(state => withCorrection(state, message));
    }

    private onBuzzerEvent(data: string, apply: (username: string) => void): void {
        const username = usernameOf(data);
        if (username !== undefined) apply(username);
    }

    private onSync(data: string): void {
        this.firstSync.next();
        this.firstSync.complete();
        const sync = JSON.parse(data);
        this.dispatch(sync);
        this.syncs.next(sync);
    }

    private dispatch(sync: Record<string, unknown>): void {
        if (!GAME_FIELDS.some(field => Object.hasOwn(sync, field))) {
            this.replaceBuzzers(sync['connected_buzzers']);
            this.forgetPilotedGame();
            return;
        }
        if (!isFullSync(sync)) return;
        if (this.isGone(sync)) {
            this.replaceBuzzers(sync.connected_buzzers);
            this.forgetPilotedGame();
            return;
        }
        if (this.isPilotedGame(sync)) {
            this.resync(sync);
            this.replaceBuzzers(sync.connected_buzzers);
            return;
        }
        if (this.findsAgain(sync)) {
            this.resume(sync);
            this.replaceBuzzers(sync.connected_buzzers);
            return;
        }
        if (this.ignoresGameOf(sync)) {
            this.replaceBuzzers(sync.connected_buzzers);
            return;
        }
        this.state.update(state => ({
            ...state,
            gameId: sync.game_id,
            status: sync.status,
            questionIndex: sync.question_index,
            quizId: sync.quiz_id,
            participants: sync.participants,
            startedAt: sync.started_at ?? null,
            timeLimit: sync.time_limit ?? null,
            ...(sync.status === 'COMPLETED' && { finalRanking: sync['ranking'] as RankingEntry[], nextQuestionRequested: false }),
        }));
        this.replaceBuzzers(sync.connected_buzzers);
    }

    // Le hub redécrit la partie que le maître pilote déjà (reconnexion, #338) : ce que le sync porte corrige l'écran, ce qu'il ne porte pas (type, titre, choix) reste tel quel.
    private isPilotedGame(sync: FullSync): boolean {
        return this.isActive() && isActiveStatus(sync.status) && sync.game_id === this.state().gameId;
    }

    // Une partie démarrée que la mémoire ne suit pas encore est reprise du sync : rien en mémoire après un rechargement de la page (décision #346, qui rouvre #182 et #191), ou
    // le lobby de cette partie, dont la réponse de `/start` est perdue ou en retard (US-ANG-007 CA-24, décision #351, qui rouvre #195).
    private findsAgain(sync: FullSync): boolean {
        const { status, gameId } = this.state();
        return isActiveStatus(sync.status) && (status === null || (status === 'PENDING' && gameId === sync.game_id));
    }

    // Si le hub a changé de question pendant la coupure, celle de l'écran est oubliée : l'écran relit la bonne, comme après un rechargement (décision #350).
    private resync(sync: FullSync): void {
        this.state.update(state => ({
            ...this.follow(sync, { ...state, ...(!showsQuestionOf(state, sync) && NO_QUESTION) }),
            nextQuestionRequested: false,
        }));
    }

    // Ce qu'un sync dit d'une partie en cours, à la reprise comme à la resynchronisation : où elle en est, le temps restant, l'avancement de la question.
    private follow(sync: FullSync, state: GameState): GameState {
        const remaining = this.remainingSecondsOf(sync);
        return withProgressOf(sync, {
            ...state,
            status: sync.status,
            questionIndex: questionIndexOf(sync),
            participants: withRanksOf(state.participants, sync.participants),
            startedAt: sync.started_at ?? state.startedAt,
            timeLimit: sync.time_limit ?? state.timeLimit,
            ...(remaining !== null && { remainingSeconds: remaining, timerEnded: sync.status === 'QUESTION_OPEN' && remaining === 0 }),
        });
    }

    // Une autre partie active n'est jamais reprise (#182, #191) ; une partie terminee d'une autre partie n'ecrase pas la partie pilotee (#195).
    private ignoresGameOf(sync: FullSync): boolean {
        return isActiveStatus(sync.status) || (sync.status === 'COMPLETED' && this.isPiloting() && sync.game_id !== this.state().gameId);
    }

    private openTitle(message: QuestionOpening): void {
        this.beginQuestion('QUESTION_TITLE', 'MCQ', message);
    }

    private openSpeed(message: QuestionOpening): void {
        this.beginQuestion('QUESTION_OPEN', 'SPEED', message);
    }

    // Une nouvelle question oublie tout ce que la précédente a laissé.
    private beginQuestion(status: GameStatus, questionType: 'MCQ' | 'SPEED', message: QuestionOpening): void {
        this.state.update(state => ({
            ...state,
            ...NO_QUESTION,
            status,
            questionIndex: message.question_index,
            questionType,
            questionTitle: message.title,
            timeLimit: message.time_limit,
        }));
    }

    private lockOn(message: BuzzHolder): void {
        this.state.update(state => ({
            ...state,
            status: 'QUESTION_BUZZED',
            currentBuzzer: buzzerOf(message),
        }));
    }

    private reopen(message: { remaining_seconds: number }): void {
        this.state.update(state => ({
            ...state,
            status: 'QUESTION_OPEN',
            invalidatedOrders: state.currentBuzzer === null ? state.invalidatedOrders : [...state.invalidatedOrders, state.currentBuzzer.order],
            currentBuzzer: null,
            remainingSeconds: message.remaining_seconds,
        }));
    }

    // Le hub corrige la dérive du chrono toutes les 5 s (CA-11). Seule une question ouverte se recale : au buzz et à la clôture, la valeur est figée (CA-56).
    // Un tick qui suit `timer_end` ne relance rien : le temps est écoulé, le chrono reste à zéro (décision #141).
    private resynchronize(message: { remaining_seconds: number }): void {
        this.state.update(state => (state.status === 'QUESTION_OPEN' && !state.timerEnded ? { ...state, remainingSeconds: message.remaining_seconds } : state));
    }

    private openChoices(message: { choices: string[] }): void {
        this.state.update(state => ({ ...state, status: 'QUESTION_OPEN', choices: message.choices }));
    }

    private recordAnswer(message: PlayerAnswer): void {
        this.state.update(state => ({ ...state, playerAnswers: [...state.playerAnswers, message] }));
    }

    private complete(message: { ranking: RankingEntry[] }): void {
        this.state.update(state => ({ ...state, status: 'COMPLETED', finalRanking: message.ranking, nextQuestionRequested: false }));
    }

    // Le classement diffusé aux buzzers remplace le classement de droite, sans changer les évolutions (CA-85, décision #312 D).
    private broadcastRanking(message: { ranking: IntermediateRankingEntry[] }): void {
        this.state.update(state => ({
            ...state,
            standing: standingOf(state, message.ranking),
            rankingBroadcasts: state.rankingBroadcasts + 1,
        }));
    }

    // Un média renvoyé reste noté une seule fois.
    private recordMedia({ media }: { media: AnnouncedMedia }): void {
        this.state.update(state => (state.announcedMedia.includes(media) ? state : { ...state, announcedMedia: [...state.announcedMedia, media] }));
    }

    // Le hub annonce la suppression d'une partie démarrée (hub US-010 CA-70) : seule la partie pilotée compte, une autre ou aucune est ignorée.
    private onAbandoned({ game_id }: { game_id: string }): void {
        if (game_id === this.state().gameId) this.forgetPilotedGame();
    }

    // Le hub ne rejoue pas `game_abandoned` à une socket revenue d'une coupure (hub CA-70) : il décrit ce qu'il a, et la partie pilotée n'y est plus (US-ANG-008 CA-94). Un hub qui n'a aucune partie
    // n'envoie aucun champ de partie ; sinon il décrit sa partie active, ou à défaut la dernière. Une partie de le hub qui n'est pas la pilotée dit donc que celle-ci n'existe plus.
    private isGone(sync: FullSync): boolean {
        return this.isActive() && (sync.status === 'COMPLETED' || sync.status === 'IN_ERROR') && sync.game_id !== this.state().gameId;
    }

    // La partie démarrée que ce maître pilote n'existe plus au hub : l'état s'efface et l'écran le dit (CA-91) ; rien si aucune partie démarrée n'est pilotée.
    private forgetPilotedGame(): void {
        if (!this.isActive()) return;
        this.reset();
        this.abandoned.next();
    }

    private onHubError(message: { code: string }): void {
        if (message.code === 'INVALID_STATE' && this.state().nextQuestionRequested) {
            this.state.update(state => ({ ...state, status: 'QUESTION_CLOSED', nextQuestionRequested: false }));
        }
        // Le hub a rejoué trois fois une sauvegarde puis mis la partie en `IN_ERROR` (US-011 CA-36) : il ne l'envoie qu'à l'admin, sans sync (US-019 CA-15).
        if (message.code === 'INTERNAL_ERROR' && this.isActive()) {
            this.state.update(state => ({ ...state, status: 'IN_ERROR', nextQuestionRequested: false }));
        }
        this.hubErrors.next(message.code);
    }

    private addBuzzer(username: string): void {
        this.buzzers.update(list => (list.includes(username) ? list : [...list, username]));
    }

    private removeBuzzer(username: string): void {
        this.buzzers.update(list =>
            list.includes(username) ? list.filter(listed => listed !== username) : list,
        );
    }

    private replaceBuzzers(usernames: unknown): void {
        if (!isStringList(usernames)) return;
        this.known.set(true);
        const unique = [...new Set(usernames)];
        this.buzzers.update(list => (sameList(list, unique) ? list : unique));
    }

    requestSync(): void {
        this.hub.send({ type: 'request_game_state' });
    }

    // « Voir » une partie ouverte (US-ANG-006 CA-6, décision #306) : vrai quand la partie est reprise.
    async resumeOpenGame(gameId: string): Promise<boolean> {
        const answer = firstValueFrom(race(this.syncs, timer(SYNC_TIMEOUT_MS).pipe(map(() => null))));
        this.requestSync();
        const sync = await answer;
        if (sync === null || !isFullSync(sync) || sync.game_id !== gameId || sync.status !== 'OPEN') return false;
        this.resume(sync);
        this.replaceBuzzers(sync.connected_buzzers);
        return true;
    }

    // Le sync d'une partie rechargée ne dit pas la question en cours : l'écran la relit du quiz et la pose ici (décision #346). Ce que le hub a annoncé depuis le rechargement,
    // une autre question ou le temps du hub l'emportent sur la lecture.
    describeQuestion(question: ReadQuestion): void {
        this.state.update(state => {
            if (!isQuestionInPlay(state.status) || state.questionType !== null || state.questionIndex !== question.questionIndex) return state;
            const choicesShown = question.type === 'MCQ' && (state.status === 'QUESTION_OPEN' || state.status === 'QUESTION_CLOSED');
            return withDetail({
                ...state,
                questionType: question.type,
                questionTitle: question.title,
                timeLimit: state.timeLimit ?? question.timeLimit,
                choices: choicesShown ? question.choices : [],
            });
        });
    }

    // Rien de la partie d'avant ne survit : la partie reprise n'a que ce que porte le sync. Il ne dit ni le type, ni le titre, ni les propositions de la question en cours : `describeQuestion` les pose.
    private resume(sync: FullSync): void {
        this.state.set(this.follow(sync, { ...INITIAL_STATE, gameId: sync.game_id, quizId: sync.quiz_id, resumedAt: sync.question_index }));
    }

    // Les secondes que le hub donne (le chrono d'une SPEED s'arrête au buzz), sinon celles qui restent depuis l'ouverture de la question, arrondies au supérieur comme le hub.
    private remainingSecondsOf(sync: FullSync): number | null {
        if (typeof sync.remaining_seconds === 'number') return sync.remaining_seconds;
        if (sync.started_at === undefined || sync.time_limit === undefined) return null;
        const elapsed = (this.now() - Date.parse(sync.started_at)) / 1000;
        return Number.isNaN(elapsed) ? null : Math.max(0, Math.ceil(sync.time_limit - elapsed));
    }

    initFromGame(game: CreatedGame): void {
        this.state.update(state => ({
            ...state,
            gameId: game.id,
            quizId: game.quizId,
            status: 'PENDING',
            questionIndex: null,
            participants: game.participants.map(({ order, name }) => ({ order, name, cumulative_score: 0 })),
            startedAt: null,
            timeLimit: null,
            finalRanking: null,
            questionDetails: [],
            resumedAt: null,
            standing: null,
            rankingBroadcasts: 0,
            announcedMedia: [],
        }));
    }

    // Un `game_state_sync` a pu démarrer la partie avant cette réponse : elle ne la ramène pas à `OPEN` (US-ANG-007 CA-24).
    applyStart(game: StartedGame): void {
        if (this.status() !== 'PENDING') return;
        this.state.update(state => ({
            ...state,
            status: 'OPEN',
            participants: state.participants.map(participant => ({
                ...participant,
                buzzer_username: game.participants.find(started => started.order === participant.order)?.buzzer_username ?? null,
            })),
        }));
    }

    // Le hub n'émet aucun message à un renommage (sa décision #224) : le lobby le reporte lui-même après le `200`.
    renameParticipant(order: number, name: string): void {
        this.state.update(state => ({
            ...state,
            participants: state.participants.map(participant => (participant.order === order ? { ...participant, name } : participant)),
        }));
    }

    beginNextQuestion(): void {
        this.state.update(state => ({ ...state, status: 'OPEN', nextQuestionRequested: true }));
    }

    reset(): void {
        this.state.set(INITIAL_STATE);
    }

    transitionTo(phase: Phase): void {
        this.state.update(state => ({ ...state, phase }));
    }
}

// Délai d'attente d'un `game_state_sync`, comme `POST /token` (`auth.service.ts`) : premier sync du guard des résultats (#192), réponse d'une reprise (#306).
export const SYNC_TIMEOUT_MS = 10_000;

const GAME_FIELDS = [
    'game_id',
    'status',
    'question_index',
    'quiz_id',
    'participants',
    'started_at',
    'time_limit',
];

const ACTIVE_STATUSES: readonly GameStatus[] = ['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'];

// En `OPEN`, le hub tient la prochaine question à déclencher ; l'état tient la dernière jouée, `null` avant la première (décision #306 (a)). En question, c'est la question en cours.
function questionIndexOf(sync: FullSync): number | null {
    if (sync.status !== 'OPEN') return sync.question_index;
    return sync.question_index === 0 ? null : sync.question_index - 1;
}

// L'écran montre-t-il déjà la question du hub ? Non si l'index diffère, ni si les propositions d'un MCQ ont été montrées pendant la coupure. Hors question, rien n'est à relire.
function showsQuestionOf({ questionIndex, questionType, choices }: GameState, sync: FullSync): boolean {
    if (!isQuestionInPlay(sync.status)) return true;
    const missesChoices = questionType === 'MCQ' && sync.status !== 'QUESTION_TITLE' && choices.length === 0;
    return questionIndex === sync.question_index && !missesChoices;
}

function isQuestionInPlay(status: GameStatus | null): boolean {
    return status !== null && status !== 'OPEN' && isActiveStatus(status);
}

// Une partie démarrée et non finie. Lue aussi par la ligne mise en valeur du widget « Dernières parties » (US-ANG-002 CA-13).
export function isActiveStatus(status: GameStatus): boolean {
    return ACTIVE_STATUSES.includes(status);
}

// Une partie en cours : en attente ou active. Règle unique de `isPiloting` et du bouton « Supprimer » de la liste.
export function isInProgressStatus(status: GameStatus): boolean {
    return status === 'PENDING' || isActiveStatus(status);
}

const GAME_STATUSES: readonly unknown[] = [
    'PENDING',
    'OPEN',
    'QUESTION_TITLE',
    'QUESTION_OPEN',
    'QUESTION_BUZZED',
    'QUESTION_CLOSED',
    'COMPLETED',
    'IN_ERROR',
] satisfies GameStatus[];

interface FullSync {
    game_id: string;
    status: GameStatus;
    question_index: number;
    quiz_id: string;
    participants: ParticipantState[];
    connected_buzzers: string[];
    started_at?: string;
    time_limit?: number;
    // Les secondes restantes de la question ouverte : lues seulement quand c'est un nombre, un autre type n'invalide pas le sync (décision #191 point 3).
    remaining_seconds?: unknown;
    // L'avancement de la question (hub US-019 CA-55 à CA-57), lu de même : voir `withProgressOf`.
    player_answers?: unknown;
    all_answered?: unknown;
    buzz_holder?: unknown;
    invalidated_orders?: unknown;
    question_result_summary?: unknown;
}

function isFullSync(sync: Record<string, unknown>): sync is Record<string, unknown> & FullSync {
    return hasGameFields(sync) && isStringList(sync['connected_buzzers']) && hasOptionalTimes(sync) && hasRankingWhenCompleted(sync);
}

function hasGameFields(sync: Record<string, unknown>): boolean {
    return (
        typeof sync['game_id'] === 'string' &&
        GAME_STATUSES.includes(sync['status']) &&
        typeof sync['question_index'] === 'number' &&
        typeof sync['quiz_id'] === 'string' &&
        isParticipantList(sync['participants'])
    );
}

function hasOptionalTimes(sync: Record<string, unknown>): boolean {
    return isOptional(sync['started_at'], 'string') && isOptional(sync['time_limit'], 'number');
}

// Seul un sync COMPLETED porte un classement (hub #161) : ailleurs `ranking` n'est pas lu.
function hasRankingWhenCompleted(sync: Record<string, unknown>): boolean {
    return sync['status'] !== 'COMPLETED' || isListOf(sync['ranking'], isRankingEntry);
}

function isOptional(value: unknown, type: 'string' | 'number'): boolean {
    return value === undefined || typeof value === type;
}

function isParticipantList(value: unknown): value is ParticipantState[] {
    return (
        Array.isArray(value) &&
        value.every(
            item =>
                typeof item === 'object' &&
                item !== null &&
                typeof item.order === 'number' &&
                typeof item.name === 'string' &&
                typeof item.cumulative_score === 'number',
        )
    );
}

function usernameOf(data: string): string | undefined {
    const { username } = JSON.parse(data);
    return typeof username === 'string' ? username : undefined;
}

function isStringList(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function sameList(left: string[], right: string[]): boolean {
    return left.length === right.length && left.every((item, index) => item === right[index]);
}

function isQuestionTitle(message: unknown): message is QuestionOpening {
    return hasFieldsOf(message, { question_index: 'number', title: 'string', time_limit: 'number' });
}

// Le hub n'envoie pas `participant_order` dans le classement : les scores et les rangs se rapprochent par nom (jalon, 008 CA-20, CA-33 et CA-64).
function withScoresOf(ranking: RankingEntry[], participants: ParticipantState[]): ParticipantState[] {
    return participants.map(participant => {
        const entry = ranking.find(({ participant_name }) => participant_name === participant.name);
        const move = entry === undefined || participant.rank === undefined ? 0 : participant.rank - entry.rank;
        return { ...participant, cumulative_score: entry?.cumulative_score ?? participant.cumulative_score, rank: entry?.rank, move };
    });
}

// La correction d'une question, du message `question_result_summary` ou du sync (hub US-019 CA-57) : la question est close, les scores, les rangs et le classement suivent.
// Le hub envoie la même forme pour un MCQ (avec `results`) et pour une SPEED (avec `winner`) : les champs disent lequel c'est. Une autre forme est ignorée.
function withCorrection(state: GameState, summary: unknown): GameState {
    if (isMcqCorrection(summary)) return closed(state, summary.ranking, { lastSummaryMcq: { correct_answer: summary.correct_answer, results: summary.results } });
    if (isSpeedSummary(summary)) return closed(state, summary.ranking, { lastSummarySpeed: { winner: summary.winner && winnerOf(summary.winner) } });
    return state;
}

function winnerOf({ participant_order, participant_name, points_earned }: SpeedWinner): SpeedWinner {
    return { participant_order, participant_name, points_earned };
}

function closed(state: GameState, ranking: RankingEntry[], summary: Partial<Pick<GameState, 'lastSummaryMcq' | 'lastSummarySpeed'>>): GameState {
    return withDetail({
        ...state,
        ...summary,
        status: 'QUESTION_CLOSED',
        participants: withScoresOf(ranking, state.participants),
        standing: standingOf(state, ranking),
    });
}

// L'avancement de la question, que le hub ne dit qu'à l'administrateur (hub US-019 CA-55 à CA-57, décision #350). Un champ absent ou mal typé laisse l'état tel quel.
function withProgressOf(sync: FullSync, state: GameState): GameState {
    return withCorrection(
        {
            ...state,
            ...(isListOf(sync.player_answers, isPlayerAnswer) && { playerAnswers: sync.player_answers }),
            ...(typeof sync.all_answered === 'boolean' && { allAnswered: sync.all_answered }),
            ...(sync.buzz_holder === null && { currentBuzzer: null }),
            ...(isBuzzHolder(sync.buzz_holder) && { currentBuzzer: buzzerOf(sync.buzz_holder) }),
            ...(isListOf(sync.invalidated_orders, isNumber) && { invalidatedOrders: sync.invalidated_orders }),
        },
        isCorrected(state) ? undefined : sync.question_result_summary,
    );
}

// La correction déjà reçue n'est pas rejouée : les places gagnées (CA-84) se compteraient depuis elle-même.
function isCorrected({ lastSummaryMcq, lastSummarySpeed }: GameState): boolean {
    return lastSummaryMcq !== null || lastSummarySpeed !== null;
}

function buzzerOf({ participant_order, participant_name }: BuzzHolder): Buzzer {
    return { order: participant_order, name: participant_name };
}

// Le sync ne porte ni rang ni places gagnées : ceux de la dernière correction restent.
function withRanksOf(known: ParticipantState[], participants: ParticipantState[]): ParticipantState[] {
    return participants.map(participant => ({ ...known.find(({ order }) => order === participant.order), ...participant }));
}

// Le classement reçu vaut après la question de l'état, par son numéro (`questionIndex + 1`) ; le hub n'en envoie pas avant la première question.
function standingOf(state: GameState, entries: IntermediateRankingEntry[]): Standing {
    return { entries, afterQuestion: (state.questionIndex ?? 0) + 1 };
}

// Le résumé n'a pas de `question_index` : la question est celle de l'état, sans elle (index ou titre `null`) rien n'est ajouté (décision #257).
// Une entrée par question, la dernière reçue l'emporte, triées par index. Après un rechargement, le titre n'est connu qu'une fois la question relue (`describeQuestion`).
function withDetail(state: GameState): GameState {
    const { questionIndex, questionTitle } = state;
    const detail = detailOf(state);
    if (questionIndex === null || questionTitle === null || detail === null) return state;
    const entry: QuestionDetail = { questionIndex, title: questionTitle, ...detail };
    const others = state.questionDetails.filter(({ questionIndex }) => questionIndex !== entry.questionIndex);
    return { ...state, questionDetails: [...others, entry].sort((a, b) => a.questionIndex - b.questionIndex) };
}

function detailOf({ lastSummaryMcq, lastSummarySpeed }: GameState): DetailOfSummary | null {
    if (lastSummaryMcq !== null) return { type: 'MCQ', results: lastSummaryMcq.results };
    return lastSummarySpeed === null ? null : { type: 'SPEED', winner: lastSummarySpeed.winner };
}

function isQuestionOpen(message: unknown): message is QuestionOpening {
    return isRecord(message) && isQuestionTitle(message) && message['question_type'] === 'SPEED';
}

function isNumber(value: unknown): value is number {
    return typeof value === 'number';
}

function isBuzzHolder(message: unknown): message is BuzzHolder {
    return hasFieldsOf(message, { participant_order: 'number', participant_name: 'string' });
}

function hasTimeLeft(message: unknown): message is { remaining_seconds: number } {
    return hasFieldsOf(message, { remaining_seconds: 'number' });
}

function isQuestionChoices(message: unknown): message is { choices: string[] } {
    return isRecord(message) && isStringList(message['choices']);
}

function isGameAbandoned(message: unknown): message is { game_id: string } {
    return hasFieldsOf(message, { game_id: 'string' });
}

function isPlayerAnswer(message: unknown): message is PlayerAnswer {
    return hasFieldsOf(message, { participant_order: 'number', participant_name: 'string', answer: 'string', time_ms: 'number' });
}

// Le classement complet de `game_completed`.
function hasRanking(message: unknown): message is { ranking: RankingEntry[] } {
    return isRecord(message) && isListOf(message['ranking'], isRankingEntry);
}

// `participant_order` peut manquer (avatar neutre, CA-70) ; présent, il est un nombre, sinon le message est ignoré.
function hasIntermediateRanking(message: unknown): message is { ranking: IntermediateRankingEntry[] } {
    return isRecord(message) && isListOf(message['ranking'], isIntermediateRankingEntry);
}

function isIntermediateRankingEntry(value: unknown): value is IntermediateRankingEntry {
    return isRecord(value) && isRankingEntry(value) && (value['participant_order'] === undefined || typeof value['participant_order'] === 'number');
}

function isMcqCorrection(message: unknown): message is McqSummary & { ranking: RankingEntry[] } {
    return (
        isRecord(message) &&
        (typeof message['correct_answer'] === 'string' || message['correct_answer'] === null) &&
        isListOf(message['results'], isMcqResult) &&
        isListOf(message['ranking'], isRankingEntry)
    );
}

function isSpeedSummary(message: unknown): message is SpeedSummary & { ranking: RankingEntry[] } {
    return isRecord(message) && (message['winner'] === null || isSpeedWinner(message['winner'])) && isListOf(message['ranking'], isRankingEntry);
}

function isSpeedWinner(value: unknown): value is SpeedWinner {
    return hasFieldsOf(value, { participant_order: 'number', participant_name: 'string', points_earned: 'number' });
}

function isMcqResult(value: unknown): value is McqResult {
    return (
        hasFieldsOf(value, { participant_order: 'number', participant_name: 'string', time_ms: 'number', correct: 'boolean', points_earned: 'number', cumulative_score: 'number' }) &&
        (typeof value['answer'] === 'string' || value['answer'] === null)
    );
}

function isRankingEntry(value: unknown): value is RankingEntry {
    return hasFieldsOf(value, { rank: 'number', participant_name: 'string', cumulative_score: 'number', total_time_ms: 'number' });
}

function isListOf<Item>(value: unknown, isItem: (item: unknown) => item is Item): value is Item[] {
    return Array.isArray(value) && value.every(isItem);
}

function isQuestionMedia(message: unknown): message is { media: AnnouncedMedia } {
    return isRecord(message) && (message['media'] === 'image' || message['media'] === 'sound');
}

function isHubError(message: unknown): message is { code: string } {
    return hasFieldsOf(message, { code: 'string' });
}

// Un objet dont chacun des champs nommés a le type donné ; les autres champs ne sont pas regardés.
function hasFieldsOf(value: unknown, fields: Record<string, 'string' | 'number' | 'boolean'>): value is Record<string, unknown> {
    return isRecord(value) && Object.entries(fields).every(([name, type]) => typeof value[name] === type);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
