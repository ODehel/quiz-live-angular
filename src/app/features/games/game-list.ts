import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
    selector: 'app-game-list',
    templateUrl: './game-list.html',
    styleUrl: './game-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameList {
}
