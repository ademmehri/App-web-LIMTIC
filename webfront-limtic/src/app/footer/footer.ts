import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LOGO_SRC } from '../data/site-links';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
})
export class FooterComponent {
  readonly currentYear = new Date().getFullYear();
  readonly logoSrc = LOGO_SRC;
}
