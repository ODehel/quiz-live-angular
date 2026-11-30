import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-chrono',
  template: '<span data-testid="chrono">{{ seconds() }} s</span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chrono {
  readonly seconds = input.required<number>();
}
