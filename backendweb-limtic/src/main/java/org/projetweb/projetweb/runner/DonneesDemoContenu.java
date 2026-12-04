package org.projetweb.projetweb.runner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.projetweb.projetweb.dto.ModeratorDto.EventDto;
import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.dto.PublicationDtos.ChangerStatutRequest;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationDetailsDto;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationDetailsDto.AuteurDto;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationRequest;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.ChangementEtapeRequest;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Parametres;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Relances;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Responsable;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.RubriqueAffectation;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.model.ModeratorModel.ProjetMembre;
import org.projetweb.projetweb.model.ModeratorModel.ProjetPartenaire;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.service.DocumentProcessingService;
import org.projetweb.projetweb.service.DocumentService;
import org.projetweb.projetweb.service.ModeratorService.EventService;
import org.projetweb.projetweb.service.ModeratorService.GalleryService;
import org.projetweb.projetweb.service.ModeratorService.NewsService;
import org.projetweb.projetweb.service.ModeratorService.ProjectService;
import org.projetweb.projetweb.service.PublicationService;
import org.projetweb.projetweb.service.rapport.CampagneService;
import org.projetweb.projetweb.service.rapport.Rubriques;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Contenu du site pour la démonstration (phase 4), chargé après les membres par {@link DonneesDemoLoader} :
 * publications validées, projets, événements et leur galerie, actualités, documents PDF publiés et une
 * campagne du rapport d'activité en saisie. Tout est fictif : titres, revues, DOI (préfixe d'exemple
 * 10.5555), partenaires, financements. Chaque élément passe par le service métier, comme une saisie
 * dans l'interface (contrôles, journal d'audit, indexation).
 */
@Component
@RequiredArgsConstructor
@Slf4j
class DonneesDemoContenu {

    /** Personne interne citée comme auteur ou membre d'équipe. */
    record Personne(Long id, String prenom, String nom, boolean doctorant) {}

    /** Identifiants des fiches créées par le chargeur des membres. */
    record Membres(Map<String, Long> axes, Map<String, Personne> personnes, Compte directeur) {
        Long axe(String cle) { return axes.get(cle); }
        Personne p(String cle) { return personnes.get(cle); }
    }

    private final ChercheurRepository chercheurRepository;
    private final PublicationService publicationService;
    private final ProjectService projectService;
    private final EventService eventService;
    private final GalleryService galleryService;
    private final NewsService newsService;
    private final NewsRepository newsRepository;
    private final DocumentService documentService;
    private final DocumentProcessingService documentProcessingService;
    private final DocumentRepository documentRepository;
    private final CampagneService campagneService;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    void charger(Membres m) {
        etape("publications", () -> publications(m));
        etape("projets", () -> projets(m));
        etape("événements et galerie", () -> evenements(m));
        etape("actualités", () -> actualites(m));
        etape("documents PDF", () -> documents(m));
        etape("campagne du rapport", () -> campagne(m));
    }

    private static void etape(String nom, Runnable action) {
        try {
            action.run();
            log.info("Démo : {} chargé(e)s.", nom);
        } catch (RuntimeException e) {
            log.warn("Démo : {} non chargé(e)s ({})", nom, e.getMessage(), e);
        }
    }

    // ─── Publications (15, validées) ────────────────────────────────────────

    private record Pub(String titre, int annee, String type, String support, String quartile, String axe,
                       List<String> auteurs, String motsCles, String resume) {}

