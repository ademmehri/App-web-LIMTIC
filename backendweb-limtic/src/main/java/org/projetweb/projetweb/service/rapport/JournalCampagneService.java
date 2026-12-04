package org.projetweb.projetweb.service.rapport;

import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EvenementLigne;
import org.projetweb.projetweb.model.rapport.JalonCampagne;
import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Activité récente d'une campagne (BUG-31, {@code GET /api/report/{année}/events}, format {@code ReportEvent} du
 * front) : saisies, validations et rejets de lignes, générations du document et changements d'étape, du plus
 * récent au plus ancien.
 */
@Service
public class JournalCampagneService {

    public static final int MAX = 30;

    public record EvenementRapport(String id, String type, String libelle, String auteur, LocalDateTime date) {}

    private final CampagneService campagnes;
    private final LignesRapportService lignes;
    private final RapportGenereRepository generes;

    public JournalCampagneService(CampagneService campagnes, LignesRapportService lignes, RapportGenereRepository generes) {
        this.campagnes = campagnes;
        this.lignes = lignes;
        this.generes = generes;
    }

    @Transactional
    public List<EvenementRapport> evenements(int annee) {
        CampagneRapport c = campagnes.exiger(annee);
        Map<String, String> intitules = new HashMap<>();
        lignes.toutes(annee).values().forEach(l -> l.forEach((Source s) -> intitules.put(s.id(), s.code() + " · " + s.intitule())));

        List<EvenementRapport> out = new ArrayList<>();
        for (EvenementLigne ev : lignes.contexte(annee, null).evenementsAnnee()) {
            String type = switch (ev.getType()) {
                case SOUMIS -> "SAISIE";
                case VALIDE -> "VALIDATION";
                case REJETE -> "REJET";
                default -> null;
            };
            if (type == null || ev.getDate() == null) continue;
            String ligne = intitules.getOrDefault(ev.getCategorie() + "-" + ev.getRefId(), "Ligne du rapport");
            String libelle = switch (type) {
                case "SAISIE" -> "Ligne soumise : " + ligne;
                case "VALIDATION" -> "Ligne validée : " + ligne;
                default -> "Ligne rejetée : " + ligne + (ev.getMotif() == null ? "" : " (" + ev.getMotif() + ")");
            };
            out.add(new EvenementRapport("ligne-" + ev.getId(), type, libelle, nz(ev.getAuteur()), ev.getDate()));
        }
        for (RapportGenere g : generes.findByAnneeOrderByDateDesc(annee)) {
            if (g.getDate() == null) continue;
            out.add(new EvenementRapport("generation-" + g.getId(), "GENERATION",
                    "Document généré : " + g.getNom() + (g.isAvecCin() ? " (avec CIN)" : ""), nz(g.getAuteur()), g.getDate()));
        }
        int i = 0;
        for (JalonCampagne j : c.getHistorique()) {
            i++;
            if (j.getDate() == null || j.getEtape() == null) continue;
            String libelle = "Campagne : étape « " + etape(j.getEtape().name()) + " »" + (j.isForce() ? " (passage forcé)" : "");
            out.add(new EvenementRapport("campagne-" + i, "CAMPAGNE", libelle, nz(j.getAuteur()), j.getDate()));
        }
        out.sort(Comparator.comparing(EvenementRapport::date).reversed());
        return out.size() > MAX ? out.subList(0, MAX) : out;
    }

    private static String etape(String e) {
        return switch (e) {
            case "PREPARATION" -> "préparation";
            case "SAISIE" -> "saisie";
            case "REVUE" -> "revue";
            case "CLOTUREE" -> "clôturée";
            default -> e.toLowerCase(Locale.ROOT);
        };
    }

    private static String nz(String s) {
        return s == null || s.isBlank() ? "Système" : s;
    }
}
