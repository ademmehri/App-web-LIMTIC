package org.projetweb.projetweb.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ImportRecordRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.Year;
import java.util.List;

/** Accès aux fiches importées (marquage, annulation) dans des transactions courtes. */
@Service
@RequiredArgsConstructor
@Transactional
public class ImportPersistence {

    private static final List<Class<? extends FormulaireBase>> TYPES =
            List.of(Doctorant.class, Masterien.class, CadreEquivalent.class);

    @PersistenceContext
    private EntityManager em;

    private final ImportRecordRepository imports;

    public ImportRecord creerImport(String fichier, String type, String auteur, String statut) {
        ImportRecord r = new ImportRecord();
        r.setFichier(fichier);
        r.setType(type);
        r.setAuteur(auteur);
        r.setStatutFiches(statut);
        return imports.save(r);
    }

    public void terminer(Long importId, int creees, int rejetees) {
        ImportRecord r = imports.findById(importId).orElseThrow();
        r.setCreees(creees);
        r.setRejetees(rejetees);
        imports.save(r);
    }

    /** Rattache la fiche à l'import et lui donne son statut (validée par l'administration ou brouillon). */
    public void marquer(Class<? extends FormulaireBase> cls, Long id, Long importId, boolean valider, String acteur) {
        FormulaireBase f = em.find(cls, id);
        if (f == null) return;
        f.setImportId(importId);
        if (f.getAnneeReference() == null) f.setAnneeReference(Year.now().getValue());
        if (valider) {
            f.setStatutValidation(StatutValidation.VALIDE);
            f.setValidePar(acteur);
            f.setValideLe(LocalDateTime.now());
        } else {
            f.setStatutValidation(StatutValidation.BROUILLON);
        }
    }

    public ImportRecord trouver(Long importId) {
        return imports.findById(importId).orElse(null);
    }

    /** Supprime les fiches créées par l'import ; renvoie leur nombre. */
    public int annuler(Long importId) {
        int n = 0;
        for (Class<? extends FormulaireBase> cls : TYPES) {
            List<? extends FormulaireBase> fiches = em
                    .createQuery("select x from " + cls.getSimpleName() + " x where x.importId = :i", cls)
                    .setParameter("i", importId).getResultList();
            for (FormulaireBase f : fiches) {
                if (f.getStatutValidation() == StatutValidation.VERROUILLE) {
                    throw new IllegalStateException("Des fiches de cet import sont verrouillées par une campagne clôturée.");
                }
            }
            for (FormulaireBase f : fiches) {
                em.remove(f);
                n++;
            }
        }
        em.flush();
        ImportRecord r = imports.findById(importId).orElseThrow();
        r.setAnnule(true);
        imports.save(r);
        return n;
    }
}