    private void publications(Membres m) {
        List<Pub> pubs = List.of(
                new Pub("Recommandation de médicaments par réseaux de neurones sur graphes", 2025, "REVUE",
                        "Journal of Biomedical Informatics (fictif)", "Q1", "ia", List.of("zouari", "trabelsi", "hamdi"),
                        "réseaux de neurones sur graphes;recommandation;pharmacovigilance",
                        "Nous proposons un modèle de recommandation de médicaments fondé sur des réseaux de neurones sur graphes qui tient compte des interactions médicamenteuses connues."),
                new Pub("Détection d'objets en temps réel sur systèmes embarqués à faible consommation", 2025, "CONFERENCE_INTERNATIONALE",
                        "International Conference on Embedded Vision (fictive)", null, "ia", List.of("bensalah", "hamdi"),
                        "vision par ordinateur;systèmes embarqués;détection d'objets",
                        "Cet article compare des architectures légères de détection d'objets déployées sur des cartes embarquées et mesure le compromis entre précision et énergie."),
                new Pub("Ordonnancement d'ateliers flexibles par algorithme génétique hybride", 2025, "REVUE",
                        "Computers & Operations Research (fictif)", "Q2", "modelisation", List.of("gharbi", "mejri"),
                        "ordonnancement;métaheuristiques;algorithme génétique",
                        "Un algorithme génétique hybridé avec une recherche locale est proposé pour l'ordonnancement d'ateliers flexibles ; il améliore les meilleures solutions connues sur des jeux d'essai classiques."),
                new Pub("Placement de microservices dans le cloud sous contraintes de latence", 2024, "CONFERENCE_INTERNATIONALE",
                        "IEEE International Conference on Cloud Engineering (fictive)", null, "modelisation", List.of("gharbi", "karray"),
                        "cloud;microservices;optimisation",
                        "Nous formulons le placement de microservices comme un problème d'optimisation multi-objectif et proposons une heuristique gloutonne guidée par la latence."),
                new Pub("Reconnaissance automatique de la parole en dialecte tunisien", 2024, "REVUE",
                        "Speech Communication (fictif)", "Q2", "imagerie", List.of("trabelsi", "mzoughi"),
                        "reconnaissance de la parole;dialecte tunisien;corpus",
                        "Nous présentons un corpus annoté de parole en dialecte tunisien et des modèles acoustiques adaptés qui réduisent le taux d'erreur de mots."),
                new Pub("Extraction de connaissances à partir de comptes rendus médicaux", 2025, "CONFERENCE_NATIONALE",
                        "Journées francophones d'extraction et de gestion des connaissances (fictives)", null, "imagerie", List.of("trabelsi", "jlassi"),
                        "extraction de connaissances;textes médicaux;entités nommées",
                        "Une chaîne d'extraction d'entités et de relations est appliquée à des comptes rendus médicaux anonymisés."),
                new Pub("Résumé automatique de textes scientifiques bilingues", 2024, "REVUE",
                        "Information Processing & Management (fictif)", "Q1", "ia", List.of("jlassi", "ferchichi"),
                        "résumé automatique;recherche d'information;textes scientifiques",
                        "Nous évaluons des méthodes extractives et abstractives de résumé sur un corpus d'articles scientifiques en français et en anglais."),
                new Pub("Indexation multimodale de vidéos pédagogiques", 2023, "CONFERENCE_INTERNATIONALE",
                        "International Conference on Multimedia Retrieval (fictive)", null, "ia", List.of("jlassi", "ferchichi"),
                        "indexation;vidéo;recherche multimodale",
                        "Les transcriptions, les diapositives et les images clés sont combinées pour indexer des vidéos de cours et faciliter la recherche par concept."),
                new Pub("Chiffrement léger pour l'Internet des objets : état de l'art", 2024, "CHAPITRE",
                        "Sécurité des systèmes embarqués (ouvrage collectif fictif)", null, "modelisation", List.of("karray", "gharbi"),
                        "chiffrement léger;internet des objets;sécurité",
                        "Ce chapitre passe en revue les primitives de chiffrement léger adaptées aux objets connectés contraints en énergie."),
                new Pub("Apprentissage fédéré respectueux de la vie privée pour les données de santé", 2026, "REVUE",
                        "Artificial Intelligence in Medicine (fictif)", "Q1", "ia", List.of("hamdi", "bensalah", "sassi"),
                        "apprentissage fédéré;vie privée;santé",
                        "Nous proposons un protocole d'apprentissage fédéré avec confidentialité différentielle et l'évaluons sur des données hospitalières simulées."),
                new Pub("Débruitage d'images échographiques par réseaux antagonistes", 2023, "REVUE",
                        "Ultrasonics (fictif)", "Q3", "imagerie", List.of("trabelsi", "bensalah"),
                        "échographie;débruitage;réseaux antagonistes",
                        "Un réseau antagoniste génératif est entraîné pour réduire le chatoiement des images échographiques tout en préservant les contours."),
                new Pub("Optimisation par essaims particulaires pour le routage de véhicules électriques", 2026, "CONFERENCE_INTERNATIONALE",
                        "International Conference on Metaheuristics (fictive)", null, "modelisation", List.of("mejri", "dridi"),
                        "essaims particulaires;routage;véhicules électriques",
                        "Nous adaptons l'optimisation par essaims particulaires au routage de véhicules électriques avec recharge partielle."),
                new Pub("Guide pratique du traitement automatique des langues pour l'arabe", 2023, "OUVRAGE",
                        "Presses universitaires fictives", null, "ia", List.of("jlassi"),
                        "traitement automatique des langues;arabe;outils",
                        "Ouvrage d'initiation aux outils et ressources du traitement automatique de l'arabe standard et dialectal."),
                new Pub("Plateforme d'évaluation de moteurs de recherche documentaire", 2025, "RAPPORT_TECHNIQUE",
                        "LIMTIC, Université de Tunis El Manar", null, "ia", List.of("jlassi", "naceur"),
                        "évaluation;recherche d'information;nDCG",
                        "Rapport décrivant la plateforme interne d'évaluation de la recherche documentaire : requêtes jugées, mesures et protocole."),
                new Pub("Classification de signaux électrocardiographiques par réseaux convolutifs légers", 2026, "CONFERENCE_NATIONALE",
                        "Colloque national en informatique médicale (fictif)", null, "imagerie", List.of("trabelsi", "haddad"),
                        "ECG;réseaux convolutifs;classification",
                        "Nous comparons plusieurs réseaux convolutifs compacts pour la classification des arythmies sur des signaux ECG publics."));

        int n = 0;
        for (Pub pub : pubs) {
            n++;
            PublicationRequest r = new PublicationRequest();
            r.setTitre(pub.titre());
            r.setResume(pub.resume());
            r.setDoi(String.format("10.5555/limtic.demo.%d.%03d", pub.annee(), n));
            r.setAnneePublication(pub.annee());
            r.setMotsCles(List.of(pub.motsCles().split(";")));

            PublicationDetailsDto d = new PublicationDetailsDto();
            d.setType(pub.type());
            d.setVisibilite("PUBLIC");
            d.setAxes(List.of(m.axe(pub.axe())));
            switch (pub.type()) {
                case "REVUE" -> {
                    d.setJournal(pub.support());
                    d.setQuartile(pub.quartile());
                    d.setVolume(String.valueOf(10 + n));
                    d.setNumero(String.valueOf(1 + n % 4));
                    d.setPages((100 + 10 * n) + "-" + (112 + 10 * n));
                    d.setIndexation(List.of("Scopus", "Web of Science"));
                }
                case "CONFERENCE_INTERNATIONALE", "CONFERENCE_NATIONALE" -> {
                    d.setConference(pub.support());
                    d.setLieu(pub.type().equals("CONFERENCE_NATIONALE") ? "Tunis" : "Lyon");
                    d.setPays(pub.type().equals("CONFERENCE_NATIONALE") ? "Tunisie" : "France");
                    d.setDateDebut(pub.annee() + "-06-1" + (n % 5));
                    d.setDateFin(pub.annee() + "-06-1" + (n % 5 + 2));
                    d.setIndexation(List.of("Scopus"));
                    if (pub.type().equals("CONFERENCE_INTERNATIONALE")) d.setRangCore(n % 2 == 0 ? "A" : "B");
                }
                case "CHAPITRE" -> {
                    d.setOuvrage(pub.support());
                    d.setEditeur("Éditions fictives");
                }
                case "OUVRAGE" -> d.setEditeur(pub.support());
                case "RAPPORT_TECHNIQUE" -> {
                    d.setInstitution(pub.support());
                    d.setNumeroRapport("RT-" + pub.annee() + "-0" + (n % 9 + 1));
                }
                default -> { }
            }
            List<AuteurDto> auteurs = new ArrayList<>();
            for (String cle : pub.auteurs()) {
                Personne p = m.p(cle);
                AuteurDto a = new AuteurDto();
                a.setInterne(true);
                a.setPrenom(p.prenom());
                a.setNom(p.nom());
                a.setEtablissement("LIMTIC");
                if (p.doctorant()) {
                    a.setKind("doctorant");
                    a.setDoctorantId(p.id());
                } else {
                    a.setKind("chercheur");
                    a.setChercheurId(p.id());
                }
                auteurs.add(a);
            }
            d.setAuteurs(auteurs);

            Compte deposant = deposant(m, pub.auteurs());
            Long id = publicationService.creer(r, d, null, deposant).getId();
            ChangerStatutRequest valider = new ChangerStatutRequest();
            valider.setStatut(StatutPublication.PUBLIEE);
            publicationService.changerStatut(id, valider);
        }
    }

