package org.projetweb.projetweb.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.IADto.RecommandationResponse;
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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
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

    private static Document doc(long id, String titre, double distance) {
        return Document.builder().id("d" + id).text(titre + " résumé")
                .metadata(Map.of("publicationId", String.valueOf(id), "titre", titre, "distance", distance))
                .build();
    }

    @Test
    void laPlusProcheArriveEnPremierAvecUnScoreDePertinence() {
        // le vector store renvoie des distances : 0,35 est plus proche que 0,40
        when(store.similaritySearch(any(SearchRequest.class)))
                .thenReturn(List.of(doc(2, "Intrusions", 0.40), doc(1, "Imagerie médicale", 0.35)));

        List<SemanticSearchResult> r = service.rechercheSemantique("imagerie médicale").resultats();

        assertThat(r).extracting(SemanticSearchResult::id).containsExactly(1L, 2L);
        assertThat(r.get(0).score()).isCloseTo(0.65, org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void unResultatTropLoinDuMeilleurEstEcarte() {
        // meilleur 0,70 : 0,60 est à plus de 0,08 d'écart
        when(store.similaritySearch(any(SearchRequest.class)))
                .thenReturn(List.of(doc(1, "A", 0.30), doc(2, "B", 0.33), doc(3, "C", 0.40)));
        assertThat(service.rechercheSemantique("a").resultats()).extracting(SemanticSearchResult::id).containsExactly(1L, 2L);
    }

    @Test
    void unResultatSousLeSeuilEstEcarte() {
        when(store.similaritySearch(any(SearchRequest.class)))
                .thenReturn(List.of(doc(1, "Imagerie médicale", 0.60)));
        assertThat(service.rechercheSemantique("football").resultats()).isEmpty();
    }

    private Publication publiee(long id, String titre) {
        Publication p = new Publication();
        p.setId(id);
        p.setTitre(titre);
        p.setStatut(Publication.StatutPublication.PUBLIEE);
        p.setMotsCles(new ArrayList<>());
        return p;
    }

    private Compte compteAvecDomaine() {
        Compte c = mock(Compte.class);
        when(c.getEmail()).thenReturn("a@b.tn");
        Domaine d = Domaine.builder().id(1L).nom("Sécurité").build();
        when(c.getDomainesInterets()).thenReturn(List.of(d));
        when(comptes.findByEmailAvecDomaines("a@b.tn")).thenReturn(Optional.of(c));
        when(store.similaritySearch(any(SearchRequest.class)))
                .thenReturn(List.of(doc(1, "A", 0.4), doc(2, "B", 0.45)));
        when(publications.findAllById(any())).thenReturn(List.of(publiee(1, "A"), publiee(2, "B")));
        return c;
    }

    @Test
    void lesRecommandationsSontTrieesParScore() {
        Compte compte = compteAvecDomaine();
        when(modele.demander(anyString())).thenReturn(
                "[{\"id\":1,\"score\":55,\"raison\":\"x\"},{\"id\":2,\"score\":90,\"raison\":\"y\"},{\"id\":2,\"score\":80,\"raison\":\"z\"}]");

        RecommandationResponse r = service.recommanderPublications(compte);

        assertThat(r.recommandations()).extracting(RecommandationResponse.PublicationRecommandee::id).containsExactly(2L, 1L);
        assertThat(r.recommandations().get(0).score()).isEqualTo(90);
    }

    @Test
    void desPublicationsJugeesHorsSujetNeSontPasRecommandees() {
        Compte compte = compteAvecDomaine();
        when(modele.demander(anyString())).thenReturn("[{\"id\":1,\"score\":10,\"raison\":\"x\"},{\"id\":2,\"score\":5,\"raison\":\"y\"}]");

        RecommandationResponse r = service.recommanderPublications(compte);

        assertThat(r.recommandations()).isEmpty();
    }

    @Test
    void sansReponseDuModeleLesPlusProchesSontRecommandees() {
        Compte compte = compteAvecDomaine();
        when(modele.demander(anyString())).thenThrow(new org.projetweb.projetweb.exception.IaIndisponibleException(new RuntimeException("délai")));

        RecommandationResponse r = service.recommanderPublications(compte);

        assertThat(r.recommandations()).extracting(RecommandationResponse.PublicationRecommandee::id).containsExactly(1L, 2L);
        assertThat(r.recommandations().get(0).score()).isEqualTo(60);
        assertThat(r.recommandations().get(0).raison()).contains("Sécurité");
    }
}
