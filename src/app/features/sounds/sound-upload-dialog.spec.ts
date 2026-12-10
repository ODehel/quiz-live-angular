import { DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Mock } from 'vitest';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { SoundService } from './sound.service';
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
  });
});
