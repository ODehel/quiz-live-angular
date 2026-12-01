import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
    selector: 'app-game-results',
    templateUrl: './game-results.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameResults {}
