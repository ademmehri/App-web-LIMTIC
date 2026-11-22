import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { RecordState } from '../../../../models/report.model';
import { DirectorService } from '../../../../services/director.service';
import { SiteSettingsService } from '../../../../services/site-settings.service';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { missingOf } from '../../../../report/section-cells';
import { Avatar } from '../../../ui/avatar/avatar';
import { StatusPill } from '../../../ui/status-pill/status-pill';
import { STATE_TONE } from '../section-table/section-table';
import { FormSection } from '../form-section/form-section';

const GRADE: Record<string, string> = { PR: 'Professeur', MC: 'Maître de conférences', MT: 'Maître technologue', MA: 'Maître assistant', TE: 'Technologue', AS: 'Assistant' };

/**
 * F1 « Identité de la structure » : lecture des paramètres généraux et de la direction (aucune seconde
 * saisie). Chaque carte renvoie vers l'écran où l'information se modifie.
 */
@Component({
  selector: 'app-structure-identity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Avatar, StatusPill, FormSection],
  templateUrl: './structure-identity.html',
  styleUrl: './structure-identity.css',
})
export class StructureIdentity {
  private readonly settings = inject(SiteSettingsService);

  readonly etat = input<RecordState | null>(null);
  readonly motif = input<string | null>(null);
  readonly canSubmit = input(false);
  readonly busy = input(false);

  readonly submit = output<void>();

  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly stateTone = STATE_TONE;
  protected readonly identity = this.settings.identity;
  protected readonly contact = this.settings.contact;
  protected readonly address = this.settings.address;
  protected readonly director = toSignal(inject(DirectorService).get().pipe(catchError(() => of(null))), { initialValue: undefined });

  protected readonly chief = computed(() => {
    const d = this.director();
    if (!d) return null;
    const c = d.chercheur;
    return { nom: `${c.prenom} ${c.nom}`, fonction: d.fonction, grade: GRADE[c.grade] ?? null, photo: c.photoUrl, email: c.liens.email ?? null };
  });

  /** Cellules F1 ; le code de la structure n'existe pas encore dans les paramètres (docs/backend-todo.md, Y-19). */
  protected readonly missing = computed(() => {
    const i = this.identity();
    return missingOf('F1', {
      denomination: i.nom || null, code: null, etablissement: i.etablissement || null, universite: i.universite || null, chef: this.chief()?.nom ?? null,
    });
  });
}
