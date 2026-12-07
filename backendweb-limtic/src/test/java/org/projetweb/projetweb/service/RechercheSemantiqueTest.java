package org.projetweb.projetweb.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.IADto.RecommandationResponse;
import org.projetweb.projetweb.dto.IADto.RecommandationResponse.PublicationRecommandee;
import org.projetweb.projetweb.dto.IADto.SemanticSearchResult;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.ia.DocumentsIaService;
import org.projetweb.projetweb.service.ia.ModeleIa;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** Recherche par le sens et recommandations (/api/ia/recherche, /api/ia/recommander). */
class RechercheSemantiqueTest {

    private VectorStore store;
    private ModeleIa modele;
    private PublicationRepository publications;
    private CompteRepository comptes;
    private IaService service;

    @BeforeEach
    void init() {
        store = mock(VectorStore.class);
        modele = mock(ModeleIa.class);
        publications = mock(PublicationRepository.class);
        comptes = mock(CompteRepository.class);
        service = new IaService(modele, store, new ObjectMapper(), publications, comptes, mock(DocumentsIaService.class));
    }

    private static Document doc(long id, double distance) {
        return Document.builder().id("d" + id).text("Publication " + id)
                .metadata(Map.of("publicationId", String.valueOf(id), "titre", "Publication " + id, "distance", distance))
                .build();
    }

    // ── Recherche par le sens ───────────────────────────────────────────

    @Test
    void laPlusProcheArriveEnPremierAvecUnScoreDePertinence() {
        // le vector store renvoie des distances : 0,40 est plus proche que 0,45
        when(store.similaritySearch(any(SearchRequest.class))).thenReturn(List.of(doc(2, 0.45), doc(1, 0.40)));

        List<SemanticSearchResult> r = service.rechercheSemantique("imagerie médicale").resultats();

        assertThat(r).extracting(SemanticSearchResult::id).containsExactly(1L, 2L);
        assertThat(r.get(0).score()).isCloseTo(0.60, within(1e-9));
    }

    @Test
    void unResultatTropLoinDuMeilleurEstEcarte() {
        // meilleur 0,70 : 0,55 est à plus de 0,10 d'écart
        when(store.similaritySearch(any(SearchRequest.class))).thenReturn(List.of(doc(1, 0.30), doc(2, 0.36), doc(3, 0.45)));
        assertThat(service.rechercheSemantique("a").resultats()).extracting(SemanticSearchResult::id).containsExactly(1L, 2L);
    }

    @Test
    void uneRequeteHorsSujetNeRenvoieRien() {
        // bge-m3 : « football » reste sous 0,40 de similarité
        when(store.similaritySearch(any(SearchRequest.class))).thenReturn(List.of(doc(1, 0.62)));
        assertThat(service.rechercheSemantique("football").resultats()).isEmpty();
    }

    // ── Recommandations ─────────────────────────────────────────────────

    private final Domaine imagerie = Domaine.builder().id(1L).nom("Imagerie").description("Traitement d'images").build();
    private final Domaine securite = Domaine.builder().id(2L).nom("Sécurité").build();

    private Publication publiee(long id, Domaine axe, Long auteur, String... mots) {
        Publication p = new Publication();
        p.setId(id);
        p.setTitre("Publication " + id);
        p.setAnneePublication(2025);
        p.setStatut(Publication.StatutPublication.PUBLIEE);
        p.setMotsCles(new ArrayList<>(List.of(mots)));
        if (axe != null) p.getAxes().add(axe);
        Compte c = mock(Compte.class);
        when(c.getId()).thenReturn(auteur);
        p.setCompte(c);
        return p;
    }

    private Compte compte(Domaine... interets) {
        Compte c = mock(Compte.class);
        when(c.getId()).thenReturn(99L);
        when(c.getEmail()).thenReturn("a@b.tn");
        when(c.getDomainesInterets()).thenReturn(List.of(interets));
        when(comptes.findByEmailAvecDomaines("a@b.tn")).thenReturn(Optional.of(c));
        return c;
    }

    @Test
    void sansDomaineDInteretAucuneRecommandation() {
        assertThat(service.recommanderPublications(compte()).recommandations()).isEmpty();
        verifyNoInteractions(store, modele);
    }

    @Test
    void lesRecommandationsCombinentAxeEtProximiteSansModeleDeLangage() {
        Compte moi = compte(imagerie);
        Publication proche = publiee(1, null, 5L, "ECG", "réseaux convolutifs", "classification", "signaux");
        Publication deLAxe = publiee(2, imagerie, 6L);
        Publication lointaine = publiee(3, null, 7L);
        Publication mienne = publiee(4, imagerie, 99L);
        // similarités 0,66 (proche) et 0,40 (lointaine, sous le score minimal)
        when(store.similaritySearch(any(SearchRequest.class))).thenReturn(List.of(doc(1, 0.34), doc(3, 0.60)));
        when(publications.findAllById(any())).thenReturn(List.of(proche, lointaine));
        when(publications.findByStatut(Publication.StatutPublication.PUBLIEE)).thenReturn(List.of(proche, deLAxe, lointaine, mienne));

        List<PublicationRecommandee> r = service.recommanderPublications(moi).recommandations();

        assertThat(r).extracting(PublicationRecommandee::id).containsExactly(1L, 2L);
        assertThat(r.get(0).score()).isEqualTo(89); // (0,66 − 0,35) / 0,35
        assertThat(r.get(0).raison()).contains("« Imagerie »").contains("mots-clés : ECG, réseaux convolutifs, classification");
        assertThat(r.get(1).score()).isEqualTo(IaService.SCORE_AXE);
        assertThat(r.get(1).raison()).contains("axe « Imagerie »");
        verifyNoInteractions(modele);
    }

    @Test
    void laRequeteDUnDomaineReprendSaDescription() {
        assertThat(IaService.requeteDomaine(imagerie)).isEqualTo("Imagerie. Traitement d'images");
        assertThat(IaService.requeteDomaine(securite)).isEqualTo("Sécurité");
    }

    @Test
    void sansIndexLesPublicationsDesAxesRestentRecommandees() {
        Compte moi = compte(securite);
        when(store.similaritySearch(any(SearchRequest.class))).thenThrow(new RuntimeException("Ollama arrêté"));
        Publication deLAxe = publiee(8, securite, 3L);
        when(publications.findAllById(any())).thenReturn(List.of());
        when(publications.findByStatut(Publication.StatutPublication.PUBLIEE)).thenReturn(List.of(deLAxe));

        assertThat(service.recommanderPublications(moi).recommandations()).extracting(PublicationRecommandee::id).containsExactly(8L);
    }

    // ── Mots-clés ───────────────────────────────────────────────────────

    @Test
    void laRechercheParMotCleIgnoreAccentsEtMajuscules() {
        assertThat(PublicationRepository.AVEC_ACCENTS).hasSameSizeAs(PublicationRepository.SANS_ACCENTS);
        assertThat(PublicationRepository.sansAccents("Réseaux ÉLECTRIQUES à Sfax")).isEqualTo("reseaux electriques a sfax");
    }
}
