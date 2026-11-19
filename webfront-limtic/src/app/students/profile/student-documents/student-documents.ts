import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { Loadable, dataOr } from '../../../researchers/loadable';
import { formatDate } from '../../../researchers/researcher-labels';
import { StudentDocument } from '../../../models/student.model';
import { DOCUMENT_LABEL, fileSize } from '../profile-labels';

/** Onglet « Documents » : documents publics uniquement (le service écarte les autres). */
@Component({
  selector: 'app-student-documents',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './student-documents.html',
  styleUrl: './student-documents.css',
})
export class StudentDocuments {
  readonly state = input.required<Loadable<StudentDocument[]>>();
  readonly isThesis = input(true);
  readonly retry = output<void>();

  protected readonly docs = computed(() => dataOr(this.state(), [] as StudentDocument[]).filter(d => d.public));
  protected readonly kindLabel = DOCUMENT_LABEL;
  protected readonly fileSize = fileSize;
  protected readonly formatDate = formatDate;
}
