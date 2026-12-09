import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { PagedResponse } from '../quizzes/quiz.service';
import { Sound, SoundService } from './sound.service';

const PAGE_SIZE = 20;

@Component({
    selector: 'app-sound-list',
    templateUrl: './sound-list.html',
    styleUrl: './sound-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Paginator]
})
export class SoundList {
    protected readonly loaded = signal<PagedResponse<Sound> | null>(null);

    constructor() {
        inject(SoundService).getAll({ page: 1, limit: PAGE_SIZE })
            .pipe(takeUntilDestroyed())
            .subscribe(page => this.loaded.set(page));
    }
}
