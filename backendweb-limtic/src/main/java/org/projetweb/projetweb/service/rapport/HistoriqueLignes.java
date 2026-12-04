package org.projetweb.projetweb.service.rapport;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.FormulaireBase;
import org.projetweb.projetweb.model.rapport.EvenementLigne;
import org.projetweb.projetweb.model.rapport.EvenementLigne.Type;
import org.projetweb.projetweb.repository.rapport.EvenementLigneRepository;
import org.springframework.stereotype.Component;

import java.util.List;

/** Écrit et lit l'historique des lignes du rapport (une entrée par action du cycle de validation). */
@Component
public class HistoriqueLignes {

    private final EvenementLigneRepository repository;

    public HistoriqueLignes(EvenementLigneRepository repository) {
        this.repository = repository;
    }

    public void ajouter(String categorie, FormulaireBase f, Type type, Compte acteur, String motif) {
        if (f == null || f.getId() == null) return;
        repository.save(new EvenementLigne(categorie, f.getId(), f.getAnneeReference(), type,
                JournalRapport.nomAffiche(acteur), acteur == null ? null : acteur.getEmail(),
                motif == null || motif.isBlank() ? null : motif.trim()));
    }

    public List<EvenementLigne> de(String categorie, Long id) {
        return repository.findByCategorieAndRefIdOrderByDateAscIdAsc(categorie, id);
    }

    public List<EvenementLigne> annee(int annee) {
        return repository.findByAnneeOrderByDateAscIdAsc(annee);
    }
}
