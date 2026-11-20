import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { StudentRow, personName } from '../student-labels';
import { SortKey, StudentSort } from '../student-filter-state';

/** Les dates se lisent d'abord de la plus récente ; les textes de A à Z. */
const DESC_FIRST: SortKey[] = ['inscription', 'soutenance'];

@Component({
  selector: 'app-students-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, Icon, ResearcherAvatar],
  templateUrl: './students-table.html',
  styleUrl: './students-table.css',
})
export class StudentsTable {
  readonly rows = input.required<StudentRow[]>();
  readonly supervisorRole = input.required<string>();
  readonly sort = input.required<StudentSort>();
  readonly sortChange = output<StudentSort>();

  private readonly router = inject(Router);
  protected readonly personName = personName;

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | null {
    const s = this.sort();
    return s.key === key ? (s.desc ? 'descending' : 'ascending') : null;
  }

  protected sortBy(key: SortKey): void {
    const s = this.sort();
    this.sortChange.emit(s.key === key ? { key, desc: !s.desc } : { key, desc: DESC_FIRST.includes(key) });
  }

  protected onRowClick(row: StudentRow, event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('a, button') || document.getSelection()?.toString()) return;
    this.router.navigate(row.link);
  }
}
