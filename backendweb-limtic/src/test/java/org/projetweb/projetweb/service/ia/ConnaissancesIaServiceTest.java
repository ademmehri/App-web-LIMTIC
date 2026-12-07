package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.MembreDtos.ChercheurListeDto;
import org.projetweb.projetweb.model.AuteurPublication;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.MembrePublicService;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Point 3 : « Qui travaille sur… ? » à partir des publications publiques. */
class ConnaissancesIaServiceTest {

    static Document entree(long id, double distance) {
        return new Document("p" + id, "texte", Map.of("publicationId", String.valueOf(id), "distance", distance));
    }

    static Chercheur chercheur(long id) {
        Chercheur c = new Chercheur();
        c.setId(id);
        return c;
    }

    static Publication publication(long id, Publication.StatutPublication statut, Chercheur... auteurs) {
        Publication p = new Publication();
        p.setId(id);
        p.setTitre("Publication " + id);
        p.setAnneePublication(2025);
        p.setStatut(statut);
        for (Chercheur c : auteurs) {
            AuteurPublication a = new AuteurPublication();
            a.setChercheur(c);
            a.setPublication(p);
            p.getAuteurs().add(a);
        }
        return p;
    }

    static ChercheurListeDto fiche(long id) {
        return new ChercheurListeDto(id, "Nom" + id, "Prénom", null, null, null, null, null, null, List.of(), null, null, null, null);
    }

    @Test
    void lesChercheursSontClassesParProximiteDeLeursPublicationsPubliques() {
        VectorStore index = mock(VectorStore.class);
        PublicationRepository pubs = mock(PublicationRepository.class);
        MembrePublicService membres = mock(MembrePublicService.class);
        Chercheur sonia = chercheur(10L), karim = chercheur(11L), brouillon = chercheur(12L);
        when(index.similaritySearch(any(SearchRequest.class))).thenReturn(List.of(entree(1, 0.2), entree(2, 0.4), entree(3, 0.1)));
        when(pubs.findAllById(any())).thenReturn(List.of(
                publication(1, Publication.StatutPublication.PUBLIEE, sonia, karim),
                publication(2, Publication.StatutPublication.PUBLIEE, sonia, brouillon),
                publication(3, Publication.StatutPublication.EN_ATTENTE, karim))); // non publiée : ignorée
        when(membres.fichePublique(sonia)).thenReturn(Optional.of(fiche(10L)));
        when(membres.fichePublique(karim)).thenReturn(Optional.of(fiche(11L)));
        when(membres.fichePublique(brouillon)).thenReturn(Optional.empty()); // fiche non validée : absente

        List<ConnaissancesIaService.Expert> experts = new ConnaissancesIaService(index, pubs, mock(ChercheurRepository.class), membres)
                .experts("détection d'intrusions");

        assertThat(experts).extracting(e -> e.chercheur().id()).containsExactly(10L, 11L);
        assertThat(experts.get(0).score()).isEqualTo(1.4); // 0,8 + 0,6
        assertThat(experts.get(0).publications()).extracting(ConnaissancesIaService.PublicationCitee::id).containsExactly(1L, 2L);
        assertThat(experts.get(1).publications()).extracting(ConnaissancesIaService.PublicationCitee::id).containsExactly(1L);
    }

    @Test
    void uneQuestionVideOuTropLongueEstRefusee() {
        assertThatThrownBy(() -> ConnaissancesIaService.question(" ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ConnaissancesIaService.question("x".repeat(301))).isInstanceOf(IllegalArgumentException.class);
    }
}
