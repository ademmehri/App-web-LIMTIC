package org.projetweb.projetweb.service.site;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.projetweb.projetweb.dto.MembreDtos.ChercheurDetailDto;
import org.projetweb.projetweb.dto.SiteDtos.DirectionDtos;
import org.projetweb.projetweb.dto.SiteDtos.LaboratoireDtos.*;
import org.projetweb.projetweb.dto.SiteDtos.PageLegaleDtos;
import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos;
import org.projetweb.projetweb.dto.SiteDtos.StatistiquesPubliquesDto;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.site.PageLegale;
import org.projetweb.projetweb.model.site.PageLegaleVersion;
import org.projetweb.projetweb.model.site.Parametre;
import org.projetweb.projetweb.repository.*;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.site.PageLegaleRepository;
import org.projetweb.projetweb.repository.site.PageLegaleVersionRepository;
import org.projetweb.projetweb.repository.site.ParametreRepository;
import org.projetweb.projetweb.service.MembrePublicService;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.file.Path;
import java.time.Instant;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Règles des services de la phase 2, avec un stockage en mémoire (aucune base). */
class ServicesSiteTest {

    final ObjectMapper json = new ObjectMapper();
    final Map<String, Parametre> parametresEnBase = new HashMap<>();
    ParametreStore store;
    final JournalParametres journal = new JournalParametres();
    final Compte directeur = Compte.builder().id(3L).nom("Haddad").prenom("Leïla").email("l.haddad@isi.utm.tn")
            .role(Role.ROLE_DIRECTEUR).actif(true).build();

    @TempDir Path dossier;
    FichierSiteService fichiers;

    @BeforeEach
    void stockage() {
        ParametreRepository repo = mock(ParametreRepository.class);
        when(repo.findById(anyString())).thenAnswer(i -> Optional.ofNullable(parametresEnBase.get(i.<String>getArgument(0))));
        when(repo.save(any())).thenAnswer(i -> {
            Parametre p = i.getArgument(0);
            parametresEnBase.put(p.getCle(), p);
            return p;
        });
        store = new ParametreStore(repo, json);
        fichiers = new FichierSiteService(dossier.toString(), "http://localhost:8080");
    }

    // ── Paramètres ──────────────────────────────────────────────────

    @Test
    void parametresParDefautSurs() {
        ParametresService s = new ParametresService(store, fichiers, journal);
        ParametresDtos.SiteParametres p = s.tout();
        assertThat(p.identite().acronyme()).isEqualTo("LIMTIC");
        assertThat(p.contact().email()).isNull();
        assertThat(p.contact().reseaux()).isNotNull();
        assertThat(p.logos().clair()).isNull();
        assertThat(p.conservationMessagesMois()).isEqualTo(12);
    }

    @Test
    void contactEnregistreEtReseauxMasquesFiltres() {
        ParametresService s = new ParametresService(store, fichiers, journal);
        s.modifierContact(new ParametresDtos.ContactRequest(" limtic@isi.utm.tn ", "", null, "2 rue Abou Raihane Bayrouni",
                "2080", "Ariana", "Tunisie", null, new ParametresDtos.Coordonnees(36.86, 10.19),
                new ParametresDtos.Reseaux("https://www.linkedin.com/company/limtic", null, null, null, null, null, null),
                List.of("linkedin", "inconnu"), 24), directeur);
        ParametresDtos.Contact c = s.contact();
        assertThat(c.email()).isEqualTo("limtic@isi.utm.tn");
        assertThat(c.telephone()).isNull();
        assertThat(c.reseauxMasques()).containsExactly("linkedin");
        assertThat(s.conservation()).isEqualTo(24);
    }

