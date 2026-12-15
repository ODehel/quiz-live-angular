import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ToastNotification } from './toast.service';
import { Icon } from "../../shared/ui/icon/icon";

const ICON_BY_TYPE: Record<ToastNotification['type'], string> = {
  success: 'check-circle-2',
  info: 'info',
  warning: 'alert-circle',
  error: 'x-circle'
};

@Component({
  selector: 'app-toast',
  templateUrl: './toast.html',
  host: {
    '[class]': '"toast-" + notification().type',
    '[attr.role]': 'role()'
  },
  styleUrl: './toast.scss',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Toast {
  readonly notification = input.required<ToastNotification>();
  readonly dismissed = output<void>();
  protected readonly iconName = computed(() => ICON_BY_TYPE[this.notification().type]);
  protected readonly role = computed(() => this.notification().type === 'error' ? 'alert' : 'status');

  protected runAction(action: NonNullable<ToastNotification['action']>): void {
    action.run();
    this.dismissed.emit();
  }
}