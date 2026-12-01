import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PlayerList } from './player-list';

@Component({
  selector: 'app-play',
  imports: [PlayerList],
  templateUrl: './play.html',
  styleUrl: './play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Play {}
