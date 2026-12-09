import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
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
    private readonly sounds = inject(SoundService);
    private readonly page = signal(1);
    protected readonly loaded = signal<PagedResponse<Sound> | null>(null);

    constructor() {
        toObservable(this.page)
            .pipe(
                switchMap(page => this.sounds.getAll({ page, limit: PAGE_SIZE })),
                takeUntilDestroyed()
            )
            .subscribe(page => this.loaded.set(page));
    }

    protected onPageChange(page: number): void {
        this.page.set(page);
    }
}
