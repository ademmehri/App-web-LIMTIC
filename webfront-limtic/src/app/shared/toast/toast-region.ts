import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icon, IconName } from '../icon/icon';
import { Toast, ToastService, ToastTone } from './toast.service';

const ICON: Record<ToastTone, IconName> = { success: 'check', error: 'alert', info: 'info' };

@Component({
  selector: 'app-toast-region',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './toast-region.html',
  styleUrl: './toast-region.css',
})
export class ToastRegion {
  protected readonly service = inject(ToastService);
  protected readonly icon = ICON;

  protected run(toast: Toast): void {
    toast.action?.run();
    this.service.dismiss(toast.id);
  }
}
