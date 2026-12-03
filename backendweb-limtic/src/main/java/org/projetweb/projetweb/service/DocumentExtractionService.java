
package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.text.PDFTextStripper;

import org.projetweb.projetweb.dto.DocumentDto.DocumentPageResponseDto;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;
import org.projetweb.projetweb.model.DocumentModel.DocumentPage;
import org.projetweb.projetweb.model.DocumentModel.DocumentReference;

import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentPageRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentReferenceRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class DocumentExtractionService {

    private final DocumentRepository documentRepository;
    private final DocumentPageRepository documentPageRepository;
    private final DocumentReferenceRepository referenceRepository;
    private final ChercheurRepository chercheurRepository;

    private static final Pattern DOI_PATTERN = Pattern.compile(
        "\\b10\\.\\d{4,9}/[-._;()/:A-Z0-9]+",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern YEAR_PATTERN = Pattern.compile(
        "\\b(19\\d{2}|20\\d{2})\\b"
    );

    private static final List<String> DEBUT_RESUME_FR = List.of(
        "résumé",
        "resume"
    );

    private static final List<String> DEBUT_RESUME_EN = List.of(
        "abstract"
    );

    private static final List<String> FIN_RESUME_FR = List.of(
        "mots-clés",
        "mots cles",
        "mots clés",
        "keywords",
        "key words",
        "introduction",
        "1. introduction",
        "1 introduction"
    );

    private static final List<String> FIN_RESUME_EN = List.of(
        "keywords",
        "key words",
        "mots-clés",
        "mots cles",
        "mots clés",
        "introduction",
        "1. introduction",
        "1 introduction"
    );

    @Transactional
    public void extraireEtEnregistrer(Long documentId) throws Exception {

        Document document = documentRepository.findById(documentId)
            .orElseThrow(() -> new IllegalArgumentException(
                "Document introuvable : " + documentId
            ));

        if (document.getFichiers() == null ||
            document.getFichiers().isEmpty()) {

            throw new IllegalStateException(
                "Aucun fichier associé au document."
            );
        }

        DocumentFichier fichier = document.getFichiers().get(0);

        Path chemin = Path.of(fichier.getCheminFichier())
            .toAbsolutePath()
            .normalize();

        if (!Files.exists(chemin) || !Files.isRegularFile(chemin)) {
            throw new IllegalStateException(
                "Le fichier PDF est introuvable : " + chemin
            );
        }

        List<DocumentPage> pages = new ArrayList<>();
        StringBuilder texteComplet = new StringBuilder();

        try (PDDocument pdf = Loader.loadPDF(chemin.toFile())) {

            if (pdf.isEncrypted()) {
                throw new IllegalStateException(
                    "Le PDF est protégé par un mot de passe."
                );
            }

            int nombrePages = pdf.getNumberOfPages();

            if (nombrePages <= 0) {
                throw new IllegalStateException(
                    "Le PDF ne contient aucune page."
                );
            }

            PDFTextStripper stripper = new PDFTextStripper();

            for (int numero = 1; numero <= nombrePages; numero++) {

                stripper.setStartPage(numero);
                stripper.setEndPage(numero);

                String textePage = stripper.getText(pdf);
                textePage = nettoyerTexte(textePage);

                DocumentPage page = new DocumentPage();
                page.setDocument(document);
                page.setNumeroPage(numero);
                page.setContenu(textePage);

                pages.add(page);

                texteComplet.append(textePage);
                texteComplet.append("\n\n");
            }

            documentPageRepository.supprimerPagesDocument(documentId);
            documentPageRepository.flush();

            documentPageRepository.saveAll(pages);

            extraireMetadonnees(
                document,
                pdf.getDocumentInformation(),
                texteComplet.toString()
            );
            document.setLangue(detecterLangue(texteComplet.toString()));
            extraireEtEnregistrerReferences(document, texteComplet.toString());

            documentRepository.save(document);

            log.info(
                "Extraction terminée pour le document {} : {} pages.",
                documentId,
                nombrePages
            );
        }
    }

    private void extraireMetadonnees(
        Document document,
        PDDocumentInformation informations,
        String texte
    ) {

        // 1. Titre.
        String titre = nettoyerValeur(informations.getTitle());

        if (titre != null) {
            document.setTitre(titre);
        }

        // 2. Auteurs.
        String auteurs = nettoyerValeur(informations.getAuthor());

        if (auteurs != null) {
            document.setAuteurs(rapprocherAuteurs(auteurs));
        }

        // 3. Année.
        Calendar dateCreation = informations.getCreationDate();

        if (dateCreation != null) {

            int annee = dateCreation.get(Calendar.YEAR);

            if (annee >= 1900 && annee <= 2100) {
                document.setAnnee(annee);
            }
        }

        // 4. DOI.
        Matcher doiMatcher = DOI_PATTERN.matcher(texte);

        if (doiMatcher.find()) {

            String doi = doiMatcher.group();
            doi = doi.replaceAll("[.,;:]+$", "");

            document.setDoi(doi);
        }

        // 5. Année trouvée dans le texte si elle manque.
        if (document.getAnnee() == null) {

            Matcher yearMatcher = YEAR_PATTERN.matcher(texte);

            if (yearMatcher.find()) {
                document.setAnnee(
                    Integer.parseInt(yearMatcher.group(1))
                );
            }
        }

        // 6. Résumé français.
        String resumeFr = extraireSection(
            texte,
            DEBUT_RESUME_FR,
            FIN_RESUME_FR
        );

        if (resumeFr != null) {
            document.setResumeFr(resumeFr);
        }

        // 7. Résumé anglais.
        String resumeEn = extraireSection(
            texte,
            DEBUT_RESUME_EN,
            FIN_RESUME_EN
        );

        if (resumeEn != null) {
            document.setResumeEn(resumeEn);
        }

        // 8. Mots-clés français.
        String motsClesFr = extraireMotsCles(
            texte,
            List.of("mots-clés", "mots cles", "mots clés")
        );

        // 9. Mots-clés anglais.
        String motsClesEn = extraireMotsCles(
            texte,
            List.of("keywords", "key words")
        );

        String motsCles = motsClesFr != null
            ? motsClesFr
            : motsClesEn;

        if (motsCles != null) {
            document.setMotsCles(motsCles);
        }
    }

    private String rapprocherAuteurs(String auteursPdf) {

        List<Chercheur> chercheurs = chercheurRepository.findAll();

        if (chercheurs.isEmpty()) {
            return auteursPdf;
        }

        String[] auteurs = auteursPdf.split(
            "\\s*(?:;|\\||\\n|\\s+et\\s+|\\s+and\\s+)\\s*"
        );

        List<String> resultats = new ArrayList<>();

        for (String auteur : auteurs) {

            String auteurNettoye = auteur.trim();

            if (auteurNettoye.isBlank()) {
                continue;
            }

            String auteurNormalise = normaliser(auteurNettoye);

            Chercheur chercheurCorrespondant = null;

            for (Chercheur chercheur : chercheurs) {

                Compte compte = chercheur.getCompte();

                if (compte == null) {
                    continue;
                }

                String nomComplet =
                    compte.getPrenom() + " " + compte.getNom();

                String nomInverse =
                    compte.getNom() + " " + compte.getPrenom();

                if (auteurNormalise.equals(normaliser(nomComplet)) ||
                    auteurNormalise.equals(normaliser(nomInverse))) {

                    chercheurCorrespondant = chercheur;
                    break;
                }
            }

            if (chercheurCorrespondant != null) {

                Compte compte = chercheurCorrespondant.getCompte();

                resultats.add(
                    compte.getPrenom() + " " + compte.getNom()
                );

                log.info(
                    "Auteur PDF rapproché avec le chercheur : {}",
                    compte.getPrenom() + " " + compte.getNom()
                );

            } else {
                resultats.add(auteurNettoye);
            }
        }

        return resultats.isEmpty()
            ? auteursPdf
            : String.join("; ", resultats);
    }

    /**
     * Extrait une section en arrêtant la lecture dès qu'un marqueur
     * de fin apparaît, même au milieu d'une ligne.
     */
    private String extraireSection(
        String texte,
        List<String> titres,
        List<String> fins
    ) {

        String[] lignes = texte.split("\\R");

        StringBuilder resultat = new StringBuilder();

        boolean sectionTrouvee = false;

        for (String ligne : lignes) {

            String ligneNettoyee = ligne.trim();

            if (ligneNettoyee.isBlank()) {
                continue;
            }

            String ligneMinuscule =
                ligneNettoyee.toLowerCase(Locale.ROOT);

            if (!sectionTrouvee) {

                for (String titre : titres) {

                    String titreMinuscule =
                        titre.toLowerCase(Locale.ROOT);

                    boolean correspond =
                        ligneMinuscule.equals(titreMinuscule) ||
                        ligneMinuscule.startsWith(titreMinuscule + ":") ||
                        ligneMinuscule.startsWith(titreMinuscule + " :");

                    if (correspond) {

                        sectionTrouvee = true;

                        String contenuApresTitre =
                            ligneNettoyee.substring(titre.length())
                                .replaceFirst("^\\s*[:\\-–]?\\s*", "");

                        if (!contenuApresTitre.isBlank()) {

                            int positionFin =
                                trouverPositionMarqueur(
                                    contenuApresTitre,
                                    fins
                                );

                            if (positionFin >= 0) {

                                String partieUtile =
                                    contenuApresTitre.substring(0, positionFin)
                                        .trim();

                                if (!partieUtile.isBlank()) {
                                    resultat.append(partieUtile).append(" ");
                                }

                                sectionTrouvee = false;
                                break;
                            }

                            resultat.append(contenuApresTitre).append(" ");
                        }

                        break;
                    }
                }

            } else {

                int positionFin = trouverPositionMarqueur(
                    ligneNettoyee,
                    fins
                );

                if (positionFin >= 0) {

                    String partieUtile =
                        ligneNettoyee.substring(0, positionFin).trim();

                    if (!partieUtile.isBlank()) {
                        resultat.append(partieUtile).append(" ");
                    }

                    break;
                }

                resultat.append(ligneNettoyee).append(" ");
            }
        }

        String contenu = resultat.toString().trim();

        return contenu.isBlank() ? null : contenu;
    }

    /**
     * Mots-clés : la ligne du marqueur, prolongée seulement si elle se termine par
     * une virgule, un point-virgule ou un tiret (liste coupée en fin de ligne).
     * Sans cette limite, la section courait jusqu'à la fin du document : le texte
     * intégral se retrouvait dans les mots-clés, publics même en « résumé seul ».
     */
    private String extraireMotsCles(String texte, List<String> titres) {

        String[] lignes = texte.split("\\R");

        for (int i = 0; i < lignes.length; i++) {

            String ligne = lignes[i].trim();
            String minuscule = ligne.toLowerCase(Locale.ROOT);

            for (String titre : titres) {

                if (!(minuscule.startsWith(titre + ":") || minuscule.startsWith(titre + " :")
                        || minuscule.equals(titre))) {
                    continue;
                }

                StringBuilder resultat = new StringBuilder(
                    ligne.substring(titre.length()).replaceFirst("^\\s*[:\\-–]?\\s*", ""));

                int j = i + 1;
                while (j < lignes.length && j <= i + 3
                        && (resultat.length() == 0 || resultat.toString().matches("(?s).*[,;\\-]\\s*$"))) {
                    String suite = lignes[j++].trim();
                    if (suite.isEmpty()) break;
                    resultat.append(' ').append(suite);
                }

                String valeur = resultat.toString().trim();
                return valeur.isBlank() ? null : valeur;
            }
        }

        return null;
    }

    /**
     * Recherche la position du premier marqueur de fin.
     * La recherche fonctionne aussi lorsque le marqueur est
     * situé au milieu d'une ligne.
     */
    private int trouverPositionMarqueur(
        String texte,
        List<String> marqueurs
    ) {

        int positionMinimale = -1;

        for (String marqueur : marqueurs) {

            Pattern pattern = Pattern.compile(
                "(?<![\\p{L}])" +
                Pattern.quote(marqueur) +
                "(?![\\p{L}])",
                Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
            );

            Matcher matcher = pattern.matcher(texte);

            if (matcher.find()) {

                int position = matcher.start();

                if (positionMinimale == -1 ||
                    position < positionMinimale) {

                    positionMinimale = position;
                }
            }
        }

        return positionMinimale;
    }

    private String nettoyerTexte(String texte) {

        if (texte == null) {
            return "";
        }

        return texte
            .replace('\u0000', ' ')
            .replaceAll(
                "(?<=\\p{L})-\\s*\\R\\s*(?=\\p{Ll})",
                ""
            )
            .replaceAll("[\\p{Cc}&&[^\\r\\n\\t]]", " ")
            .replaceAll("[\\t ]+", " ")
            .replaceAll(" *\\R *", "\n")
            .replaceAll("\\n{3,}", "\n\n")
            .trim();
    }

    private String nettoyerValeur(String valeur) {

        if (valeur == null) {
            return null;
        }

        String resultat = valeur.trim();

        return resultat.isBlank() ? null : resultat;
    }

    private String normaliser(String valeur) {

        if (valeur == null) {
            return "";
        }

        return Normalizer.normalize(
                valeur,
                Normalizer.Form.NFD
            )
            .replaceAll("\\p{M}", "")
            .toLowerCase(Locale.ROOT)
            .replaceAll("[^a-z0-9]", "");
    }


@Transactional(readOnly = true)
public List<DocumentPageResponseDto> trouverPages(Long documentId, boolean gestionnaire) {

    Document document = documentRepository.findById(documentId)
        .orElseThrow(() -> new ResponseStatusException(
            HttpStatus.NOT_FOUND,
            "Document introuvable : " + documentId
        ));

    // Le gestionnaire relit le texte extrait AVANT publication (écran de vérification) :
    // les contrôles de diffusion ci-dessous ne s'appliquent qu'aux autres appelants.
    if (gestionnaire) {
        return documentPageRepository
            .findByDocumentIdOrderByNumeroPageAsc(documentId)
            .stream()
            .map(DocumentPageResponseDto::from)
            .collect(Collectors.toList());
    }

    if (document.getStatut() != Document.StatutDocument.PUBLIE) {
        throw new ResponseStatusException(
            HttpStatus.FORBIDDEN,
            "Ce document n'est pas publié."
        );
    }

    if (document.getVisibilite() != Document.VisibiliteDocument.PUBLIC) {
        throw new ResponseStatusException(
            HttpStatus.FORBIDDEN,
            "Le contenu intégral de ce document n'est pas public."
        );
    }

    if (document.getDateFinEmbargo() != null
            && document.getDateFinEmbargo().isAfter(java.time.LocalDateTime.now())) {
        throw new ResponseStatusException(
            HttpStatus.FORBIDDEN,
            "Ce document est encore sous embargo."
        );
    }

    return documentPageRepository
        .findByDocumentIdOrderByNumeroPageAsc(documentId)
        .stream()
        .map(DocumentPageResponseDto::from)
        .collect(Collectors.toList());
}


    /** Détection locale indicative, sans envoyer le document à un service externe. */
    private String detecterLangue(String texte) {
        if (texte == null || texte.isBlank()) return "INCONNUE";
        // normaliser() retire aussi les espaces : on garde ici les séparateurs de mots.
        String t = " " + Normalizer.normalize(texte, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ") + " ";
        String[] fr = {" le "," la "," les "," des "," une "," dans "," pour "," avec "," et "," est "," cette "," sur "};
        String[] en = {" the "," and "," of "," to "," in "," for "," with "," is "," this "," are "," from "," that "};
        int scoreFr = 0, scoreEn = 0;
        for (String w : fr) if (t.contains(w)) scoreFr++;
        for (String w : en) if (t.contains(w)) scoreEn++;
        if (scoreFr == scoreEn) return "INCONNUE";
        return scoreFr > scoreEn ? "FR" : "EN";
    }

    /** Extraction heuristique des références bibliographiques en fin d'article. */
    private void extraireEtEnregistrerReferences(Document document, String texte) {
        String[] lignes = texte.split("\\R");
        int debut = -1;
        Pattern titre = Pattern.compile("^(references|bibliography|références|bibliographie)\\s*:?$", Pattern.CASE_INSENSITIVE);
        for (int i = 0; i < lignes.length; i++) {
            if (titre.matcher(lignes[i].trim()).matches()) { debut = i + 1; break; }
        }
        referenceRepository.deleteByDocumentId(document.getId());
        if (debut < 0) return;
        List<DocumentReference> refs = new ArrayList<>();
        StringBuilder courant = new StringBuilder();
        Pattern numerotation = Pattern.compile("^\\s*(?:\\[\\d{1,3}\\]|\\d{1,3}[.)])\\s+.*");
        for (int i = debut; i < lignes.length; i++) {
            String ligne = lignes[i].trim();
            if (ligne.isBlank()) {
                if (courant.length() > 0) courant.append(' ');
                continue;
            }
            if (numerotation.matcher(ligne).matches() && courant.length() > 0) {
                ajouterReference(document, refs, courant.toString());
                courant.setLength(0);
            }
            if (courant.length() > 0) courant.append(' ');
            courant.append(ligne);
            if (refs.size() >= 500) break;
        }
        if (courant.length() > 0) ajouterReference(document, refs, courant.toString());
        if (!refs.isEmpty()) referenceRepository.saveAll(refs);
    }

    private void ajouterReference(Document document, List<DocumentReference> refs, String texte) {
        String valeur = texte.replaceAll("\\s+", " ").trim();
        if (valeur.length() < 25 || valeur.length() > 4000) return;
        DocumentReference r = new DocumentReference();
        r.setDocument(document); r.setOrdreReference(refs.size() + 1); r.setContenu(valeur); refs.add(r);
    }
}