    @Test
    void typeDeFichierInconnu404() {
        ParametresService s = new ParametresService(store, fichiers, journal);
        assertThatThrownBy(() -> s.envoyerFichier("arriere-plan",
                new MockMultipartFile("fichier", new byte[]{1}), directeur))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    // ── Laboratoire ─────────────────────────────────────────────────

    @Test
    void temoignageSansAccordJamaisPublic() {
        LaboratoireService s = new LaboratoireService(store, fichiers, journal);
        s.enregistrer(presentation(List.of(
                new Temoignage(null, "Amal", "Doctorante", null, "Un labo formidable.", true),
                new Temoignage(null, "Sami", "Partenaire", null, "Très bien.", false))), Map.of(), directeur);
        assertThat(s.publique().temoignages()).extracting(Temoignage::nom).containsExactly("Amal");
        assertThat(s.admin().temoignages()).extracting(Temoignage::id).containsExactly(1L, 2L);
    }

    @Test
    void laboratoireRefuseFichierInattenduEtMauvaiseVideo() {
        LaboratoireService s = new LaboratoireService(store, fichiers, journal);
        assertThatThrownBy(() -> s.enregistrer(presentation(List.of()),
                Map.of("script", new MockMultipartFile("script", new byte[]{1})), directeur))
                .hasMessageContaining("Fichier inattendu");
        Presentation p = presentation(List.of());
        Presentation videoPiegee = new Presentation(p.introduction(), p.sections(), p.dates(), "",
                new Video("YOUTUBE", "https://evil.tn/watch?v=abcdefgh", null), null, List.of(), List.of());
        assertThatThrownBy(() -> s.enregistrer(videoPiegee, Map.of(), directeur)).hasMessageContaining("YouTube");
        Presentation icone = new Presentation("", p.sections(), List.of(), "", null, null,
                List.of(new ElementFonctionnement("bombe", "Titre", "")), List.of());
        assertThatThrownBy(() -> s.enregistrer(icone, Map.of(), directeur)).hasMessageContaining("pictogramme");
    }

    @Test
    void datesTrieesEtSectionsCompletees() {
        LaboratoireService s = new LaboratoireService(store, fichiers, journal);
        Presentation p = new Presentation("Intro", null, List.of(new DateCle(2015, "Axe IA"), new DateCle(2005, "Création")),
                null, new Video("YOUTUBE", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", null), null, null, null);
        Presentation r = s.enregistrer(p, Map.of(), directeur);
        assertThat(r.dates()).extracting(DateCle::annee).containsExactly(2005, 2015);
        assertThat(r.sections().mission()).isNotNull();
        assertThat(r.video().type()).isEqualTo("YOUTUBE");
    }

    private static Presentation presentation(List<Temoignage> temoignages) {
        return new Presentation("Intro", new Sections(Section.vide(), Section.vide(), Section.vide()),
                List.of(), "", null, null, List.of(), temoignages);
    }

    // ── Pages légales ───────────────────────────────────────────────

    @Test
    void brouillonJamaisPublieEtVersionPublieeConservee() {
        Map<String, PageLegale> enBase = new HashMap<>();
        List<PageLegaleVersion> historique = new ArrayList<>();
        PageLegaleRepository pages = mock(PageLegaleRepository.class);
        when(pages.findById(anyString())).thenAnswer(i -> Optional.ofNullable(enBase.get(i.<String>getArgument(0))));
        when(pages.save(any())).thenAnswer(i -> {
            PageLegale p = i.getArgument(0);
            enBase.put(p.getCode(), p);
            return p;
        });
        PageLegaleVersionRepository versions = mock(PageLegaleVersionRepository.class);
        when(versions.save(any())).thenAnswer(i -> {
            PageLegaleVersion v = i.getArgument(0);
            v.setId((long) historique.size() + 1);
            historique.add(0, v);
            return v;
        });
        when(versions.findByCodeOrderByPublieeLeDescIdDesc(anyString())).thenAnswer(i -> List.copyOf(historique));
        when(versions.findFirstByCodeOrderByPublieeLeDescIdDesc(anyString()))
                .thenAnswer(i -> historique.stream().findFirst());
        PageLegaleService s = new PageLegaleService(pages, versions, store, journal, json);

        // 1. brouillon : rien de public
        s.enregistrer("confidentialite", maj("<p>Version 1</p>", "BROUILLON", null), directeur);
        PageLegaleDtos.Page publique = s.publique("confidentialite").page();
        assertThat(publique.contenu()).isEmpty();
        assertThat(publique.introduction()).isEmpty();
        assertThat(publique.statut()).isEqualTo("BROUILLON");
        assertThat(s.admin("confidentialite").page().contenu()).isEqualTo("<p>Version 1</p>");

        // 2. publication : résumé obligatoire
        assertThatThrownBy(() -> s.enregistrer("confidentialite", maj("<p>Version 1</p>", "PUBLIEE", " "), directeur))
                .hasMessageContaining("résumé");
        s.enregistrer("confidentialite", maj("<p>Version 1</p><script>x</script>", "PUBLIEE", "Première version"), directeur);
        publique = s.publique("confidentialite").page();
        assertThat(publique.contenu()).isEqualTo("<p>Version 1</p>");
        assertThat(publique.statut()).isEqualTo("PUBLIEE");
        assertThat(publique.dateMiseAJour()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2})?\\+01:00");
        assertThat(publique.versions()).singleElement()
                .satisfies(v -> assertThat(v.auteur()).isEqualTo("Leïla Haddad"));

        // 3. nouveau brouillon : la version publiée reste en ligne
        s.enregistrer("confidentialite", maj("<p>Version 2 en cours</p>", "BROUILLON", null), directeur);
        assertThat(s.publique("confidentialite").page().contenu()).isEqualTo("<p>Version 1</p>");
        assertThat(s.admin("confidentialite").page().statut()).isEqualTo("BROUILLON");

        assertThatThrownBy(() -> s.publique("cgu")).isInstanceOf(ResourceNotFoundException.class);
    }

    private static PageLegaleDtos.MiseAJour maj(String contenu, String statut, String resume) {
        return new PageLegaleDtos.MiseAJour("Intro", List.of(new PageLegaleDtos.PointEnBref("shield", "Aucune revente")),
                contenu, statut, resume);
    }

    // ── Chiffres publics ────────────────────────────────────────────

    @Test
    void chiffresSansInvention() {
        ChercheurRepository chercheurs = mock(ChercheurRepository.class);
        Chercheur actif = new Chercheur();
        actif.setStatutValidation(org.projetweb.projetweb.model.enums.StatutValidation.VALIDE);
        Chercheur retraite = new Chercheur();
        retraite.setStatut(StatutChercheur.RETRAITE);
        retraite.setStatutValidation(org.projetweb.projetweb.model.enums.StatutValidation.VALIDE);
        Chercheur brouillon = new Chercheur(); // fiche non validée : jamais comptée (BUG-18)
        when(chercheurs.findAll()).thenReturn(List.of(actif, retraite, brouillon));
        DoctorantRepository doctorants = mock(DoctorantRepository.class);
        Doctorant enCours = new Doctorant();
        enCours.setStatut(StatutDoctorant.EN_COURS);
        enCours.setStatutValidation(org.projetweb.projetweb.model.enums.StatutValidation.VALIDE);
        Doctorant soumis = new Doctorant();
        soumis.setStatut(StatutDoctorant.EN_COURS);
        soumis.setStatutValidation(org.projetweb.projetweb.model.enums.StatutValidation.SOUMIS);
        when(doctorants.findAll()).thenReturn(List.of(enCours, soumis));
        PublicationRepository publications = mock(PublicationRepository.class);
        when(publications.countByStatut(StatutPublication.PUBLIEE)).thenReturn(5L);
        ProjectRepository projets = mock(ProjectRepository.class);
        when(projets.countPublies()).thenReturn(2L);
        TheseRepository theses = mock(TheseRepository.class);
        when(theses.findAll()).thenReturn(List.of());
        DomaineRepository axes = mock(DomaineRepository.class);
        when(axes.count()).thenReturn(0L);

        StatistiquesPubliquesDto d = new StatistiquesPubliquesService(chercheurs, doctorants, publications, projets,
                theses, axes).calculer();
        assertThat(d.chercheurs()).isEqualTo(1L);
        assertThat(d.doctorants()).isEqualTo(1L);
        assertThat(d.publications()).isEqualTo(5L);
        assertThat(d.projets()).isEqualTo(2L);
        assertThat(d.thesesSoutenues()).isNull();
        assertThat(d.axes()).isNull();
        assertThat(d.paysPartenaires()).isNull();
    }

    // ── Direction ───────────────────────────────────────────────────

    @Test
    void directionReutiliseLaFicheChercheur() {
        Chercheur fiche = new Chercheur();
        fiche.setId(12L);
        fiche.setDirecteur(true);
        fiche.setTelephone("+216 71 000 001");
        ChercheurRepository chercheurs = mock(ChercheurRepository.class);
        when(chercheurs.findFirstByDirecteurTrue()).thenReturn(Optional.of(fiche));
        when(chercheurs.findByTelephone(anyString())).thenReturn(Optional.empty());
        when(chercheurs.findById(12L)).thenReturn(Optional.of(fiche));
        MembrePublicService membres = mock(MembrePublicService.class);
        when(membres.directeur()).thenAnswer(i -> new ChercheurDetailDto(12L, "Haddad", "Leïla", "PR", null, null, null,
                null, fiche.getTelephone(), null, null, null, null, null, null, null, null, fiche.getMotDuDirecteur(),
                List.of(), List.of(), List.of()));
        when(membres.ficheGestion(any())).thenAnswer(i -> {
            Chercheur c = i.getArgument(0);
            return new ChercheurDetailDto(c.getId(), "Nom", "Prénom", "PR", null, null, null, null, c.getTelephone(),
                    null, null, null, null, null, null, null, null, c.getMotDuDirecteur(), List.of(), List.of(), List.of());
        });
        DirectionService s = new DirectionService(chercheurs, membres, store, fichiers, journal);

        assertThat(s.lire().fonction()).isEqualTo("Directeur du laboratoire");
        assertThat(s.lire().parcours()).isEmpty();

        DirectionDtos.Directeur d = s.enregistrer(new DirectionDtos.MiseAJour("haddad-leila-12",
                "Directrice du laboratoire", "Le mot", "<p onclick=\"x()\">Bienvenue</p><script>x</script>", null,
                "Une citation", "+216 71 000 002", false, false,
                List.of(new DirectionDtos.EtapeParcours(null, "Directrice", "ISI", "2020-09", null, null, List.of()))),
                null, null, directeur);
        assertThat(fiche.getMotDuDirecteur()).isEqualTo("<p>Bienvenue</p>");
        assertThat(fiche.getTelephone()).isEqualTo("+216 71 000 002");
        assertThat(d.fonction()).isEqualTo("Directrice du laboratoire");
        assertThat(d.parcours()).singleElement().satisfies(e -> assertThat(e.id()).isEqualTo(1L));

        assertThat(s.lireGestion()).get().satisfies(g -> assertThat(g.chercheur().id()).isEqualTo(12L));

        // Choisir une autre fiche la désigne : l'ancien directeur perd ce statut, les compléments repartent de zéro
        Chercheur autre = new Chercheur();
        autre.setId(99L);
        when(chercheurs.findById(99L)).thenReturn(Optional.of(autre));
        when(chercheurs.findAll()).thenReturn(List.of(fiche, autre));
        DirectionDtos.Directeur nouveau = s.enregistrer(new DirectionDtos.MiseAJour("autre-personne-99", null, null,
                null, null, null, null, false, false, List.of()), null, null, directeur);
        assertThat(autre.getDirecteur()).isTrue();
        assertThat(fiche.getDirecteur()).isFalse();
        assertThat(nouveau.chercheur().id()).isEqualTo(99L);
        assertThat(nouveau.fonction()).isEqualTo("Directeur du laboratoire");

        when(chercheurs.findById(7L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> s.enregistrer(new DirectionDtos.MiseAJour("inconnu-7", null, null, null,
                null, null, null, false, false, List.of()), null, null, directeur))
                .isInstanceOf(org.projetweb.projetweb.exception.ResourceNotFoundException.class);

        when(chercheurs.findFirstByDirecteurTrue()).thenReturn(Optional.empty());
        assertThat(s.lireGestion()).isEmpty();
        assertThat(DirectionService.idDuSlug("12")).isEqualTo(12L);
        assertThat(Instant.now()).isNotNull();
    }
}
