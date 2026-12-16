import { DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Mock } from 'vitest';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { Sound, SoundService } from '../../core/sounds/sound.service';
import { SoundUploadDialog } from './sound-upload-dialog';

describe('SoundUploadDialog', () => {
  let upload: Mock;
  let dialogRef: { close: Mock };

  const render = async () => {
    upload = vi.fn();
    dialogRef = { close: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: SoundService, useValue: { upload } },
        { provide: DialogRef, useValue: dialogRef },
      ],
    });
    stubIconIn(SoundUploadDialog);
    const fixture = TestBed.createComponent(SoundUploadDialog);
    await fixture.whenStable();
    return fixture;
  };

  const element = (fixture: ComponentFixture<SoundUploadDialog>) => fixture.nativeElement as HTMLElement;
  const part = <T extends HTMLElement = HTMLElement>(fixture: ComponentFixture<SoundUploadDialog>, testId: string) =>
    element(fixture).querySelector<T>(`[data-testid="${testId}"]`);
  const wav = (name = 'generique.wav') => new File(['RIFF'], name, { type: 'audio/wav' });

  // jsdom ne laisse pas choisir un fichier : la liste du champ est posée, puis `change` est émis comme par le navigateur.
  const pick = async (fixture: ComponentFixture<SoundUploadDialog>, ...files: File[]) => {
    const picker = part<HTMLInputElement>(fixture, 'file-picker') as HTMLInputElement;
    Object.defineProperty(picker, 'files', { value: files, configurable: true });
    picker.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };

  const typeName = async (fixture: ComponentFixture<SoundUploadDialog>, name: string) => {
    const field = part<HTMLInputElement>(fixture, 'name-field') as HTMLInputElement;
    field.value = name;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async (fixture: ComponentFixture<SoundUploadDialog>) => {
    part(fixture, 'submit')?.click();
    await fixture.whenStable();
  };
  const created: Sound = { id: 'sound-9', name: 'Générique intro', filename: 'sound-9.wav', url: '/uploads/sounds/sound-9.wav', created_at: '2026-12-10T10:00:00.000Z' };

  // jsdom n'a pas de `DataTransfer` : l'événement porte la liste de fichiers comme celui du navigateur.
  const dragEvent = (type: 'dragover' | 'drop', files: File[] = []) =>
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer: { files } });

  // Libellés : choix de l'agent (CDC muet), le titre reprend le bouton de la liste (CA-4).
  describe('labels', () => {
    it('is titled "Uploader un jingle", with a field labelled "Nom du jingle"', async () => {
      const fixture = await render();

      expect(part(fixture, 'title')?.textContent?.trim()).toBe('Uploader un jingle');
      expect(part<HTMLInputElement>(fixture, 'name-field')?.labels?.[0]?.textContent?.trim()).toBe('Nom du jingle');
    });

    // Le sélecteur caché a son libellé (accessibilité, règle SonarCloud des champs sans libellé) ; un clic sur le libellé l'ouvre aussi.
    it('labels the file picker "Fichier wav"', async () => {
      const fixture = await render();

      expect(part<HTMLInputElement>(fixture, 'file-picker')?.labels?.[0]?.textContent?.trim()).toBe('Fichier wav');
    });

    it('invites to drop or pick a wav until a file is chosen', async () => {
      const fixture = await render();

      expect(part(fixture, 'drop-zone')?.textContent?.trim()).toBe('Déposez un fichier wav ici, ou cliquez pour le choisir');
      await pick(fixture, wav('generique.wav'));
      expect(part(fixture, 'drop-zone')?.textContent?.trim()).toBe('generique.wav');
    });
  });

  describe('choosing a file (US-ANG-005 CA-4)', () => {
    it('fills the name in with the name of the picked file, without its extension, and names the file in the drop zone', async () => {
      const fixture = await render();

      await pick(fixture, wav('Générique intro.wav'));

      expect(part<HTMLInputElement>(fixture, 'name-field')?.value).toBe('Générique intro');
      expect(part(fixture, 'drop-zone')?.textContent).toContain('Générique intro.wav');
    });

    // Un sélecteur fermé sans choix émet `change` avec une liste vide (Chrome) : rien de ce qui est choisi n'est perdu.
    it('keeps the chosen file and the name when the picker is closed without a choice', async () => {
      const fixture = await render();
      await pick(fixture, wav('generique.wav'));

      await pick(fixture);

      expect(part<HTMLInputElement>(fixture, 'name-field')?.value).toBe('generique');
      expect(part(fixture, 'drop-zone')?.textContent).toContain('generique.wav');
    });
    it('fills the name in from a file dropped on the drop zone', async () => {
      const fixture = await render();

      part(fixture, 'drop-zone')?.dispatchEvent(dragEvent('drop', [wav('intro.final.wav')]));
      await fixture.whenStable();

      expect(part<HTMLInputElement>(fixture, 'name-field')?.value).toBe('intro.final');
      expect(part(fixture, 'drop-zone')?.textContent).toContain('intro.final.wav');
    });

    // Décision #229 point 3 : chaque fichier choisi remplace le nom, même saisi à la main.
    it('replaces a name typed by hand with the name of the picked file', async () => {
      const fixture = await render();
      await typeName(fixture, 'Mon jingle');

      await pick(fixture, wav('generique.wav'));

      expect(part<HTMLInputElement>(fixture, 'name-field')?.value).toBe('generique');
    });

    it('replaces a name typed by hand with the name of the dropped file', async () => {
      const fixture = await render();
      await typeName(fixture, 'Mon jingle');

      part(fixture, 'drop-zone')?.dispatchEvent(dragEvent('drop', [wav('intro.final.wav')]));
      await fixture.whenStable();

      expect(part<HTMLInputElement>(fixture, 'name-field')?.value).toBe('intro.final');
    });

    // Sans cela, le navigateur refuse le dépôt, ou ouvre le fichier à la place de la page.
    it.each(['dragover', 'drop'] as const)('keeps the browser from handling a %s on the drop zone itself', async (type) => {
      const fixture = await render();
      const event = dragEvent(type, [wav()]);

      part(fixture, 'drop-zone')?.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(true);
    });
    it('opens the file picker when the drop zone is clicked', async () => {
      const fixture = await render();
      const opened = vi.spyOn(part<HTMLInputElement>(fixture, 'file-picker') as HTMLInputElement, 'click').mockImplementation(() => undefined);

      part(fixture, 'drop-zone')?.click();

      expect(opened).toHaveBeenCalledOnce();
    });
  });
  describe('sending (US-ANG-005 CA-6)', () => {
    it('sends the name, as the hub will store it, and the chosen file, then closes the dialog with the created jingle', async () => {
      const fixture = await render();
      const file = wav('generique.wav');
      upload.mockResolvedValue(created);
      await pick(fixture, file);
      await typeName(fixture, '  Générique   intro ');

      await submit(fixture);

      expect(upload).toHaveBeenCalledExactlyOnceWith('Générique intro', file);
      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(created);
    });

    // Choix de l'agent, comme les formulaires du dépôt : un double clic n'envoie pas deux fois le même jingle.
    it('sends once while the hub has not answered, however often the button is clicked', async () => {
      const fixture = await render();
      upload.mockReturnValue(new Promise(() => undefined));
      await pick(fixture, wav());

      await submit(fixture);
      await submit(fixture);

      expect(upload).toHaveBeenCalledOnce();
    });

    it('can be sent again once the hub has refused it', async () => {
      const fixture = await render();
      upload.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 })).mockResolvedValueOnce(created);
      await pick(fixture, wav());
      await submit(fixture);

      await submit(fixture);

      expect(upload).toHaveBeenCalledTimes(2);
      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(created);
    });
    // Choix de l'agent : sans fichier il n'y a rien à envoyer, le bouton attend le choix.
    it('cannot be sent before a file is chosen', async () => {
      const fixture = await render();
      const button = part<HTMLButtonElement>(fixture, 'submit') as HTMLButtonElement;

      expect(button.disabled).toBe(true);
      await pick(fixture, wav());
      expect(button.disabled).toBe(false);
    });
  });
  // CA-5 et constat reporté d'office (nom) : un message dans le dialogue, aucun appel réseau, le dialogue reste ouvert.
  describe('local refusal (US-ANG-005 CA-5)', () => {
    const tooLarge = () => Object.defineProperty(wav(), 'size', { value: 10 * 1024 * 1024 + 1 });

    it.each([
      ['a file that is not a wav', () => new File(['ID3'], 'intro.mp3', { type: 'audio/mpeg' }), 'Intro', 'Seuls les fichiers wav sont acceptés'],
      ['a wav larger than 10 MiB', tooLarge, 'Intro', 'Fichier trop volumineux'],
      ['a blank name', () => wav(), '   ', 'Nom invalide'],
      ['a name longer than 100 characters', () => wav(), 'a'.repeat(101), 'Nom invalide'],
    ])('says why %s is refused, without calling the hub nor closing the dialog', async (_case, file, name, message) => {
      const fixture = await render();
      await pick(fixture, file());
      await typeName(fixture, name);

      await submit(fixture);

      expect(part(fixture, 'upload-error')?.textContent?.trim()).toBe(message);
      expect(part(fixture, 'upload-error')?.classList.contains('field-error')).toBe(true);
      expect(upload).not.toHaveBeenCalled();
      expect(dialogRef.close).not.toHaveBeenCalled();
    });

    it('says nothing before the jingle is sent', async () => {
      const fixture = await render();

      await pick(fixture, new File(['ID3'], 'intro.mp3', { type: 'audio/mpeg' }));

      expect(part(fixture, 'upload-error')).toBeNull();
    });
  });
  // CA-7, CA-8 ; « Nom invalide » et « Erreur lors de l'envoi » : constats reportés d'office.
  describe('refusal of the hub (US-ANG-005 CA-7, CA-8)', () => {
    const refusal = (status: number, error: string) => new HttpErrorResponse({ status, error: { status, error, message: 'refused' } });

    it.each([
      ['409 SOUND_ALREADY_EXISTS', refusal(409, 'SOUND_ALREADY_EXISTS'), 'Un jingle porte déjà ce nom'],
      ['413 FILE_TOO_LARGE', refusal(413, 'FILE_TOO_LARGE'), 'Fichier trop volumineux'],
      ['400 INVALID_MEDIA_TYPE', refusal(400, 'INVALID_MEDIA_TYPE'), 'Seuls les fichiers wav sont acceptés'],
      ['400 VALIDATION_ERROR', refusal(400, 'VALIDATION_ERROR'), 'Nom invalide'],
      ['500 INTERNAL_SERVER_ERROR', refusal(500, 'INTERNAL_SERVER_ERROR'), "Erreur lors de l'envoi"],
      ['a code it does not know', refusal(400, 'SOMETHING_NEW'), "Erreur lors de l'envoi"],
      ['a code named like a property of every object', refusal(400, 'toString'), "Erreur lors de l'envoi"],
      ['a network failure', new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }), "Erreur lors de l'envoi"],
    ])('says so in the dialog, which stays open, on %s', async (_case, error, message) => {
      const fixture = await render();
      upload.mockRejectedValue(error);
      await pick(fixture, wav());

      await submit(fixture);

      expect(part(fixture, 'upload-error')?.textContent?.trim()).toBe(message);
      expect(part(fixture, 'upload-error')?.classList.contains('field-error')).toBe(true);
      expect(dialogRef.close).not.toHaveBeenCalled();
    });
  });
  describe('giving up', () => {
    it.each(['cancel', 'close'])('closes the dialog without a jingle nor any call from the "%s" button', async (testId) => {
      const fixture = await render();
      await pick(fixture, wav());

      part(fixture, testId)?.click();

      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith();
      expect(upload).not.toHaveBeenCalled();
    });
  });
});
