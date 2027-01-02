import { ApplicationConfig, provideBrowserGlobalErrorListeners, importProvidersFrom, provideAppInitializer, provideEnvironmentInitializer, effect, inject } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { CircleAlert, CirclePlay, LogOut, LucideAngularModule, Play, Trash2, TriangleAlert, X, Check, ArrowLeft, WifiOff, ServerCrash, MapPinOff, OctagonAlert, Zap, ShieldX, House, AppWindow, FolderTree, Plus, RefreshCw, List, Clock, Image, Music, Pencil, Eye, LayoutDashboard, CircleHelp, BookOpen, Music2, Trophy, Lock, PlusCircle, Gamepad2, Timer, TimerOff, Pause, CheckCircle, Hourglass, Users, ArrowRight, BarChart3, ChevronRight, DoorOpen, CircleX, Info, CheckCircle2, AlertCircle, XCircle, ShieldCheck, Armchair, CircleDot, Volume2, Drum, Move, GripVertical, Bluetooth, BluetoothOff, KeyRound, Wifi, SlidersHorizontal, Search, Layers, FileText, SquareCheckBig, Radio, RotateCcw, UserRound } from 'lucide-angular';
import { routes } from './app.routes';
import { authInterceptor } from './core/authentication/auth.interceptor';
import { AuthService } from './core/authentication/auth.service';
import { ErrorService } from './core/error/error.service';
import { SERVER_ADDRESS, WEB_SOCKET_CONSTRUCTOR } from './core/websocket/websocket.providers';
import { GameStateService } from './core/game-state/game-state.service';
import { ErrorCause, WebSocketService } from './core/websocket/websocket.service';
import { GameService } from './core/games/game.service';
import { APP_VERSION } from './core/layout/app-version';
import { environment } from '../environments/environment';
import { version } from '../../package.json';

// Une partie en attente est reprise par le lobby (US-ANG-001 CA-18). Tout autre cas, échec de la lecture ou délai dépassé compris, laisse l'état initial.
async function resumePendingGame(games: GameService, gameState: GameStateService): Promise<void> {
  const game = await games.getLatest().catch(() => null);
  if (game?.status === 'PENDING') {
    gameState.initFromGame(game);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    importProvidersFrom(LucideAngularModule.pick({
      X, TriangleAlert, CircleAlert, CirclePlay, Play, Trash2, LogOut, Check, ArrowLeft, WifiOff, ServerCrash, MapPinOff, OctagonAlert,
      Zap, ShieldX, House, AppWindow, FolderTree, Plus, RefreshCw, List, Clock, Image, Music, Pencil, Eye,
      LayoutDashboard, CircleHelp, BookOpen, Music2, Trophy, Lock, PlusCircle, Gamepad2, Timer, TimerOff, Pause, CheckCircle, Hourglass, Users, ArrowRight, BarChart3,
      ChevronRight, DoorOpen, CircleX, Info, CheckCircle2, AlertCircle, XCircle, ShieldCheck, Armchair, CircleDot, Volume2, Drum, Move, GripVertical,
      Bluetooth, BluetoothOff, KeyRound, Wifi, SlidersHorizontal, Search, Layers, FileText, SquareCheckBig, Radio, RotateCcw, UserRound
    })),
    provideEnvironmentInitializer(() => {
      const errorService = inject(ErrorService);
      const router = inject(Router);
      effect(() => {
        if (errorService.currentError()) {
          router.navigate(['/error']);
        }
      });
    }),
    {
      provide: WebSocketService,
      useFactory: () => {
        const errorService = inject(ErrorService);
        const errorByCause: Record<ErrorCause, () => void> = {
          'connection-lost': () => errorService.connectionLost(),
          'session-replaced': () => errorService.sessionReplaced(),
          'invalid-token': () => errorService.invalidCredentials()
        };
        return new WebSocketService(
          inject(WEB_SOCKET_CONSTRUCTOR),
          environment.wsUrl,
          inject(AuthService),
          {
            goToError: cause => errorByCause[cause]()
          }
        );
      }
    },
    { provide: SERVER_ADDRESS, useValue: environment.hubAddress },
    { provide: APP_VERSION, useValue: version },
    { provide: GameStateService, useFactory: () => new GameStateService(inject(WebSocketService)) },
    provideAppInitializer(async () => {
      const authService = inject(AuthService);
      const webSocketService = inject(WebSocketService);
      const gameState = inject(GameStateService);
      const games = inject(GameService);
      await authService.initialize();
      if (authService.isReady()) {
        webSocketService.connect();
        await resumePendingGame(games, gameState);
      }
    })
  ]
};
