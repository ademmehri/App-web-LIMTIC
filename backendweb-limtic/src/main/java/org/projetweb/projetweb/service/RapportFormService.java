package org.projetweb.projetweb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;

import org.projetweb.projetweb.model.Campagne;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.RapportForm;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.CampagneRepository;
import org.projetweb.projetweb.repository.RapportFormRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.AuditService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** Formulaires F2 (résumé) et F18 (budget). */
@Service
@RequiredArgsConstructor
@Transactional
public class RapportFormService {

    private static final List<String> RUBRIQUES_BUDGET = List.of(
            "Fonctionnement", "Équipement", "Missions et déplacements",
            "Publications et édition", "Manifestations scientifiques", "Autres");

    private final RapportFormRepository forms;
    private final CampagneRepository campagnes;
    private final ObjectMapper mapper;
    private final AuditService audit;

    // ─── F2 ────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> resume(int annee) {
        Map<String, String> c = contenu(annee, "F2");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("historique", c.getOrDefault("historique", ""));
        m.put("thematiques", c.getOrDefault("thematiques", ""));
        m.put("bilan", c.getOrDefault("bilan", ""));
        meta(m, forms.findByAnneeAndCode(annee, "F2").orElse(null));
        return m;
    }

    public Map<String, Object> enregistrerResume(int annee, Map<String, Object> body, Compte acteur) {
        exigerSaisie(annee, acteur);
        Map<String, String> c = new LinkedHashMap<>();
        for (String k : List.of("historique", "thematiques", "bilan")) {
            Object v = body.get(k);
            c.put(k, v == null ? "" : String.valueOf(v));
        }
        boolean soumettre = Boolean.TRUE.equals(body.get("soumettre"));
        if (soumettre && c.values().stream().anyMatch(String::isBlank)) {
            throw new IllegalArgumentException("Les trois parties du résumé sont obligatoires pour soumettre.");
        }
        sauver(annee, "F2", c, soumettre, acteur);
        return resume(annee);
    }

    // ─── F18 ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> budget(int annee) {
        RapportForm f = forms.findByAnneeAndCode(annee, "F18").orElse(null);
        List<Map<String, Object>> lignes = f == null ? List.of() : lire(f, new TypeReference<List<Map<String, Object>>>() {});
        if (lignes.isEmpty()) {
            lignes = new ArrayList<>();
            for (String r : RUBRIQUES_BUDGET) {
                Map<String, Object> l = new LinkedHashMap<>();
                l.put("rubrique", r);
                l.put("alloue", null);
                l.put("engage", null);
                lignes.add(l);
            }
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("lignes", lignes);
        LocalDate arrete = campagnes.findByAnnee(annee).map(Campagne::getArreteBudget).orElse(null);
        m.put("arrete", arrete == null ? LocalDate.of(annee, 10, 31).toString() : arrete.toString());
        meta(m, f);
        return m;
    }

    public Map<String, Object> enregistrerBudget(int annee, Map<String, Object> body, Compte acteur) {
        exigerSaisie(annee, acteur);
        if (!AdminAccess.canValidateReport(acteur)) {
            throw new AccessDeniedException("La saisie du budget est réservée à l'administration.");
        }
        Object brut = body.get("lignes");
        if (!(brut instanceof List<?> liste)) throw new IllegalArgumentException("Lignes de budget manquantes.");
        List<Map<String, Object>> lignes = new ArrayList<>();
        for (Object o : liste) {
            if (!(o instanceof Map<?, ?> src)) continue;
            Map<String, Object> l = new LinkedHashMap<>();
            Object rub = src.get("rubrique");
            if (rub == null || String.valueOf(rub).isBlank()) throw new IllegalArgumentException("Rubrique de budget vide.");
            l.put("rubrique", String.valueOf(rub));
            l.put("alloue", montant(src.get("alloue")));
            l.put("engage", montant(src.get("engage")));
            lignes.add(l);
        }
        boolean soumettre = Boolean.TRUE.equals(body.get("soumettre"));
        if (soumettre && lignes.stream().anyMatch(l -> l.get("alloue") == null || l.get("engage") == null)) {
            throw new IllegalArgumentException("Tous les montants alloués et engagés sont obligatoires pour soumettre.");
        }
        sauver(annee, "F18", lignes, soumettre, acteur);
        return budget(annee);
    }

    private static Double montant(Object o) {
        if (o == null || String.valueOf(o).isBlank()) return null;
        double d = Double.parseDouble(String.valueOf(o).replace(',', '.'));
        if (d < 0) throw new IllegalArgumentException("Un montant ne peut pas être négatif.");
        return d;
    }

    // ─── Commun ────────────────────────────────────────────────────────────

    private void sauver(int annee, String code, Object contenu, boolean soumettre, Compte acteur) {
        RapportForm f = forms.findByAnneeAndCode(annee, code).orElseGet(() -> {
            RapportForm n = new RapportForm();
            n.setAnnee(annee);
            n.setCode(code);
            return n;
        });
        try {
            f.setContenu(mapper.writeValueAsString(contenu));
        } catch (Exception e) {
            throw new IllegalStateException("Contenu illisible.", e);
        }
        f.setEtat(soumettre ? StatutValidation.SOUMIS : StatutValidation.BROUILLON);
        f.setMotif(null);
        f.setValidePar(null);
        f.setValideLe(null);
        f.setMisAJourPar(acteur.getEmail());
        f.setMisAJourLe(LocalDateTime.now());
        forms.save(f);
        audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", f.getId(),
                "Formulaire " + code + " (" + annee + ")" + (soumettre ? " soumis" : " enregistré"), null);
    }

    private void exigerSaisie(int annee, Compte acteur) {
        Campagne c = campagnes.findByAnnee(annee).orElse(null);
        if (c != null && c.isVerrouillee()) {
            throw new IllegalArgumentException("Campagne clôturée : lecture seule.");
        }
        if (acteur == null) throw new AccessDeniedException("Authentification requise.");
    }

    private Map<String, String> contenu(int annee, String code) {
        return forms.findByAnneeAndCode(annee, code)
                .map(f -> lire(f, new TypeReference<Map<String, String>>() {}))
                .orElse(Map.of());
    }

    private <T> T lire(RapportForm f, TypeReference<T> type) {
        try {
            if (f.getContenu() == null || f.getContenu().isBlank()) {
                return mapper.readValue(type.getType().getTypeName().contains("List") ? "[]" : "{}", type);
            }
            return mapper.readValue(f.getContenu(), type);
        } catch (Exception e) {
            throw new IllegalStateException("Contenu du formulaire illisible.", e);
        }
    }

    /** État tel que le voit le frontend : un brouillon avec motif est « REJETE ». */
    public static String etat(RapportForm f) {
        if (f == null) return "BROUILLON";
        if (f.getEtat() == StatutValidation.BROUILLON && f.getMotif() != null && !f.getMotif().isBlank()) return "REJETE";
        return f.getEtat().name();
    }

    private void meta(Map<String, Object> m, RapportForm f) {
        m.put("etat", etat(f));
        m.put("motif", f == null ? null : f.getMotif());
        m.put("misAJourPar", f == null ? null : f.getMisAJourPar());
        m.put("misAJourLe", f == null || f.getMisAJourLe() == null ? null : f.getMisAJourLe().toString());
    }

    /** Lecture du contenu pour la génération des documents. */
    @Transactional(readOnly = true)
    public Map<String, String> contenuResume(int annee) {
        return contenu(annee, "F2");
    }

    /** Verrouille (ou rouvre) les formulaires de l'année, à la clôture (ou à la réouverture). */
    public void verrouiller(int annee, boolean verrouiller) {
        for (RapportForm f : forms.findByAnnee(annee)) {
            if (verrouiller && f.getEtat() == StatutValidation.VALIDE) f.setEtat(StatutValidation.VERROUILLE);
            if (!verrouiller && f.getEtat() == StatutValidation.VERROUILLE) f.setEtat(StatutValidation.VALIDE);
        }
    }
}