    /** Premier auteur chercheur ayant un compte ; à défaut, le directeur. */
    private Compte deposant(Membres m, List<String> auteurs) {
        for (String cle : auteurs) {
            Personne p = m.p(cle);
            if (p.doctorant()) continue;
            Compte c = chercheurRepository.findById(p.id()).map(x -> x.getCompte()).orElse(null);
            if (c != null) return c;
        }
        return m.directeur();
    }

    // ─── Projets (3) ────────────────────────────────────────────────────────

    private void projets(Membres m) {
        projet(m, "Diagnostic assisté par l'intelligence artificielle en imagerie médicale", "DIAG-IA",
                "Outils d'aide au diagnostic fondés sur l'apprentissage profond, développés avec des services hospitaliers partenaires.",
                LocalDate.of(2024, 1, 1), LocalDate.of(2027, 12, 31), true, "NATIONAL",
                "Ministère de l'Enseignement supérieur et de la Recherche scientifique (financement fictif)", "PRF", "PRF-DEMO-2024-01",
                new BigDecimal("180000"), "Intelligence artificielle", "trabelsi",
                List.of(new ProjetPartenaire("Hôpital universitaire fictif de Tunis", "Tunisie", "PARTENAIRE")),
                List.of("trabelsi", "bensalah", "hamdi", "haddad", "zouari"));
        projet(m, "Optimisation énergétique des infrastructures cloud", "GREEN-CLOUD",
                "Coopération bilatérale sur le placement de services et la réduction de la consommation des centres de données.",
                LocalDate.of(2025, 3, 1), LocalDate.of(2027, 2, 28), true, "BILATERAL",
                "Programme de coopération bilatérale (fictif)", "PHC", "PHC-DEMO-2025-07",
                new BigDecimal("95000"), "Modélisation et optimisation des problèmes informatiques", "gharbi",
                List.of(new ProjetPartenaire("Université partenaire fictive de Lyon", "France", "PARTENAIRE")),
                List.of("gharbi", "mejri", "karray", "dridi"));
        projet(m, "Moteur de recherche sémantique pour les archives scientifiques", "ARCHI-SEM",
                "Projet industriel : indexation et recherche par le sens dans un fonds documentaire d'entreprise.",
                LocalDate.of(2023, 9, 1), LocalDate.of(2026, 8, 31), false, "INDUSTRIEL",
                "Entreprise partenaire fictive", "Valorisation", "IND-DEMO-2023-03",
                new BigDecimal("60000"), "Intelligence artificielle", "jlassi",
                List.of(new ProjetPartenaire("Société fictive de services numériques", "Tunisie", "PARTENAIRE")),
                List.of("jlassi", "ferchichi", "naceur"));
    }

