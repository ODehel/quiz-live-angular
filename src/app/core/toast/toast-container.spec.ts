import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastContainer } from './toast-container';
import { ToastService } from './toast.service';
import { Toast } from './toast';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';

describe('ToastContainer', () => {
  let fixture: ComponentFixture<ToastContainer>;
  let toastService: ToastService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({}).compileComponents();
    stubIconIn(Toast); 
    fixture = TestBed.createComponent(ToastContainer);
    toastService = TestBed.inject(ToastService);
  });

  it('renders no toast when notifications is empty', async () => {
    await expectRenderedToastsCount(0);
  });


  it('renders one toast when notifications has 1 element', async () => {
    toastService.add({ type: 'info', message: 'just one notification for test' });
    await expectRenderedToastsCount(1);
  });

  it('renders three toasts when notifications has 3 elements', async () => {
    toastService.add({ type: 'success', message: 'Great win from Olivier !!!' });
    toastService.add({ type: 'error', message: 'Disconnected from server' });
    toastService.add({ type: 'success', message: 'Connected again to the server' });
    await expectRenderedToastsCount(3);
  });

  it('displays a new toast when one is added after rendering', async () => {
    await expectRenderedToastsCount(0);
    toastService.add({ type: 'info', message: 'just one notification for test' });
    await expectRenderedToastsCount(1);
  });

  it('removes the notification when clicking on the dismiss button', async () => {
    toastService.add({ type: 'success', message: 'Great win from Olivier !!!' });
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('[data-testid="dismissed"]') as HTMLButtonElement;
    button.click();
    await expectRenderedToastsCount(0);
  });

  it('removes the notification when clicking on its action button', async () => {
    const run = vi.fn();
    toastService.add({ type: 'error', message: 'Une partie est déjà en cours', action: { label: 'Reprendre la partie', run } });
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('[data-testid="toast-action"]') as HTMLButtonElement;
    button.click();
    await expectRenderedToastsCount(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  async function expectRenderedToastsCount(expected: number): Promise<void> {
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-toast').length).toBe(expected);
  }
});