import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, input, output, signal,
} from '@angular/core';
import { catchError, of } from 'rxjs';

import { AuditDetail, AuditEntry } from '../../../models/audit.model';
import { AuditService } from '../../../services/audit.service';
import { Icon, IconName } from '../../../shared/icon/icon';
import { formatDateTime } from '../audit-labels';
import { DiffViewer } from '../diff-viewer/diff-viewer';
import { DiffGroup, buildDiff } from '../diff-viewer/audit-diff';

let seq = 0;

const GROUP_ICONS: Record<string, IconName> = {
  'Identité': 'user', 'Parcours': 'cap', 'Rattachement': 'building', 'Fichiers': 'file',
  'Contenu': 'news', 'Dates et lieu': 'calendar',
};

/** Fenêtre « Détail de la modification » : lecture seule, un seul bouton « Fermer ». */
@Component({
  selector: 'app-audit-diff-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, DiffViewer],
  templateUrl: './audit-diff-dialog.html',
  styleUrls: ['./audit-diff-dialog.css', './audit-diff-sections.css'],
  host: { '(keydown)': 'onKeydown($event)' },
})
export class AuditDiffDialog implements AfterViewInit, OnDestroy {
  private readonly service = inject(AuditService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previous = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  protected readonly id = `ad-${++seq}`;

  readonly entry = input.required<AuditEntry>();
  readonly closed = output<void>();

  /** `undefined` : chargement ; `null` : erreur. */
  protected readonly detail = signal<AuditDetail | null | undefined>(undefined);
  protected readonly closedGroups = signal<ReadonlySet<string>>(new Set());
  protected readonly showSame = signal<ReadonlySet<string>>(new Set());

  protected readonly groups = computed<DiffGroup[]>(() => {
    const d = this.detail();
    return d ? buildDiff(d.entite, d.avant, d.apres) : [];
  });
  protected readonly before = computed(() => formatDateTime(this.detail()?.dateAvant));
  protected readonly after = computed(() => formatDateTime(this.detail()?.date ?? this.entry().date));
  protected readonly totals = computed(() =>
    this.groups().reduce((t, g) => ({ removed: t.removed + g.removed, added: t.added + g.added }), { removed: 0, added: 0 }));

  ngAfterViewInit(): void {
    this.load();
    this.host.nativeElement.querySelector<HTMLElement>('.dlg__close')?.focus();
  }

  ngOnDestroy(): void {
    this.previous?.focus?.();
  }

  protected load(): void {
    this.detail.set(undefined);
    this.service.detail(this.entry().id).pipe(catchError(() => of(null))).subscribe(d => {
      this.detail.set(d);
      if (d) this.closedGroups.set(new Set(this.groups().filter(g => !g.changed.length).map(g => g.label)));
    });
  }

  protected icon(label: string): IconName {
    return GROUP_ICONS[label] ?? 'list';
  }

  protected toggle(set: 'closedGroups' | 'showSame', label: string): void {
    this[set].update(s => {
      const next = new Set(s);
      if (next.has(label)) next.delete(label); else next.add(label);
      return next;
    });
  }

  protected countLabel(g: DiffGroup): string {
    const n = g.changed.length;
    if (!n) return 'Aucun champ modifié';
    const s = (k: number) => (k > 1 ? 's' : '');
    return `${n} champ${s(n)} modifié${s(n)} : ${g.removed} retrait${s(g.removed)}, ${g.added} ajout${s(g.added)}`;
  }

  protected onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') { e.stopPropagation(); this.closed.emit(); return; }
    if (e.key !== 'Tab') return;
    const list = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.dlg button:not([disabled]), .dlg [tabindex="0"]'));
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}
