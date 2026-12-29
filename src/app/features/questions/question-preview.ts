export interface QuestionDraft { type: 'MCQ' | 'SPEED'; theme: string | null; title: string; choices: readonly string[]; correctIndex: number | null; answer: string; timeLimit: number; points: number; hasImage: boolean; hasAudio: boolean }
import { Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
@Component({ selector: 'app-question-preview', imports: [Icon], template: '<app-icon name="eye" />' })
export class QuestionPreview { readonly question = input.required<QuestionDraft>(); }
