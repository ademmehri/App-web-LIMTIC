package org.projetweb.projetweb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Campagne;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.CampagneRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.AuditService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** Lignes de saisie propres au rapport : F8 ouvrages, F10 brevets, F11 obtentions végétales. */
@Service
@RequiredArgsConstructor
@Transactional
public class RapportLigneService {

    public static final String CATEGORIE = "rapport";
    public static final List<String> CODES = List.of("F8", "F10", "F11");

    /** Champs de chaque rubrique : clé → libellé, obligatoire. */
    private record Champ(String cle, String libelle, boolean requis) {}

    private static final Map<String, List<Champ>> CHAMPS = Map.of(
            "F8", List.of(new Champ("titre", "Titre", true), new Champ("auteurs", "Auteurs", true),
                    new Champ("editeur", "Éditeur", true), new Champ("edition", "Édition", false),
                    new Champ("annee", "Année", true), new Champ("isbn", "ISBN", true)),
            "F10", List.of(new Champ("titre", "Titre", true), new Champ("inventeurs", "Inventeurs", true),
                    new Champ("office", "Office", true), new Champ("numero", "Numéro de dépôt", true),
                    new Champ("date", "Date de dépôt", true), new Champ("statut", "Statut", true)),
            "F11", List.of(new Champ("denomination", "Dénomination", true), new Champ("espece", "Espèce", true),
                    new Champ("obtenteurs", "Obtenteurs", true), new Champ("numero", "Numéro", true),
                    new Champ("date", "Date", true)));

    private final RapportLigneRepository lignes;
    private final CampagneRepository campagnes;
    private final ObjectMapper mapper;
    private final AuditService audit;

    // ─── Écriture ──────────────────────────────────────────────────────────

    public Map<String, Object> creer(String code, int annee, Map<String, Object> brut, Compte acteur) {
        exigerCode(code);
        exigerOuverte(annee);
        RapportLigne l = new RapportLigne();
        l.setAnnee(annee);
        l.setCode(code);
        l.setCreePar(acteur.getEmail());
        ecrire(l, valider(code, annee, brut));
        lignes.save(l);
        audit.enregistrer(acteur, "CREATION", "RAPPORT", l.getId(), intitule(l), null);
        return rangee(l, acteur);
    }

    public Map<String, Object> modifier(String code, Long id, Map<String, Object> brut, Compte acteur) {
        RapportLigne l = trouver(code, id);
        exigerOuverte(l.getAnnee());
        exigerProprietaireOuValideur(l, acteur);
        if (l.getEtat() == StatutValidation.VERROUILLE) throw new IllegalArgumentException("Ligne verrouillée.");
        ecrire(l, valider(code, l.getAnnee(), brut));
        l.setEtat(StatutValidation.BROUILLON);   // toute modification repasse en brouillon
        l.setMotif(null);
        l.setSoumisLe(null);
        l.setValidePar(null);
        l.setValideLe(null);
        lignes.save(l);
        audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", l.getId(), intitule(l), null);
        return rangee(l, acteur);
    }

    public void supprimer(String code, Long id, Compte acteur) {
        RapportLigne l = trouver(code, id);
        exigerOuverte(l.getAnnee());
        exigerProprietaireOuValideur(l, acteur);
        if (l.getEtat() == StatutValidation.VERROUILLE) throw new IllegalArgumentException("Ligne verrouillée.");
        String lib = intitule(l);
        lignes.delete(l);
        audit.enregistrer(acteur, "SUPPRESSION", "RAPPORT", id, lib, null);
    }

    /** Soumission, validation ou rejet d'une ligne (identifiant « rapport:ID »). */
    public Map<String, Object> changerEtat(Long id, String etat, String motif, Compte acteur) {
        RapportLigne l = lignes.findById(id).orElseThrow(() -> new ResourceNotFoundException("Ligne", id));
        exigerOuverte(l.getAnnee());
        switch (etat) {
            case "SOUMIS" -> {
                exigerProprietaireOuValideur(l, acteur);
                if (l.getEtat() != StatutValidation.BROUILLON) throw new IllegalArgumentException("Seul un brouillon peut être soumis.");
                l.setEtat(StatutValidation.SOUMIS);
                l.setSoumisLe(LocalDateTime.now());
                l.setMotif(null);
            }
            case "VALIDE" -> {
                exigerValideur(acteur);
                if (l.getEtat() != StatutValidation.SOUMIS) throw new IllegalArgumentException("Seule une ligne soumise peut être validée.");
                l.setEtat(StatutValidation.VALIDE);
                l.setValidePar(acteur.getEmail());
                l.setValideLe(LocalDateTime.now());
                l.setMotif(null);
            }
            case "BROUILLON", "REJETE" -> {
                exigerValideur(acteur);
                if (l.getEtat() != StatutValidation.SOUMIS) throw new IllegalArgumentException("Seule une ligne soumise peut être rejetée.");
                if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
                l.setEtat(StatutValidation.BROUILLON);
                l.setMotif(motif.trim());
            }
            default -> throw new IllegalArgumentException("État inconnu : " + etat);
        }
        lignes.save(l);
        audit.enregistrer(acteur, "VALIDE".equals(etat) ? "VALIDATION" : "SOUMIS".equals(etat) ? "MODIFICATION" : "REJET",
                "RAPPORT", l.getId(), intitule(l) + " → " + etat, motif);
        return enregistrement(l, acteur);
    }

