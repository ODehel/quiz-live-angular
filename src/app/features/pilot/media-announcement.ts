import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AnnouncedMedia } from '../../core/websocket/websocket.service';
import { Icon } from '../../shared/ui/icon/icon';

const BUTTONS: Record<AnnouncedMedia, { icon: string; label: string; sentLabel: string }> = {
  image: { icon: 'image', label: 'Montrer l\'image', sentLabel: 'Image envoyée' },
  sound: { icon: 'music', label: 'Jouer le son', sentLabel: 'Son envoyé' },
};

// Un bouton par média de la question à venir (US-ANG-008 CA-86) ; envoyé, il le dit et reste cliquable pour renvoyer (CA-87).
// Il ne lit rien et n'envoie rien : `Play` lui donne tout et parle au hub.
@Component({
  selector: 'app-media-announcement',
  imports: [Icon],
  templateUrl: './media-announcement.html',
  styleUrl: './media-announcement.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaAnnouncement {
  readonly media = input.required<AnnouncedMedia[]>();
  readonly announced = input.required<AnnouncedMedia[]>();
  readonly disabled = input.required<boolean>();
  readonly announce = output<AnnouncedMedia>();
  protected readonly buttons = computed(() =>
    this.media().map(media => {
      const { icon, label, sentLabel } = BUTTONS[media];
      return this.announced().includes(media) ? { media, icon: 'check', label: sentLabel, sent: true } : { media, icon, label, sent: false };
    }),
  );
}
