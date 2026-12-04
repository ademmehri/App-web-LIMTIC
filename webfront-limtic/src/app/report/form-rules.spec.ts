import { rightsFor } from './campaign-rules';
import { identityInPreparation, rowPermissions } from './form-rules';

/** BUG-28 : même règle que GardeCampagne (back) — F1 par le directeur pendant la préparation. */
describe('rowPermissions — préparation de la campagne', () => {
  const dir = rightsFor('directeur');

  it('le directeur soumet puis valide F1 pendant la préparation', () => {
    expect(identityInPreparation('F1', 'directeur', 'PREPARATION')).toBe(true);
    expect(rowPermissions({ etat: 'BROUILLON', mienne: false }, dir, 'directeur', 'PREPARATION', false, true, 'F1').submit).toBe(true);
    const soumise = rowPermissions({ etat: 'SOUMIS', mienne: false }, dir, 'directeur', 'PREPARATION', false, true, 'F1');
    expect(soumise.validate).toBe(true);
    expect(soumise.edit).toBe(false);
  });

  it('aucune autre écriture pendant la préparation', () => {
    expect(identityInPreparation('F1', 'super-admin', 'PREPARATION')).toBe(false);
    expect(identityInPreparation('F3', 'directeur', 'PREPARATION')).toBe(false);
    expect(identityInPreparation('F1', 'directeur', 'SAISIE')).toBe(false);
    const f3 = rowPermissions({ etat: 'BROUILLON', mienne: true }, dir, 'directeur', 'PREPARATION', false, false, 'F3');
    expect(f3.submit || f3.validate || f3.edit).toBe(false);
  });
});
