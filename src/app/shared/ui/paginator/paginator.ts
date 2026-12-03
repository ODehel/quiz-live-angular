import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
    selector: 'app-paginator',
    templateUrl: './paginator.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Paginator {
    readonly page = input.required<number>();
    readonly totalPages = input.required<number>();
}
