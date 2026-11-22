import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { ReportCampaignDetail, SectionProgress, SectionState } from '../../../../models/report.model';
import { ReportSectionConfig, SECTION_GROUPS } from '../../../../report/report-sections.config';
import { STATE_LABEL, stateOf } from '../../../../report/report-sections';
import { Avatar } from '../../../ui/avatar/avatar';
import { PillTone, StatusPill } from '../../../ui/status-pill/status-pill';
import { shortDay } from '../../report-format';

export type HeaderAction = 'add' | 'import' | 'export' | 'neant' | 'remind' | 'preview';

const TONE: Record<SectionState, PillTone> = { NON_COMMENCEE: 'neutral', EN_COURS: 'info', A_VALIDER: 'warning', COMPLETE: 'success', NEANT: 'neutral' };

/**
 * En-tête d'une rubrique : code et titre, ce que le rapport attend, responsable et échéance, état, actions
 * selon le rôle (ajouter, importer, exporter, « ⋯ ») et, pour une rubrique liée aux données du site, le
 * bandeau qui renvoie vers l'écran d'origine.
 */
@Component({
  selector: 'app-section-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Avatar, StatusPill],
  templateUrl: './section-header.html',
  styleUrl: './section-header.css',
  host: { '(document:click)': 'onDocClick($event)' },
})
export class SectionHeader {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly config = input.required<ReportSectionConfig>();
  readonly progress = input<SectionProgress | null>(null);
  readonly year = input.required<number>();
  readonly campaign = input<ReportCampaignDetail | null>(null);
  readonly staff = input(false);
  readonly canAdd = input(false);
  readonly canExport = input(true);
  readonly readOnly = input(false);

  readonly action = output<HeaderAction>();

  protected readonly menuOpen = signal(false);

  protected readonly group = computed(() => SECTION_GROUPS.find(g => g.key === this.config().groupe)?.label ?? '');
  protected readonly state = computed<SectionState>(() => (this.progress() ? stateOf(this.progress()!) : 'NON_COMMENCEE'));
  protected readonly pill = computed(() => ({ label: STATE_LABEL[this.state()], tone: TONE[this.state()] }));
  protected readonly linked = computed(() => {
    const s = this.config().source;
    return s.kind === 'site' ? s : null;
  });
  protected readonly deadline = computed(() => {
    const c = this.campaign();
    if (!c) return null;
    return this.config().code === 'F18' && c.arreteBudget ? `Arrêté au ${shortDay(c.arreteBudget)}` : c.finSaisie ? `Échéance le ${shortDay(c.finSaisie)}` : null;
  });
  protected readonly canImport = computed(() => !!this.config().importType && this.canAdd());
  protected readonly menuItems = computed(() => {
    const p = this.progress();
    const items: { key: HeaderAction; label: string }[] = [];
    if (this.staff() && !this.readOnly() && p && this.config().disposition === 'table' && (p.neant || p.total === 0)) {
      items.push({ key: 'neant', label: p.neant ? 'Retirer le marquage « Néant »' : 'Marquer « Néant cette année »' });
    }
    if (this.staff() && !this.readOnly() && p?.responsable) items.push({ key: 'remind', label: `Relancer ${p.responsable.nom}` });
    items.push({ key: 'preview', label: 'Voir l’aperçu du tableau dans le rapport' });
    return items;
  });

  protected run(a: HeaderAction): void {
    this.menuOpen.set(false);
    this.action.emit(a);
  }

  protected toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen.update(v => !v);
    if (this.menuOpen()) queueMicrotask(() => this.items()[0]?.focus());
  }

  protected onMenuKey(e: KeyboardEvent): void {
    const items = this.items();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
    if (e.key === 'Escape') {
      e.preventDefault();
      this.menuOpen.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.more')?.focus();
    } else if (e.key === 'Tab') {
      this.menuOpen.set(false);
    } else if (e.key in go) {
      e.preventDefault();
      items[(go[e.key] + items.length) % items.length]?.focus();
    }
  }

  protected onDocClick(e: Event): void {
    if (this.menuOpen() && !this.host.nativeElement.querySelector('.menu-wrap')?.contains(e.target as Node)) this.menuOpen.set(false);
  }

  private items(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.menu [role="menuitem"]'));
  }
}