    public void verrouiller(int annee, boolean verrouiller) {
        for (RapportLigne l : lignes.findByAnnee(annee)) {
            if (verrouiller && l.getEtat() == StatutValidation.VALIDE) l.setEtat(StatutValidation.VERROUILLE);
            if (!verrouiller && l.getEtat() == StatutValidation.VERROUILLE) l.setEtat(StatutValidation.VALIDE);
        }
    }

    // ─── Lecture ───────────────────────────────────────────────────────────

    /** Lignes d'une rubrique, au format « SectionRow ». */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> rangees(int annee, String code, boolean mine, Compte moi) {
        boolean limiter = mine || !AdminAccess.canValidateReport(moi);
        List<Map<String, Object>> out = new ArrayList<>();
        for (RapportLigne l : lignes.findByAnneeAndCodeOrderByIdAsc(annee, code)) {
            Map<String, Object> r = rangee(l, moi);
            if (limiter && !Boolean.TRUE.equals(r.get("mienne"))) continue;
            out.add(r);
        }
        return out;
    }

    /** Toutes les lignes de l'année, au format « ReportRecord » (validation, tâches). */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> enregistrements(int annee, Compte moi) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (RapportLigne l : lignes.findByAnnee(annee)) out.add(enregistrement(l, moi));
        return out;
    }

    /** Valeurs des lignes validées, pour les documents. */
    @Transactional(readOnly = true)
    public List<Map<String, String>> valides(int annee, String code) {
        List<Map<String, String>> out = new ArrayList<>();
        for (RapportLigne l : lignes.findByAnneeAndCodeOrderByIdAsc(annee, code)) {
            if (l.getEtat() == StatutValidation.VALIDE || l.getEtat() == StatutValidation.VERROUILLE) out.add(lire(l));
        }
        return out;
    }

    /** [total, validées, soumises, brouillons, rejetées, miennes]. */
    @Transactional(readOnly = true)
    public int[] compteurs(int annee, String code, Compte moi) {
        int[] n = new int[6];
        for (RapportLigne l : lignes.findByAnneeAndCodeOrderByIdAsc(annee, code)) {
            n[0]++;
            switch (l.getEtat()) {
                case VALIDE, VERROUILLE -> n[1]++;
                case SOUMIS -> n[2]++;
                default -> { if (l.getMotif() != null && !l.getMotif().isBlank()) n[4]++; else n[3]++; }
            }
            if (moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(l.getCreePar())) n[5]++;
        }
        return n;
    }

    /** Nombre de lignes validées comptées dans l'année (récapitulatif II-2, II-4, II-5). */
    @Transactional(readOnly = true)
    public int compterValidees(int annee, String code) {
        int n = 0;
        for (Map<String, String> v : valides(annee, code)) {
            String champ = "F8".equals(code) ? v.get("annee") : v.get("date");
            if (champ != null && champ.length() >= 4 && champ.startsWith(String.valueOf(annee))) n++;
        }
        return n;
    }

    // ─── Formats de réponse ────────────────────────────────────────────────

    private Map<String, Object> rangee(RapportLigne l, Compte moi) {
        Map<String, String> v = lire(l);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", CATEGORIE + ":" + l.getId());
        m.put("code", l.getCode());
        m.put("intitule", intitule(l));
        m.put("cellules", new LinkedHashMap<String, Object>(v));
        m.put("valeurs", new LinkedHashMap<String, Object>(v));
        m.put("etat", etat(l));
        m.put("auteur", l.getCreePar() == null ? "" : l.getCreePar());
        m.put("creeLe", l.getCreeLe() == null ? "" : l.getCreeLe().toString());
        m.put("soumisLe", l.getSoumisLe() == null ? null : l.getSoumisLe().toString());
        m.put("validePar", l.getValidePar());
        m.put("valideLe", l.getValideLe() == null ? null : l.getValideLe().toString());
        m.put("motif", etat(l).equals("REJETE") ? l.getMotif() : null);
        m.put("mienne", moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(l.getCreePar()));
        m.put("origine", null);
        m.put("pieceJointe", null);
        m.put("annee", l.getAnnee());
        return m;
    }

    private Map<String, Object> enregistrement(RapportLigne l, Compte moi) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", CATEGORIE + ":" + l.getId());
        m.put("section", l.getCode());
        m.put("intitule", intitule(l));
        m.put("personne", null);
        m.put("axe", null);
        m.put("auteur", l.getCreePar() == null ? "" : l.getCreePar());
        m.put("etat", etat(l));
        m.put("creeLe", l.getCreeLe() == null ? "" : l.getCreeLe().toString());
        m.put("soumisLe", l.getSoumisLe() == null ? null : l.getSoumisLe().toString());
        m.put("valideLe", l.getValideLe() == null ? null : l.getValideLe().toString());
        m.put("motif", etat(l).equals("REJETE") ? l.getMotif() : null);
        m.put("mienne", moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(l.getCreePar()));
        m.put("validePar", l.getValidePar());
        m.put("pieceJointe", null);
        return m;
    }

    private static String etat(RapportLigne l) {
        if (l.getEtat() == StatutValidation.BROUILLON && l.getMotif() != null && !l.getMotif().isBlank()) return "REJETE";
        return l.getEtat().name();
    }

    private String intitule(RapportLigne l) {
        Map<String, String> v = lire(l);
        return switch (l.getCode()) {
            case "F8" -> "Ouvrage : " + v.getOrDefault("titre", "#" + l.getId());
            case "F10" -> "Brevet : " + v.getOrDefault("titre", "#" + l.getId());
            default -> "Obtention végétale : " + v.getOrDefault("denomination", "#" + l.getId());
        };
    }

    // ─── Validation des valeurs ────────────────────────────────────────────

    private Map<String, String> valider(String code, int annee, Map<String, Object> brut) {
        Map<String, Object> src = brut;
        if (brut != null && brut.get("valeurs") instanceof Map<?, ?> m) {
            Map<String, Object> copie = new LinkedHashMap<>();
            m.forEach((k, x) -> copie.put(String.valueOf(k), x));
            src = copie;
        }
        if (src == null) throw new IllegalArgumentException("Aucune valeur transmise.");
        Map<String, String> v = new LinkedHashMap<>();
        List<String> manquants = new ArrayList<>();
        for (Champ c : CHAMPS.get(code)) {
            Object o = src.get(c.cle());
            String s = o == null ? "" : String.valueOf(o).trim();
            if (s.isEmpty()) {
                if (c.requis()) manquants.add(c.libelle());
                continue;
            }
            if (s.length() > 500) throw new IllegalArgumentException(c.libelle() + " : 500 caractères au plus.");
            v.put(c.cle(), s);
        }
        if (!manquants.isEmpty()) throw new IllegalArgumentException("Champs obligatoires : " + String.join(", ", manquants) + ".");
        if ("F8".equals(code)) {
            String an = v.get("annee");
            if (!an.matches("\\d{4}") || Integer.parseInt(an) < 1900 || Integer.parseInt(an) > annee + 1) {
                throw new IllegalArgumentException("Année invalide.");
            }
            String isbn = v.get("isbn").replace("-", "").replace(" ", "");
            if (!isbn.matches("\\d{9}[\\dXx]|\\d{13}")) throw new IllegalArgumentException("ISBN invalide : 10 ou 13 chiffres.");
        }
        if ("F10".equals(code) || "F11".equals(code)) {
            try {
                LocalDate.parse(v.get("date"));
            } catch (Exception e) {
                throw new IllegalArgumentException("Date invalide (format AAAA-MM-JJ).");
            }
        }
        return v;
    }

    private void ecrire(RapportLigne l, Map<String, String> v) {
        try {
            l.setValeurs(mapper.writeValueAsString(v));
        } catch (Exception e) {
            throw new IllegalStateException("Valeurs illisibles.", e);
        }
    }

    private Map<String, String> lire(RapportLigne l) {
        try {
            if (l.getValeurs() == null || l.getValeurs().isBlank()) return new LinkedHashMap<>();
            return mapper.readValue(l.getValeurs(), new TypeReference<LinkedHashMap<String, String>>() {});
        } catch (Exception e) {
            throw new IllegalStateException("Valeurs illisibles.", e);
        }
    }

    // ─── Droits ────────────────────────────────────────────────────────────

    private static void exigerCode(String code) {
        if (!CODES.contains(code)) throw new IllegalArgumentException("Saisie non prévue pour la rubrique " + code + ".");
    }

    private void exigerOuverte(int annee) {
        Campagne c = campagnes.findByAnnee(annee)
                .orElseThrow(() -> new IllegalArgumentException("Aucune campagne pour " + annee + "."));
        if (c.isVerrouillee()) throw new IllegalArgumentException("Campagne clôturée : lecture seule.");
        if (c.getStatut() == Campagne.Statut.PREPARATION) throw new IllegalArgumentException("La saisie n'est pas encore ouverte.");
    }

    private static void exigerValideur(Compte acteur) {
        if (!AdminAccess.canValidateReport(acteur)) throw new AccessDeniedException("Droit de validation requis.");
    }

    private static void exigerProprietaireOuValideur(RapportLigne l, Compte acteur) {
        boolean proprietaire = acteur != null && acteur.getEmail() != null && acteur.getEmail().equalsIgnoreCase(l.getCreePar());
        if (!proprietaire && !AdminAccess.canValidateReport(acteur)) {
            throw new AccessDeniedException("Cette ligne appartient à un autre membre.");
        }
    }

    private RapportLigne trouver(String code, Long id) {
        exigerCode(code);
        RapportLigne l = lignes.findById(id).orElseThrow(() -> new ResourceNotFoundException("Ligne", id));
        if (!l.getCode().equals(code)) throw new ResourceNotFoundException("Ligne", id);
        return l;
    }
}