    private void projet(Membres m, String titre, String acronyme, String description, LocalDate debut, LocalDate fin,
                        boolean enAvant, String type, String financeur, String programme, String convention, BigDecimal budget,
                        String axe, String coordinateur, List<ProjetPartenaire> partenaires, List<String> equipe) {
        ProjectDto dto = new ProjectDto();
        dto.setTitle(titre);
        dto.setAcronyme(acronyme);
        dto.setDescription(description);
        dto.setStartDate(debut);
        dto.setEndDate(fin);
        dto.setFeatured(enAvant);
        dto.setType(type);
        dto.setFunder(financeur);
        dto.setProgramme(programme);
        dto.setReferenceConvention(convention);
        dto.setBudget(budget);
        dto.setResearchAxis(axe);
        dto.setCoordinateurId(m.p(coordinateur).id());
        List<ProjetPartenaire> liste = new ArrayList<>(partenaires);
        liste.add(0, new ProjetPartenaire("LIMTIC, Université de Tunis El Manar", "Tunisie", "COORDINATEUR"));
        dto.setPartenaires(liste);
        List<ProjetMembre> membres = new ArrayList<>();
        for (String cle : equipe) {
            Personne p = m.p(cle);
            ProjetMembre pm = new ProjetMembre();
            pm.setType(p.doctorant() ? "DOCTORANT" : "CHERCHEUR");
            pm.setRefId(p.id());
            pm.setRole(cle.equals(coordinateur) ? "Coordination scientifique" : p.doctorant() ? "Doctorant" : "Chercheur");
            membres.add(pm);
        }
        dto.setMembres(membres);
        projectService.create(dto, m.directeur());
    }

    // ─── Événements (4) et galerie ──────────────────────────────────────────

