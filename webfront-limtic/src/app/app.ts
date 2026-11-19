import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastRegion } from './shared/toast/toast-region';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastRegion],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('webfront-limtic');
}
