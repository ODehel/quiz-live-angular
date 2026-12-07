import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-sound-panel',
  templateUrl: './sound-panel.html',
  styleUrl: './sound-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoundPanel {}
