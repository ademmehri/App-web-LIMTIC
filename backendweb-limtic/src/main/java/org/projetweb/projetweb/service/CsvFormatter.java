package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.PublicationDtos.AuteurResponse;
import org.projetweb.projetweb.model.AuteurPublication;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.enums.Indexation;

import java.util.*;
import java.util.stream.Collectors;

/**
 * H-07 : export CSV (séparateur « ; » pour l'Excel français, toutes les cellules entre guillemets).
 * Une cellule qui commencerait par = + - @ est préfixée d'une apostrophe : protection contre
 * l'injection de formules à l'ouverture dans un tableur.
 * Le BOM UTF-8 est ajouté par le contrôleur.
 */
public final class CsvFormatter {

    static final String SEPARATEUR = ";";
    static final String FIN_LIGNE = "\r\n";

    static final List<String> ENTETE = List.of(
            "id", "type", "titre", "auteurs", "annee", "journal_ou_conference", "volume", "numero",
            "pages", "editeur", "edition", "isbn", "doi", "indexation", "quartile", "core",
            "impact_factor", "snip", "impactee", "axes", "mots_cles", "statut");

    private CsvFormatter() {
    }

    public static String formater(List<Publication> publications, Map<Indexation, Boolean> regles) {
        StringBuilder sb = new StringBuilder();
        sb.append(ligne(ENTETE));
        for (Publication p : publications) {
            sb.append(ligne(valeurs(p, regles)));
        }
        return sb.toString();
    }

    static List<String> valeurs(Publication p, Map<Indexation, Boolean> regles) {
        String auteurs = p.getAuteurs().stream()
                .map(CsvFormatter::nomAuteur)
                .collect(Collectors.joining(", "));
        String venue = p.getJournal() != null ? p.getJournal().getNom()
                : (p.getConference() != null ? p.getConference().getNom() : "");
        boolean impactee = p.getIndexation() != null && Boolean.TRUE.equals(regles.get(p.getIndexation()));
        String axes = p.getAxes().stream().map(d -> d.getNom()).sorted().collect(Collectors.joining(", "));

        return Arrays.asList(
                String.valueOf(p.getId()),
                p.typeEffectif().name(),
                p.getTitre(),
                auteurs,
                String.valueOf(p.getAnneePublication()),
                venue,
                p.getVolume(),
                p.getNumero(),
                p.getPages(),
                p.getEditeur(),
                p.getEdition(),
                p.getIsbn(),
                p.getDoi(),
                p.getIndexation() == null ? null : p.getIndexation().name(),
                p.getQuartile() == null ? null : p.getQuartile().name(),
                p.getCoreRank() == null ? null : p.getCoreRank().name(),
                p.getImpactFactor() == null ? null : String.valueOf(p.getImpactFactor()),
                p.getSnip() == null ? null : String.valueOf(p.getSnip()),
                impactee ? "oui" : "non",
                axes,
                String.join(", ", p.getMotsCles()),
                p.statutHistoriqueCalcule().name());
    }

    private static String nomAuteur(AuteurPublication a) {
        AuteurResponse r = PublicationMapper.versAuteurResponse(a);
        return r.getNomComplet();
    }

    static String ligne(List<String> cellules) {
        return cellules.stream().map(CsvFormatter::cellule).collect(Collectors.joining(SEPARATEUR)) + FIN_LIGNE;
    }

    static String cellule(String valeur) {
        String v = valeur == null ? "" : valeur;
        if (!v.isEmpty() && "=+-@\t\r".indexOf(v.charAt(0)) >= 0) {
            v = "'" + v;
        }
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }
}
