package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ReferentielDtos.ImportReport;
import org.projetweb.projetweb.model.Conference;
import org.projetweb.projetweb.model.Journal;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.QuartileJournal;
import org.projetweb.projetweb.repository.ConferenceRepository;
import org.projetweb.projetweb.repository.JournalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.*;

import static org.projetweb.projetweb.service.CsvReferentielParser.valeur;

/**
 * H-02 : import CSV des classements — journaux (export Scimago : titre, ISSN, SJR Best Quartile, éditeur...)
 * et conférences (liste CORE : titre, acronyme, rang). Mise à jour par ISSN puis par nom ; une colonne
 * vide n'efface jamais une valeur existante. Retour : compte rendu ligne par ligne.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ReferentielImportService {

    private static final int MAX_MESSAGES = 200;

    private final JournalRepository journalRepository;
    private final ConferenceRepository conferenceRepository;

    // ─── Journaux ────────────────────────────────────────────────────────────

    public ImportReport importerJournaux(MultipartFile fichier, String source) {
        List<CsvReferentielParser.Ligne> lignes = lire(fichier);

        Map<String, Journal> parIssn = new HashMap<>();
        Map<String, Journal> parNom = new HashMap<>();
        for (Journal j : journalRepository.findAll()) {
            if (j.getIssn() != null) parIssn.put(j.getIssn(), j);
            parNom.put(j.getNom().toLowerCase(Locale.ROOT), j);
        }

        int crees = 0, misAJour = 0, ignorees = 0;
        Messages messages = new Messages();
        for (CsvReferentielParser.Ligne l : lignes) {
            Map<String, String> v = l.valeurs();
            String nom = valeur(v, "title", "titre", "nom", "source title", "journal");
            if (nom == null) {
                ignorees++;
                messages.ajouter("Ligne " + l.numero() + " : titre manquant, ligne ignorée.");
                continue;
            }
            if (nom.length() > 255) {
                ignorees++;
                messages.ajouter("Ligne " + l.numero() + " : titre de plus de 255 caractères, ligne ignorée.");
                continue;
            }

            String issn = premierIssn(valeur(v, "issn", "print issn", "eissn", "e issn"));
            Journal j = issn != null ? parIssn.get(issn) : null;
            if (j == null) j = parNom.get(nom.toLowerCase(Locale.ROOT));
            boolean nouveau = (j == null);
            if (nouveau) {
                j = new Journal();
                j.setNom(nom);
            }

            if (issn != null) j.setIssn(issn);
            String editeur = valeur(v, "publisher", "editeur");
            if (editeur != null) j.setEditeur(editeur.length() > 200 ? editeur.substring(0, 200) : editeur);

            String texteQuartile = valeur(v, "sjr best quartile", "best quartile", "quartile", "q");
            QuartileJournal quartile = quartile(texteQuartile);
            if (quartile != null) j.setQuartile(quartile);
            else if (texteQuartile != null && !"-".equals(texteQuartile)) {
                messages.ajouter("Ligne " + l.numero() + " : quartile « " + texteQuartile + " » non reconnu, ignoré.");
            }

            Double impact = nombre(valeur(v, "impact factor", "impactfactor", "if", "jif"), l.numero(), "impact factor", messages);
            if (impact != null) j.setImpactFactor(impact);
            Double snip = nombre(valeur(v, "snip"), l.numero(), "SNIP", messages);
            if (snip != null) j.setSnip(snip);
            if (source != null && !source.isBlank()) j.setSourceClassement(source.trim());

            Journal sauve = journalRepository.save(j);
            if (sauve.getIssn() != null) parIssn.put(sauve.getIssn(), sauve);
            parNom.put(sauve.getNom().toLowerCase(Locale.ROOT), sauve);
            if (nouveau) crees++; else misAJour++;
        }
        return new ImportReport(lignes.size(), crees, misAJour, ignorees, messages.liste());
    }

    // ─── Conférences ─────────────────────────────────────────────────────────

    public ImportReport importerConferences(MultipartFile fichier, String source) {
        List<CsvReferentielParser.Ligne> lignes = lire(fichier);

        Map<String, Conference> parNom = new HashMap<>();
        for (Conference c : conferenceRepository.findAll()) {
            parNom.put(c.getNom().toLowerCase(Locale.ROOT), c);
        }

        int crees = 0, misAJour = 0, ignorees = 0;
        Messages messages = new Messages();
        for (CsvReferentielParser.Ligne l : lignes) {
            Map<String, String> v = l.valeurs();
            String nom = valeur(v, "title", "titre", "nom", "conference", "name");
            if (nom == null) {
                ignorees++;
                messages.ajouter("Ligne " + l.numero() + " : titre manquant, ligne ignorée.");
                continue;
            }
            if (nom.length() > 255) {
                ignorees++;
                messages.ajouter("Ligne " + l.numero() + " : titre de plus de 255 caractères, ligne ignorée.");
                continue;
            }

            Conference c = parNom.get(nom.toLowerCase(Locale.ROOT));
            boolean nouveau = (c == null);
            if (nouveau) {
                c = new Conference();
                c.setNom(nom);
            }

            String acronyme = valeur(v, "acronym", "acronyme");
            if (acronyme != null) c.setAcronyme(acronyme.length() > 50 ? acronyme.substring(0, 50) : acronyme);

            String texteRang = valeur(v, "rank", "core rank", "core", "classement");
            ClasseCore rang = classeCore(texteRang);
            if (rang != null) c.setCoreRank(rang);
            else if (texteRang != null) {
                messages.ajouter("Ligne " + l.numero() + " : classement « " + texteRang + " » non reconnu (attendu A*, A, B ou C), ignoré.");
            }

            String texteIndexation = valeur(v, "indexation");
            if (texteIndexation != null) {
                try {
                    c.setIndexation(Indexation.valueOf(texteIndexation.trim().toUpperCase(Locale.ROOT)));
                } catch (IllegalArgumentException e) {
                    messages.ajouter("Ligne " + l.numero() + " : indexation « " + texteIndexation + " » non reconnue, ignorée.");
                }
            }
            if (source != null && !source.isBlank()) c.setSourceClassement(source.trim());

            Conference sauve = conferenceRepository.save(c);
            parNom.put(sauve.getNom().toLowerCase(Locale.ROOT), sauve);
            if (nouveau) crees++; else misAJour++;
        }
        return new ImportReport(lignes.size(), crees, misAJour, ignorees, messages.liste());
    }

    // ─── Aides (package-private pour les tests) ──────────────────────────────

    private List<CsvReferentielParser.Ligne> lire(MultipartFile fichier) {
        if (fichier == null || fichier.isEmpty()) {
            throw new IllegalArgumentException("Le fichier CSV est vide.");
        }
        try {
            List<CsvReferentielParser.Ligne> lignes = CsvReferentielParser.lire(decoder(fichier.getBytes()));
            if (lignes.isEmpty()) {
                throw new IllegalArgumentException(
                        "Aucune ligne exploitable : vérifiez que le fichier a une ligne d'en-tête et des données.");
            }
            return lignes;
        } catch (IOException e) {
            throw new IllegalArgumentException("Lecture du fichier impossible : " + e.getMessage());
        }
    }

    /** UTF-8 si valide, sinon Windows-1252 (exports Excel français). */
    static String decoder(byte[] octets) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(octets)).toString();
        } catch (CharacterCodingException e) {
            return new String(octets, Charset.forName("windows-1252"));
        }
    }

    /** « 0018-9219, 1558-2256 » ou « 00189219 » -> « 0018-9219 » (premier ISSN, format XXXX-XXXX) ; null si invalide. */
    static String premierIssn(String brut) {
        if (brut == null) return null;
        String premier = brut.split("[,;/ ]+")[0].replaceAll("[^0-9Xx]", "").toUpperCase(Locale.ROOT);
        if (premier.length() != 8) return null;
        return premier.substring(0, 4) + "-" + premier.substring(4);
    }

    static QuartileJournal quartile(String s) {
        if (s == null) return null;
        String t = s.trim().toUpperCase(Locale.ROOT);
        if (t.matches("Q[1-4]")) return QuartileJournal.valueOf(t);
        if (t.matches("[1-4]")) return QuartileJournal.valueOf("Q" + t);
        return null;
    }

    static ClasseCore classeCore(String s) {
        if (s == null) return null;
        switch (s.trim().toUpperCase(Locale.ROOT)) {
            case "A*": case "A_STAR": return ClasseCore.A_STAR;
            case "A": return ClasseCore.A;
            case "B": return ClasseCore.B;
            case "C": return ClasseCore.C;
            default: return null;
        }
    }

    private static Double nombre(String s, int ligne, String champ, Messages messages) {
        if (s == null) return null;
        try {
            return Double.valueOf(s.trim().replace(" ", "").replace(',', '.'));
        } catch (NumberFormatException e) {
            messages.ajouter("Ligne " + ligne + " : valeur non numérique pour " + champ + " (« " + s + " »), ignorée.");
            return null;
        }
    }

    /** Messages plafonnés pour ne pas renvoyer des milliers de lignes. */
    private static final class Messages {
        private final List<String> liste = new ArrayList<>();
        private int omis = 0;

        void ajouter(String m) {
            if (liste.size() < MAX_MESSAGES) liste.add(m); else omis++;
        }

        List<String> liste() {
            if (omis > 0) liste.add("… et " + omis + " autre(s) message(s) non affiché(s).");
            return liste;
        }
    }
}
