import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { OrgPerson } from '../org-chart/org-chart.model';

/**
 * Carte d'une personne de l'organigramme : photo ronde ou initiales, nom, fonction.
 * Dans l'arbre, la carte est l'élément `treeitem` (focus géré par l'organigramme).
 */
@Component({
  selector: 'app-org-chart-node',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ResearcherAvatar],
  template: `
    @let p = person();
    @if (p.link) {
      <a class="node" [class.node--lead]="emphasis()" [routerLink]="p.link" [attr.role]="treeRole() ? 'treeitem' : null"
         [attr.aria-level]="level()" [attr.tabindex]="treeRole() ? -1 : null" data-node>
        <app-researcher-avatar [prenom]="p.prenom" [nom]="p.nom" [photoUrl]="p.photoUrl" [size]="36" tone="soft" />
        <span class="node__text"><span class="node__name">{{ p.prenom }} {{ p.nom }}</span><span class="node__role">{{ p.role }}</span></span>
      </a>
    } @else {
      <span class="node" [class.node--lead]="emphasis()" [attr.role]="treeRole() ? 'treeitem' : null" [attr.aria-level]="level()"
            [attr.tabindex]="treeRole() ? -1 : null" data-node>
        <app-researcher-avatar [prenom]="p.prenom" [nom]="p.nom" [photoUrl]="p.photoUrl" [size]="36" tone="soft" />
        <span class="node__text"><span class="node__name">{{ p.prenom }} {{ p.nom }}</span><span class="node__role">{{ p.role }}</span></span>
      </span>
    }
  `,
  styles: `
    :host { display: block; }
    .node {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      padding: 10px 14px 10px 10px;
      border: 1px solid var(--limtic-border);
      border-radius: 12px;
      background: var(--limtic-white);
      color: var(--limtic-text);
      text-decoration: none;
      box-shadow: 0 1px 2px rgb(var(--limtic-dark-rgb) / 0.05);
      transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
    }
    a.node:hover { border-color: rgb(var(--limtic-green-rgb) / 0.5); box-shadow: var(--shadow-soft); transform: translateY(-2px); }
    .node:focus-visible { outline: 3px solid var(--limtic-teal); outline-offset: 2px; }
    .node--lead { border-color: rgb(var(--limtic-green-rgb) / 0.35); }
    .node__text { display: flex; flex-direction: column; min-width: 0; }
    .node__name { overflow: hidden; font-size: 0.875rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
    .node__role { color: var(--limtic-text-muted); font-size: 0.75rem; line-height: 1.35; }
    @media (prefers-reduced-motion: reduce) { .node, a.node:hover { transition: none; transform: none; } }
  `,
})
export class OrgChartNode {
  readonly person = input.required<OrgPerson>();
  readonly emphasis = input(false);
  /** Dans l'arbre : rôle `treeitem` et niveau ARIA. */
  readonly treeRole = input(false);
  readonly level = input<number | null>(null);
}
