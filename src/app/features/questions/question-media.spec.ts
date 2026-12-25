import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ImageLightener, UnreadableImage } from '../../core/questions/image-lightener';
import { QuestionMediaKind, QuestionService } from '../../core/questions/question.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuestionMedia } from './question-media';

describe('QuestionMedia', () => {
  const IMAGE_PATH = '/uploads/questions/question-1-image.jpg';
  const AUDIO_PATH = '/uploads/questions/question-1-audio.wav';
  const MAX = 10 * 1024 * 1024;

  let uploadMedia: ReturnType<typeof vi.fn<QuestionService['uploadMedia']>>;
  let deleteMedia: ReturnType<typeof vi.fn<QuestionService['deleteMedia']>>;
  let readMedia: ReturnType<typeof vi.fn<QuestionService['readMedia']>>;
  let lighten: ReturnType<typeof vi.fn<ImageLightener['lighten']>>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;
  let revoke: ReturnType<typeof vi.fn>;

  const render = (kind: QuestionMediaKind, questionId: string | null, path: string | null = null) => {
    uploadMedia = vi.fn<QuestionService['uploadMedia']>(() => Promise.resolve(kind === 'image' ? IMAGE_PATH : AUDIO_PATH));
    deleteMedia = vi.fn<QuestionService['deleteMedia']>(() => Promise.resolve());
    readMedia = vi.fn<QuestionService['readMedia']>(() => Promise.resolve(new Blob(['jpeg'], { type: 'image/jpeg' })));
    lighten = vi.fn<ImageLightener['lighten']>(file => Promise.resolve(file));
    ask = vi.fn<ConfirmationService['ask']>(() => Promise.resolve(true));
    revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: revoke }));
    TestBed.configureTestingModule({
      providers: [
        { provide: QuestionService, useValue: { uploadMedia, deleteMedia, readMedia } },
        { provide: ImageLightener, useValue: { lighten } },
        { provide: ConfirmationService, useValue: { ask } },
      ],
    });
    stubIconIn(QuestionMedia);
    const fixture = TestBed.createComponent(QuestionMedia);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('questionId', questionId);
    fixture.componentRef.setInput('path', path);
    return fixture;
  };

  afterEach(() => vi.unstubAllGlobals());

  const find = <T extends HTMLElement>(fixture: ComponentFixture<QuestionMedia>, testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const settle = async (fixture: ComponentFixture<QuestionMedia>) => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const pick = async (fixture: ComponentFixture<QuestionMedia>, kind: QuestionMediaKind, file: File) => {
    const input = find<HTMLInputElement>(fixture, `media-input-${kind}`)!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle(fixture);
  };
  const jpeg = (size = 1) => sized(new File(['x'], 'carte.jpg', { type: 'image/jpeg' }), size);
  const wav = (size = 1) => sized(new File(['x'], 'son.wav', { type: 'audio/wav' }), size);
  const sized = (file: File, size: number) => Object.defineProperty(file, 'size', { value: size });

  describe('the file input', () => {
    it.each<[QuestionMediaKind, string]>([
      ['image', 'Choisir une image'],
      ['audio', 'Choisir un fichier audio'],
    ])('has a label naming the %s it takes', (kind, label) => {
      const fixture = render(kind, 'question-1');
      fixture.detectChanges();

      const input = find<HTMLInputElement>(fixture, `media-input-${kind}`)!;
      expect(input.id).not.toBe('');
      expect(input.labels?.[0]?.textContent?.trim()).toBe(label);
    });
  });

  describe('while the question is being created (CA-33)', () => {
    it.each<QuestionMediaKind>(['image', 'audio'])('shows the %s drop zone disabled, with the reason, and sends nothing', async kind => {
      const fixture = render(kind, null);
      fixture.detectChanges();

      expect(find<HTMLButtonElement>(fixture, `media-dropzone-${kind}`)!.disabled).toBe(true);
      expect(find(fixture, `media-dropzone-${kind}`)!.getAttribute('title')).toBe('Sauvegardez d\'abord la question pour ajouter des médias');
      expect(find<HTMLInputElement>(fixture, `media-input-${kind}`)!.disabled).toBe(true);
      expect(uploadMedia).not.toHaveBeenCalled();
    });
  });

  describe('while a question is edited without that media (CA-34)', () => {
    it('shows a drop zone that is enabled, tells what it takes and opens the file picker on a click', () => {
      const fixture = render('image', 'question-1');
      fixture.detectChanges();

      const zone = find<HTMLButtonElement>(fixture, 'media-dropzone-image')!;
      expect(zone.disabled).toBe(false);
      expect(zone.textContent).toContain('Glisser une image');
      expect(zone.textContent).toContain('JPEG, PNG, WebP · Max 10 Mo');
      const input = find<HTMLInputElement>(fixture, 'media-input-image')!;
      expect(input.accept).toBe('image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp');
      const open = vi.spyOn(input, 'click');
      zone.click();
      expect(open).toHaveBeenCalledOnce();
    });

    it('takes a sound as a wav', () => {
      const fixture = render('audio', 'question-1');
      fixture.detectChanges();

      expect(find(fixture, 'media-dropzone-audio')!.textContent).toContain('Glisser un fichier audio');
      expect(find(fixture, 'media-dropzone-audio')!.textContent).toContain('WAV · Max 10 Mo');
      expect(find<HTMLInputElement>(fixture, 'media-input-audio')!.accept).toBe('audio/wav,audio/x-wav,audio/wave,.wav');
    });

    it('sends a file dropped on the zone', async () => {
      const fixture = render('image', 'question-1');
      fixture.detectChanges();
      const drop = new Event('drop', { cancelable: true });
      Object.defineProperty(drop, 'dataTransfer', { value: { files: [jpeg()] } });

      find(fixture, 'media-dropzone-image')!.dispatchEvent(drop);
      await settle(fixture);

      expect(drop.defaultPrevented).toBe(true);
      expect(uploadMedia).toHaveBeenCalledWith('question-1', 'image', expect.objectContaining({ name: 'carte.jpg' }));
    });

    it('lets a file be dropped by cancelling the dragover', () => {
      const fixture = render('image', 'question-1');
      fixture.detectChanges();
      const over = new Event('dragover', { cancelable: true });

      find(fixture, 'media-dropzone-image')!.dispatchEvent(over);

      expect(over.defaultPrevented).toBe(true);
    });
  });

  describe('checking the file before sending it (CA-35)', () => {
    it.each<[QuestionMediaKind, File, string]>([
      ['image', new File(['x'], 'carte.gif', { type: 'image/gif' }), 'Seuls les fichiers JPEG, PNG ou WebP sont acceptés'],
      ['audio', new File(['x'], 'son.mp3', { type: 'audio/mpeg' }), 'Seuls les fichiers WAV sont acceptés'],
    ])('refuses a wrong %s type, with a message, without any request', async (kind, file, message) => {
      const fixture = render(kind, 'question-1');
      fixture.detectChanges();

      await pick(fixture, kind, file);

      expect(find(fixture, `media-error-${kind}`)!.textContent?.trim()).toBe(message);
      expect(uploadMedia).not.toHaveBeenCalled();
    });

    it('refuses a file over 10 Mo, but takes one of exactly 10 Mo', async () => {
      const fixture = render('image', 'question-1');
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg(MAX + 1));
      expect(find(fixture, 'media-error-image')!.textContent?.trim()).toBe('Fichier trop volumineux (max 10 Mo)');
      expect(uploadMedia).not.toHaveBeenCalled();

      await pick(fixture, 'image', jpeg(MAX));
      expect(uploadMedia).toHaveBeenCalledOnce();
      expect(find(fixture, 'media-error-image')).toBeNull();
    });
  });

  describe('sending the file (CA-36)', () => {
    it('sends the file, then shows the preview of the image with its name', async () => {
      const fixture = render('image', 'question-1');
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());

      expect(uploadMedia).toHaveBeenCalledWith('question-1', 'image', expect.objectContaining({ name: 'carte.jpg' }));
      expect(readMedia).toHaveBeenCalledWith(IMAGE_PATH);
      expect(find(fixture, 'media-dropzone-image')).toBeNull();
      expect(find(fixture, 'media-name-image')!.textContent?.trim()).toBe('question-1-image.jpg');
      expect(find<HTMLImageElement>(fixture, 'media-thumb-image')!.getAttribute('src')).toBe('blob:preview');
    });

    it('shows a sound as its name only, without reading the file', async () => {
      const fixture = render('audio', 'question-1');
      fixture.detectChanges();

      await pick(fixture, 'audio', wav());

      expect(find(fixture, 'media-name-audio')!.textContent?.trim()).toBe('question-1-audio.wav');
      expect(find(fixture, 'media-thumb-audio')).toBeNull();
      expect(readMedia).not.toHaveBeenCalled();
    });

    it('shows the media the question already holds, without sending anything', async () => {
      const fixture = render('image', 'question-1', IMAGE_PATH);
      fixture.detectChanges();
      await settle(fixture);

      expect(find(fixture, 'media-preview-image')).not.toBeNull();
      expect(find(fixture, 'media-dropzone-image')).toBeNull();
      expect(find<HTMLImageElement>(fixture, 'media-thumb-image')!.getAttribute('src')).toBe('blob:preview');
      expect(uploadMedia).not.toHaveBeenCalled();
    });

    it('keeps the name of the image when its file cannot be read for the preview', async () => {
      const fixture = render('image', 'question-1', IMAGE_PATH);
      readMedia.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
      fixture.detectChanges();
      await settle(fixture);

      expect(find(fixture, 'media-name-image')!.textContent?.trim()).toBe('question-1-image.jpg');
      expect(find(fixture, 'media-thumb-image')).toBeNull();
      expect(find(fixture, 'media-error-image')).toBeNull();
    });

    it('replaces the media by opening the picker from the preview, the new file replacing the old one', async () => {
      const fixture = render('image', 'question-1', IMAGE_PATH);
      fixture.detectChanges();
      await settle(fixture);
      const open = vi.spyOn(find<HTMLInputElement>(fixture, 'media-input-image')!, 'click');

      find<HTMLButtonElement>(fixture, 'media-replace-image')!.click();
      expect(open).toHaveBeenCalledOnce();
      await pick(fixture, 'image', jpeg());

      expect(uploadMedia).toHaveBeenCalledOnce();
      expect(revoke).toHaveBeenCalledWith('blob:preview');
    });

    it.each([
      ['INVALID_MEDIA_TYPE', 'Seuls les fichiers JPEG, PNG ou WebP sont acceptés'],
      ['FILE_TOO_LARGE', 'Fichier trop volumineux (max 10 Mo)'],
      ['NOT_FOUND', 'Erreur serveur, réessayez'],
    ])('says why when the hub refuses with %s, and shows the drop zone again', async (code, message) => {
      const fixture = render('image', 'question-1');
      uploadMedia.mockRejectedValue(new HttpErrorResponse({ status: 400, error: { error: code } }));
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());

      expect(find(fixture, 'media-error-image')!.textContent?.trim()).toBe(message);
      expect(find(fixture, 'media-dropzone-image')).not.toBeNull();
    });

    it.each([
      ['carte.png', 'image/png'],
      ['carte.webp', 'image/webp'],
    ])('takes a %s and sends it lightened', async (name, type) => {
      const fixture = render('image', 'question-1');
      const lightened = new File(['small'], 'carte.jpg', { type: 'image/jpeg' });
      lighten.mockResolvedValue(lightened);
      fixture.detectChanges();
      const original = new File(['x'], name, { type });

      await pick(fixture, 'image', original);

      expect(lighten).toHaveBeenCalledWith(original);
      expect(uploadMedia).toHaveBeenCalledWith('question-1', 'image', lightened);
    });

    it('does not touch a sound', async () => {
      const fixture = render('audio', 'question-1');
      fixture.detectChanges();
      const sound = wav();

      await pick(fixture, 'audio', sound);

      expect(lighten).not.toHaveBeenCalled();
      expect(uploadMedia).toHaveBeenCalledWith('question-1', 'audio', sound);
    });

    it('says so, and sends nothing, when the photo stays too heavy once lightened', async () => {
      const fixture = render('image', 'question-1');
      lighten.mockResolvedValue(null);
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());

      expect(find(fixture, 'media-error-image')!.textContent?.trim()).toBe('Photo trop lourde, même réduite');
      expect(uploadMedia).not.toHaveBeenCalled();
      expect(find(fixture, 'media-dropzone-image')).not.toBeNull();
    });

    it('says so, and sends nothing, when the photo cannot be read', async () => {
      const fixture = render('image', 'question-1');
      lighten.mockRejectedValue(new UnreadableImage());
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());

      expect(find(fixture, 'media-error-image')!.textContent?.trim()).toBe('Image illisible');
      expect(uploadMedia).not.toHaveBeenCalled();
    });

    it('says the server failed, not that the photo is unreadable, when the lightening breaks for another reason', async () => {
      const fixture = render('image', 'question-1');
      lighten.mockRejectedValue(new Error('canvas unavailable'));
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());

      expect(find(fixture, 'media-error-image')!.textContent?.trim()).toBe('Erreur serveur, réessayez');
      expect(uploadMedia).not.toHaveBeenCalled();
    });

    it('does not take a second file while the first photo is being lightened', async () => {
      const fixture = render('image', 'question-1');
      lighten.mockReturnValue(new Promise<never>(() => {}));
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());
      await pick(fixture, 'image', jpeg());

      expect(lighten).toHaveBeenCalledOnce();
    });

    it('does not send a second file while the first is being sent', async () => {
      const fixture = render('image', 'question-1');
      uploadMedia.mockReturnValue(new Promise<never>(() => {}));
      fixture.detectChanges();

      await pick(fixture, 'image', jpeg());
      await pick(fixture, 'image', jpeg());

      expect(uploadMedia).toHaveBeenCalledOnce();
    });
  });

  describe('removing the media (CA-37, CA-38)', () => {
    it.each<[QuestionMediaKind, string, string]>([
      ['image', IMAGE_PATH, 'Retirer l\'image ?'],
      ['audio', AUDIO_PATH, 'Retirer le son ?'],
    ])('asks to confirm, then deletes the %s and shows the drop zone again', async (kind, path, title) => {
      const fixture = render(kind, 'question-1', path);
      fixture.detectChanges();
      await settle(fixture);

      find<HTMLButtonElement>(fixture, `media-remove-${kind}`)!.click();
      await settle(fixture);

      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title, variant: 'destructive' }));
      expect(deleteMedia).toHaveBeenCalledWith('question-1', kind);
      expect(find(fixture, `media-preview-${kind}`)).toBeNull();
      expect(find(fixture, `media-dropzone-${kind}`)).not.toBeNull();
    });

    it('keeps the media when the confirmation is declined', async () => {
      const fixture = render('image', 'question-1', IMAGE_PATH);
      ask.mockResolvedValue(false);
      fixture.detectChanges();
      await settle(fixture);

      find<HTMLButtonElement>(fixture, 'media-remove-image')!.click();
      await settle(fixture);

      expect(deleteMedia).not.toHaveBeenCalled();
      expect(find(fixture, 'media-preview-image')).not.toBeNull();
    });

    it('keeps the media and says so when the hub refuses the deletion', async () => {
      const fixture = render('image', 'question-1', IMAGE_PATH);
      deleteMedia.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
      fixture.detectChanges();
      await settle(fixture);

      find<HTMLButtonElement>(fixture, 'media-remove-image')!.click();
      await settle(fixture);

      expect(find(fixture, 'media-error-image')!.textContent?.trim()).toBe('Erreur serveur, réessayez');
      expect(find(fixture, 'media-preview-image')).not.toBeNull();
    });
  });

  it('frees the preview of the image when the form is left', async () => {
    const fixture = render('image', 'question-1', IMAGE_PATH);
    fixture.detectChanges();
    await settle(fixture);

    fixture.destroy();

    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });
});
