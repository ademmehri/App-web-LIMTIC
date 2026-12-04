package org.projetweb.projetweb.service.rapport;

import org.projetweb.projetweb.model.FormulaireBase;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.LigneRapport;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.*;

/** Jeu de données fictif : lignes des rubriques construites à la main (aucune base). */
public class JeuFictif {

    public static final int ANNEE = 2026;

    public final Map<String, List<Source>> lignes = new LinkedHashMap<>();
    public final CampagneRapport campagne = new CampagneRapport();
    private long ids = 1;

    public JeuFictif() {
        Rubriques.ORDRE.forEach(c -> lignes.put(c, new ArrayList<>()));
        campagne.setAnnee(ANNEE);
        campagne.setEtape(EtapeCampagne.REVUE);
    }

    /** Ligne VALIDE ; {@code kv} : cellules clé, valeur, clé, valeur… */
    public <T extends FormulaireBase> T ajouter(String code, T entite, String... kv) {
        return ajouter(code, entite, StatutValidation.VALIDE, kv);
    }

    public <T extends FormulaireBase> T ajouter(String code, T entite, StatutValidation statut, String... kv) {
        ReflectionTestUtils.setField(entite, "id", ids++);
        entite.setStatutValidation(statut);
        entite.setAnneeReference(ANNEE);
        if (entite.getCreePar() == null) entite.setCreePar("auteur@limtic.tn");
        Map<String, String> cellules = LignesRapportService.cellules(kv);
        lignes.get(code).add(new Source(code, entite, code + " : " + cellules.values().stream()
                .filter(Objects::nonNull).findFirst().orElse("ligne"), cellules, null, null, null, null, null));
        return entite;
    }

    /** Ligne d'une donnée du site sans cycle propre (F1, F7, F9, F15, F16, F17). */
    public LigneRapport site(String code, StatutValidation statut, String... kv) {
        return ajouter(code, new LigneRapport(ANNEE, code, ids, "auteur@limtic.tn"), statut, kv);
    }

    public LigneRapport site(String code, String... kv) {
        return site(code, StatutValidation.VALIDE, kv);
    }

    public ControleRapport.Contexte contexte(Map<String, Long> valeurs, Map<String, Long> precedent) {
        return new ControleRapport.Contexte(ANNEE, campagne, lignes, valeurs, precedent, null);
    }
}