    private void evenements(Membres m) {
        LocalDate auj = LocalDate.now();
        Event journee = evenement(m, "Journée scientifique du LIMTIC", Event.EventType.JOURNEE_SCIENTIFIQUE,
                auj.minusMonths(6).withDayOfMonth(14), "ISI, Ariana, amphithéâtre A",
                "Présentation des travaux des doctorants, posters et table ronde sur l'intelligence artificielle en santé.",
                "Karim Ben Salah, Leila Trabelsi, Slim Haddad");
        Event seminaire = evenement(m, "Séminaire : apprentissage profond et imagerie médicale", Event.EventType.SEMINAIRE,
                auj.minusMonths(2).withDayOfMonth(8), "Faculté des Sciences de Tunis, salle des conférences",
                "Séminaire ouvert aux étudiants de master et aux doctorants.", "Leila Trabelsi, Walid Hamdi");
        evenement(m, "Atelier : rédaction scientifique et choix des revues", Event.EventType.ATELIER,
                auj.plusDays(35), "ISI, Ariana, salle B-12",
                "Atelier pratique pour les doctorants : structure d'un article, choix de la revue, réponse aux relecteurs.",
                "Sonia Jlassi, Mehdi Gharbi");
        evenement(m, "Conférence internationale sur l'optimisation et les systèmes intelligents", Event.EventType.CONFERENCE,
                auj.plusDays(75), "Hammamet, centre de congrès",
                "Conférence de trois jours co-organisée par le laboratoire : sessions plénières, articles et démonstrations.",
                "Mehdi Gharbi, Nadia Mejri, Karim Ben Salah");

        photos(journee, List.of("Ouverture de la journée scientifique", "Session de posters des doctorants",
                "Table ronde sur l'intelligence artificielle en santé"), new Color(0x1d4e89), new Color(0x2a9d8f));
        photos(seminaire, List.of("Présentation des travaux en imagerie médicale", "Échanges avec les étudiants de master"),
                new Color(0x5a3e8c), new Color(0xe76f51));
    }

    private Event evenement(Membres m, String titre, Event.EventType type, LocalDate jour, String lieu, String description,
                            String intervenants) {
        EventDto dto = new EventDto();
        dto.setTitle(titre);
        dto.setType(type);
        dto.setStartDate(LocalDateTime.of(jour, LocalTime.of(9, 0)));
        dto.setEndDate(LocalDateTime.of(type == Event.EventType.CONFERENCE ? jour.plusDays(2) : jour, LocalTime.of(17, 0)));
        dto.setLocation(lieu);
        dto.setDescription(description);
        dto.setSpeakers(intervenants);
        return eventService.create(dto, m.directeur());
    }

    private void photos(Event e, List<String> legendes, Color de, Color vers) {
        List<MultipartFile> fichiers = new ArrayList<>();
        List<Integer> ordres = new ArrayList<>();
        for (int i = 0; i < legendes.size(); i++) {
            fichiers.add(new FichierMemoire("photo-" + (i + 1) + ".jpg", "image/jpeg", image(legendes.get(i), de, vers, i)));
            ordres.add(i);
        }
        try {
            galleryService.ajouterPhotos(fichiers, legendes, ordres, e.getId());
        } catch (IOException ex) {
            throw new IllegalStateException("Photos de démonstration non enregistrées : " + ex.getMessage(), ex);
        }
    }

