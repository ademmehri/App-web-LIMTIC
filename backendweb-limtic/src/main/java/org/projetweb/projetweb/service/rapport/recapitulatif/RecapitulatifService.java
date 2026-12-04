package org.projetweb.projetweb.service.rapport.recapitulatif;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.service.GradeCorpsService;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.projetweb.projetweb.service.rapport.LignesRapportService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.projetweb.projetweb.service.rapport.recapitulatif.CalculRecapitulatif.Valeur;
import org.projetweb.projetweb.service.site.ParametreStore;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Récapitulatif calculé (I-1 à III-3) : valeurs de l'année sur les lignes validées, valeurs N-1 figées à la
 * clôture de la campagne précédente, éléments comptés et règle de calcul de chaque ligne ; export CSV / XLSX ;
 * correspondance indexation → « publication impactée ».
 */
@Service
@Transactional
public class RecapitulatifService {

    /** Clé des correspondances du rapport dans les paramètres du site. */
    public static final String CLE_CORRESPONDANCES = "rapport.correspondances";

    /** Correspondances enregistrées (le grade → corps est la table grade_corps d'Iheb). */
    public record CorrespondancesEnregistrees(List<String> indexationsImpactees) {}

    /** Calcul d'une année : valeurs détaillées et valeurs N-1 ({@code null} sans campagne précédente clôturée). */
    public record Calcul(Map<String, Valeur> detail, Map<String, Long> valeurs, Map<String, Long> precedent) {}

    private final LignesRapportService lignes;
    private final CampagneRapportRepository campagnes;
    private final ParametreStore store;
    private final GradeCorpsService gradeCorps;
    private final JournalRapport journal;
    private final ObjectMapper json;

    public RecapitulatifService(LignesRapportService lignes, CampagneRapportRepository campagnes, ParametreStore store,
                                GradeCorpsService gradeCorps, JournalRapport journal, ObjectMapper json) {
        this.lignes = lignes;
        this.campagnes = campagnes;
        this.store = store;
        this.gradeCorps = gradeCorps;
        this.journal = journal;
        this.json = json;
    }

    // ─── Calcul ────────────────────────────────────────────────────────────

    public Calcul calculer(int annee, Map<String, List<Source>> toutes) {
        Map<String, Valeur> d = CalculRecapitulatif.calculer(annee, toutes, correspondancesCalcul());
        return new Calcul(d, CalculRecapitulatif.valeurs(d), precedent(annee));
    }

    public Recapitulatif recapitulatif(int annee) {
        lignes.campagne(annee);
        Calcul c = calculer(annee, lignes.toutes(annee));
        List<LigneRecap> l = LignesRecapitulatif.TOUTES.stream().map(x -> {
            Valeur v = c.detail().get(x.cle());
            return new LigneRecap(x.code(), x.partie(), x.intitule(), x.cle(), x.section(), x.regle(), v.valeur(),
                    c.precedent() == null ? null : c.precedent().get(x.cle()),
                    v.elements().stream().map(e -> new ElementCompte(e.ligne(), e.libelle())).toList());
        }).toList();
        return new Recapitulatif(annee, "serveur", LocalDateTime.now(), c.valeurs(), c.precedent(), l, null);
    }

    /** Valeurs N-1 : récapitulatif figé à la clôture de la campagne précédente. */
    public Map<String, Long> precedent(int annee) {
        return campagnes.findByAnnee(annee - 1).map(CampagneRapport::getRecapitulatifCloture).map(this::lireValeurs)
                .orElse(null);
    }

    /** Fige les valeurs à la clôture (appelé par la campagne). */
    public void figer(CampagneRapport c, Map<String, Long> valeurs) {
        try {
            c.setRecapitulatifCloture(json.writeValueAsString(valeurs));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, Long> lireValeurs(String s) {
        try {
            return json.readValue(s, new TypeReference<LinkedHashMap<String, Long>>() {});
        } catch (JsonProcessingException e) {
            return null;
        }
    }

    // ─── Correspondances ───────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Correspondances correspondances() {
        return new Correspondances(indexations(), gradeCorps.lister().stream()
                .map(g -> new GradeCorps(g.getGrade(), g.getCorps() == null ? null : g.getCorps().name())).toList());
    }

    public Correspondances modifierCorrespondances(CorrespondancesRequest r, Compte auteur) {
        List<String> l = r.indexationsImpactees() == null ? List.of()
                : r.indexationsImpactees().stream().map(String::trim).filter(x -> !x.isEmpty()).distinct().toList();
        store.ecrire(CLE_CORRESPONDANCES, new CorrespondancesEnregistrees(l), auteur);
        journal.enregistrer("CORRESPONDANCES", 0, "indexations", auteur, String.join(", ", l), false);
        return correspondances();
    }

    private List<String> indexations() {
        return store.lire(CLE_CORRESPONDANCES, CorrespondancesEnregistrees.class,
                () -> new CorrespondancesEnregistrees(CalculRecapitulatif.Correspondances.INDEXATIONS_DEFAUT))
                .indexationsImpactees();
    }

    private CalculRecapitulatif.Correspondances correspondancesCalcul() {
        return new CalculRecapitulatif.Correspondances(new LinkedHashSet<>(indexations()),
                LignesRapportService.CHAPITRES_DISPONIBLES);
    }

    // ─── Export ────────────────────────────────────────────────────────────

    public record Fichier(String nom, String type, byte[] contenu) {}

    /** Mêmes colonnes que l'écran, plus la règle de calcul. */
    public Fichier exporter(int annee, String format) {
        Recapitulatif r = recapitulatif(annee);
        journal.enregistrer("EXPORT", annee, "récapitulatif " + format, null, null, false);
        List<List<String>> t = new ArrayList<>();
        t.add(List.of("Code", "Partie", "Intitulé", "Rubrique", "Valeur " + annee, "Valeur " + (annee - 1), "Écart",
                "Règle de calcul"));
        for (LigneRecap l : r.lignes()) {
            String ecart = l.valeur() == null || l.precedent() == null ? "" : signe(l.valeur() - l.precedent());
            t.add(List.of(l.code(), l.partie(), l.intitule(), l.section(), l.valeur() == null ? "—" : l.valeur().toString(),
                    l.precedent() == null ? "—" : l.precedent().toString(), ecart, l.regle()));
        }
        String base = "LIMTIC_Recapitulatif_" + annee;
        return switch (format == null ? "" : format.toLowerCase(Locale.ROOT)) {
            case "csv" -> new Fichier(base + ".csv", "text/csv;charset=UTF-8", csv(t));
            case "xlsx" -> new Fichier(base + ".xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    ClasseurXlsx.ecrire("Récapitulatif " + annee, t));
            default -> throw new IllegalArgumentException("Format attendu : csv ou xlsx.");
        };
    }

    private static String signe(long d) {
        return d > 0 ? "+" + d : d < 0 ? "−" + (-d) : "=";
    }

    /** CSV Excel français : BOM UTF-8, séparateur « ; », guillemets doublés. */
    static byte[] csv(List<List<String>> t) {
        StringBuilder sb = new StringBuilder("﻿");
        for (List<String> ligne : t) {
            sb.append(String.join(";", ligne.stream().map(RecapitulatifService::champ).toList())).append("\r\n");
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String champ(String v) {
        String s = v == null ? "" : v;
        // Neutralise les formules (=, +, -, @) à l'ouverture dans un tableur.
        if (!s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0 && !s.matches("[+−-]?\\d+")) s = "'" + s;
        return s.contains(";") || s.contains("\"") || s.contains("\n") ? "\"" + s.replace("\"", "\"\"") + "\"" : s;
    }
}
