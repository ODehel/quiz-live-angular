import { Subject } from 'rxjs';
import { OutboundMessage } from '../websocket/websocket.service';
import { GameStateService } from './game-state.service';

describe('GameStateService, resuming an open game (US-ANG-006 CA-6, decision #306)', () => {
    let incoming: Subject<string>;
    let sent: OutboundMessage[];
    let service: GameStateService;

    beforeEach(() => {
        incoming = new Subject<string>();
        sent = [];
        service = new GameStateService({ messages$: incoming, send: message => sent.push(message) });
    });

    it('asks the hub for the state of the game', () => {
        void service.resumeOpenGame('game-1');

        expect(sent).toEqual([{ type: 'request_game_state' }]);
    });
});