    /** Illustration générée (dégradé, formes, légende) : aucune photo réelle. */
    static byte[] image(String legende, Color de, Color vers, int variante) {
        int w = 960, h = 640;
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setPaint(new GradientPaint(0, 0, de, w, h, vers));
            g.fillRect(0, 0, w, h);
            g.setColor(new Color(255, 255, 255, 40));
            for (int i = 0; i < 6; i++) {
                int r = 80 + 40 * ((i + variante) % 4);
                g.fillOval((i * 173 + variante * 97) % w - r / 2, (i * 131 + variante * 53) % h - r / 2, r, r);
            }
            g.setColor(new Color(0, 0, 0, 110));
            g.fillRect(0, h - 110, w, 110);
            g.setColor(Color.WHITE);
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 30));
            g.drawString(legende, 40, h - 60);
            g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 20));
            g.drawString("LIMTIC · illustration de démonstration", 40, h - 25);
        } finally {
            g.dispose();
        }
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "jpg", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    // ─── Actualités (6, publiées) ───────────────────────────────────────────

    private void actualites(Membres m) {
        List<String[]> items = List.of(
                new String[]{"ACTUALITY", "Soutenance de thèse d'Ines Zouari",
                        "<h2>La soutenance</h2><p>Ines Zouari a soutenu sa thèse consacrée à la recommandation de médicaments par réseaux de neurones sur graphes, avec la mention très honorable.</p><h2>Le jury</h2><p>Le jury réunissait des enseignants-chercheurs de plusieurs universités (noms fictifs pour la démonstration).</p><h2>Et après</h2><p>Les travaux se poursuivent dans le projet DIAG-IA.</p>"},
                new String[]{"ACTUALITY", "Lancement du projet GREEN-CLOUD",
                        "<h2>Le projet</h2><p>Le laboratoire coordonne un projet de coopération bilatérale sur l'optimisation énergétique des infrastructures cloud.</p><h2>Les partenaires</h2><p>Une université partenaire (fictive) accueillera des doctorants pour des séjours de recherche.</p>"},
                new String[]{"ANNOUNCEMENT", "Appel à communications : conférence sur l'optimisation et les systèmes intelligents",
                        "<h2>Thèmes</h2><p>Métaheuristiques, apprentissage automatique, systèmes distribués et applications.</p><h2>Dates</h2><p>Soumission des articles jusqu'à un mois avant la conférence ; notification deux semaines plus tard.</p>"},
                new String[]{"ACTUALITY", "Article accepté dans une revue Q1 en informatique médicale",
                        "<h2>La publication</h2><p>Les travaux sur l'apprentissage fédéré pour les données de santé ont été acceptés dans une revue classée Q1.</p><h2>Les auteurs</h2><p>Walid Hamdi, Karim Ben Salah et un doctorant du laboratoire.</p>"},
                new String[]{"ANNOUNCEMENT", "Ouverture des candidatures au master de recherche",
                        "<h2>Le master</h2><p>Le laboratoire accueille des mastériens sur ses trois axes de recherche.</p><h2>Candidater</h2><p>Les dossiers sont déposés auprès de l'établissement d'inscription.</p>"},
                new String[]{"ACTUALITY", "Retour sur la journée scientifique du LIMTIC",
                        "<h2>Le programme</h2><p>Une vingtaine de posters de doctorants et une table ronde sur l'intelligence artificielle en santé.</p><h2>En images</h2><p>Les photos de la journée sont disponibles dans la galerie de l'événement.</p>"});
        LocalDateTime maintenant = LocalDateTime.now();
        int jours = items.size() * 9;
        for (String[] it : items) {
            NewsDto dto = new NewsDto();
            dto.setType(it[0]);
            dto.setTitle(it[1]);
            dto.setContent(it[2]);
            dto.setPublished(true);
            News n = newsService.create(dto, m.directeur());
            // Dates échelonnées : l'actualité la plus récente reste celle saisie en dernier dans l'interface.
            n.setCreatedAt(maintenant.minusDays(jours));
            newsRepository.save(n);
            jours -= 9;
        }
    }

    // ─── Documents PDF (3, publiés après extraction) ────────────────────────

    private record Doc(String fichier, Document.VisibiliteDocument visibilite, String titre, String auteurs,
                       String motsCles, String resume, String abstractEn, List<String> sections) {}

    private void documents(Membres m) {
        List<Doc> docs = List.of(
                new Doc("ordonnancement-ateliers-flexibles.pdf", Document.VisibiliteDocument.PUBLIC,
                        "Ordonnancement d'ateliers flexibles par algorithme génétique hybride",
                        "Mehdi Gharbi, Nadia Mejri", "ordonnancement ; métaheuristiques ; algorithme génétique ; recherche locale",
                        "Nous proposons un algorithme génétique hybridé avec une recherche locale pour l'ordonnancement d'ateliers flexibles. "
                                + "Sur des jeux d'essai classiques, la méthode améliore les meilleures solutions connues en un temps de calcul raisonnable.",
                        "We propose a genetic algorithm hybridised with local search for the flexible job shop scheduling problem.",
                        List.of("Introduction. L'ordonnancement d'ateliers flexibles consiste à affecter des opérations à des machines et à les séquencer.",
                                "Méthode. Le chromosome code l'affectation et la séquence ; une recherche tabou améliore chaque descendant.",
                                "Résultats. Sur les instances de référence, l'écart moyen à la meilleure solution connue est inférieur à un pour cent.",
                                "Conclusion. L'hybridation accélère la convergence et reste simple à paramétrer.")),
                new Doc("automatic-summarization.pdf", Document.VisibiliteDocument.PUBLIC,
                        "Automatic summarization of bilingual scientific articles",
                        "Sonia Jlassi, Rim Ben Youssef", "automatic summarization ; information retrieval ; scientific articles",
                        "Nous évaluons des méthodes de résumé automatique sur des articles scientifiques en français et en anglais.",
                        "We evaluate extractive and abstractive summarization methods on a corpus of French and English scientific articles. "
                                + "Abstractive models produce more fluent summaries while extractive ones remain more faithful to the source.",
                        List.of("Introduction. Researchers face a growing number of articles; summaries help them decide what to read.",
                                "Corpus. The corpus contains articles and their author abstracts in French and English.",
                                "Evaluation. ROUGE scores and a human study compare fluency and faithfulness.",
                                "Conclusion. A hybrid approach selects sentences first and then rewrites them.")),
                new Doc("chiffrement-leger-iot.pdf", Document.VisibiliteDocument.PUBLIC_RESUME_SEUL,
                        "Chiffrement léger pour objets connectés : rapport technique",
                        "Omar Karray, Mehdi Gharbi", "chiffrement léger ; internet des objets ; sécurité ; énergie",
                        "Ce rapport compare des primitives de chiffrement léger sur des microcontrôleurs contraints en énergie et propose des recommandations de déploiement.",
                        "This report compares lightweight ciphers on energy-constrained microcontrollers.",
                        List.of("Introduction. Les objets connectés disposent de peu de mémoire et d'énergie.",
                                "Protocole. Chaque primitive est mesurée en temps de calcul, en mémoire et en énergie consommée.",
                                "Résultats. Les chiffrements par blocs légers offrent le meilleur compromis sur les cibles étudiées.",
                                "Recommandations. Le choix dépend du profil de communication de l'objet.")));

        List<Long> ids = new ArrayList<>();
        Map<Long, Document.VisibiliteDocument> visibilites = new java.util.HashMap<>();
        for (Doc d : docs) {
            Document doc = documentService.televerser(new FichierMemoire(d.fichier(), "application/pdf", pdf(d)));
            ids.add(doc.getId());
            visibilites.put(doc.getId(), d.visibilite());
        }
        // L'extraction (Ollama) est asynchrone et attend la table des passages, créée quand l'application est
        // prête (DocumentSearchSchemaInitializer) : traitement puis publication, sans retarder le démarrage.
        Thread t = new Thread(() -> publierQuandPrets(ids, visibilites), "demo-documents");
        t.setDaemon(true);
        t.start();
    }

    private void publierQuandPrets(List<Long> ids, Map<Long, Document.VisibiliteDocument> visibilites) {
        long limite = System.currentTimeMillis() + 15 * 60_000L;
        while (!tablePassagesPrete()) {
            if (System.currentTimeMillis() > limite || !attendre()) return;
        }
        ids.forEach(documentProcessingService::traiterAsync);
        List<Long> restants = new ArrayList<>(ids);
        while (!restants.isEmpty() && System.currentTimeMillis() < limite) {
            for (Long id : List.copyOf(restants)) {
                Document.StatutDocument s = documentRepository.findById(id).map(Document::getStatut).orElse(null);
                if (s == Document.StatutDocument.A_VERIFIER) {
                    try {
                        documentService.modifierVisibilite(id, visibilites.get(id), null);
                        documentService.publier(id);
                        log.info("Démo : document {} publié ({}).", id, visibilites.get(id));
                    } catch (RuntimeException e) {
                        log.warn("Démo : document {} non publié ({})", id, e.getMessage());
                    }
                    restants.remove(id);
                } else if (s == null || s == Document.StatutDocument.ECHEC) {
                    log.warn("Démo : document {} non traité (statut {}).", id, s);
                    restants.remove(id);
                }
            }
            if (!attendre()) return;
        }
        if (!restants.isEmpty()) log.warn("Démo : documents {} encore en traitement, laissés à vérifier.", restants);
    }

    private boolean tablePassagesPrete() {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT to_regclass('document_passages') IS NOT NULL", Boolean.class));
    }

    private static boolean attendre() {
        try {
            Thread.sleep(3000);
            return true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /** Petit article PDF (une page) : titre, auteurs, résumés, mots-clés, sections. */
    static byte[] pdf(Doc d) {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            doc.getDocumentInformation().setTitle(d.titre());
            doc.getDocumentInformation().setAuthor(d.auteurs());
            PDPage page = new PDPage(PDRectangle.A4);
            doc.addPage(page);
            PDType1Font gras = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
            PDType1Font normal = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDType1Font italique = new PDType1Font(Standard14Fonts.FontName.HELVETICA_OBLIQUE);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                float[] y = {790};
                ecrire(cs, gras, 16, d.titre(), y, 22);
                ecrire(cs, normal, 11, d.auteurs() + " - LIMTIC, Université de Tunis El Manar", y, 16);
                y[0] -= 10;
                ecrire(cs, gras, 12, "Résumé", y, 16);
                ecrire(cs, normal, 10, d.resume(), y, 13);
                y[0] -= 6;
                ecrire(cs, gras, 12, "Abstract", y, 16);
                ecrire(cs, italique, 10, d.abstractEn(), y, 13);
                y[0] -= 6;
                ecrire(cs, normal, 10, "Mots-clés : " + d.motsCles(), y, 13);
                y[0] -= 10;
                for (String s : d.sections()) {
                    ecrire(cs, normal, 10, s, y, 13);
                    y[0] -= 6;
                }
                ecrire(cs, italique, 8, "Document fictif généré pour la démonstration de la plateforme.", y, 11);
            }
            doc.save(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("PDF de démonstration non généré : " + e.getMessage(), e);
        }
    }

    /** Texte coupé à la largeur de la page (marges de 60 points). */
    private static void ecrire(PDPageContentStream cs, PDType1Font police, float taille, String texte, float[] y, float interligne)
            throws IOException {
        float largeur = PDRectangle.A4.getWidth() - 120;
        StringBuilder ligne = new StringBuilder();
        List<String> lignes = new ArrayList<>();
        for (String mot : texte.split(" ")) {
            String essai = ligne.isEmpty() ? mot : ligne + " " + mot;
            if (police.getStringWidth(essai) / 1000 * taille > largeur && !ligne.isEmpty()) {
                lignes.add(ligne.toString());
                ligne = new StringBuilder(mot);
            } else {
                ligne = new StringBuilder(essai);
            }
        }
        if (!ligne.isEmpty()) lignes.add(ligne.toString());
        for (String l : lignes) {
            cs.beginText();
            cs.setFont(police, taille);
            cs.newLineAtOffset(60, y[0]);
            cs.showText(l);
            cs.endText();
            y[0] -= interligne;
        }
    }

    // ─── Campagne du rapport (année précédente, en saisie) ──────────────────

    /**
     * Campagne de l'année écoulée ouverte à la saisie : dates fixées autour d'aujourd'hui, le directeur
     * responsable de chaque rubrique ; l'ouverture est forcée avec un motif, la fiche d'identité (F1)
     * restant à compléter pendant la démonstration.
     */
    private void campagne(Membres m) {
        int annee = LocalDate.now().getYear() - 1;
        Compte dir = m.directeur();
        if (dir == null || dir.getRole() != org.projetweb.projetweb.model.enums.Role.ROLE_DIRECTEUR) {
            throw new IllegalStateException("aucun compte directeur pour ouvrir la campagne");
        }
        campagneService.creer(annee, dir);
        String nom = (dir.getPrenom() + " " + dir.getNom()).trim();
        List<RubriqueAffectation> rubriques = Rubriques.ORDRE.stream()
                .map(code -> new RubriqueAffectation(code, new Responsable(nom, null), false)).toList();
        LocalDate auj = LocalDate.now();
        campagneService.modifierParametres(annee, new Parametres(auj.minusDays(10), auj.plusDays(20), auj.plusDays(30),
                auj.plusDays(40), LocalDate.of(annee, 12, 31), rubriques, new Relances(false, List.of(7, 2))), dir);
        campagneService.changerEtape(annee, new ChangementEtapeRequest(EtapeCampagne.SAISIE, null,
                "Campagne de démonstration : la fiche d'identité (F1) se complète pendant la saisie.", true), dir);
    }

    // ─── Fichier en mémoire (images et PDF générés) ─────────────────────────

    private record FichierMemoire(String nom, String type, byte[] contenu) implements MultipartFile {
        @Override public String getName() { return "fichier"; }
        @Override public String getOriginalFilename() { return nom; }
        @Override public String getContentType() { return type; }
        @Override public boolean isEmpty() { return contenu.length == 0; }
        @Override public long getSize() { return contenu.length; }
        @Override public byte[] getBytes() { return contenu.clone(); }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(contenu); }
        @Override public void transferTo(File dest) throws IOException { Files.write(dest.toPath(), contenu); }
    }
}
