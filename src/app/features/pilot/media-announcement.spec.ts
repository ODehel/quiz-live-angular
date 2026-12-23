import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AnnouncedMedia } from '../../core/websocket/websocket.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { MediaAnnouncement } from './media-announcement';

// Les boutons qui annoncent l'image ou le son de la question à venir (US-ANG-008 CA-86, CA-87).
describe('MediaAnnouncement', () => {
  let asked: AnnouncedMedia[];

  const render = (inputs: { media: AnnouncedMedia[]; announced?: AnnouncedMedia[]; disabled?: boolean }) => {
    asked = [];
    stubIconIn(MediaAnnouncement);
    const fixture = TestBed.createComponent(MediaAnnouncement);
    fixture.componentRef.setInput('media', inputs.media);
    fixture.componentRef.setInput('announced', inputs.announced ?? []);
    fixture.componentRef.setInput('disabled', inputs.disabled ?? false);
    fixture.componentInstance.announce.subscribe(media => asked.push(media));
    fixture.detectChanges();
    return fixture;
  };
  const buttons = (fixture: ComponentFixture<MediaAnnouncement>) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
  const labels = (fixture: ComponentFixture<MediaAnnouncement>) => buttons(fixture).map(button => button.textContent?.trim());

  it.each<[AnnouncedMedia[], string[]]>([
    [[], []],
    [['image'], ["Montrer l'image"]],
    [['sound'], ['Jouer le son']],
    [['image', 'sound'], ["Montrer l'image", 'Jouer le son']],
  ])('offers one button for each media the question has: %j (CA-86)', (media, expected) => {
    expect(labels(render({ media }))).toEqual(expected);
  });

  it.each<[AnnouncedMedia[], string[]]>([
    [['image'], ['Image envoyée', 'Jouer le son']],
    [['sound'], ["Montrer l'image", 'Son envoyé']],
  ])('says which one has been sent, %j, and only that one (CA-87)', (announced, expected) => {
    expect(labels(render({ media: ['image', 'sound'], announced }))).toEqual(expected);
  });

  it.each<[string, AnnouncedMedia[]]>([
    ['not sent yet', []],
    ['already sent', ['image', 'sound']],
  ])('asks to announce the media of the button clicked, %s (CA-86, CA-87)', (_name, announced) => {
    const fixture = render({ media: ['image', 'sound'], announced });

    buttons(fixture)[1].click();
    buttons(fixture)[0].click();

    expect(asked).toEqual(['sound', 'image']);
  });

  it('asks nothing while it is disabled', () => {
    const fixture = render({ media: ['image'], disabled: true });

    buttons(fixture)[0].click();

    expect(asked).toEqual([]);
  });
});
