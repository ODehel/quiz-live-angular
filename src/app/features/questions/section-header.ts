import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Tête d'une section du formulaire de question : `.section-header` de `quiz-buzzer-question-form.html` (icône, titre, étape).
// `titleId` relie une section à son titre quand un `aria-labelledby` le demande (les médias).
@Component({
    selector: 'app-section-header',
    templateUrl: './section-header.html',
    imports: [Icon],
    styleUrl: './section-header.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SectionHeader {
    readonly icon = input.required<string>();
    readonly heading = input.required<string>();
    readonly hint = input.required<string>();
    readonly titleId = input<string | null>(null);
}
