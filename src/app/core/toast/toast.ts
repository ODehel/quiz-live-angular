import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ToastNotification } from './toast.service';
import { Icon } from "../../shared/ui/icon/icon";

@Component({
  selector: 'app-toast',
  templateUrl: './toast.html',
  host: { '[class]': '"toast-" + notification().type' },
  styleUrl: './toast.scss',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Toast {
  readonly notification = input.required<ToastNotification>();
  readonly dismissed = output<void>();

  protected runAction(action: NonNullable<ToastNotification['action']>): void {
    action.run();
    this.dismissed.emit();
  }
}