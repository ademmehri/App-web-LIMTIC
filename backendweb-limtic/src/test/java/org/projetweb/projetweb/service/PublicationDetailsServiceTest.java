package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationDetailsDto;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationDetailsDto.AuteurDto;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.Publication.TypePublication;
import org.projetweb.projetweb.model.Publication.Visibilite;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.DomaineRepository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Modèle bibliographique (BUG-10) : validation par type, auteurs ordonnés, visibilité. Données fictives. */
class PublicationDetailsServiceTest {

    ChercheurRepository chercheurs = mock(ChercheurRepository.class);
    DoctorantRepository doctorants = mock(DoctorantRepository.class);
    DomaineRepository domaines = mock(DomaineRepository.class);
    PublicationDetailsService service = new PublicationDetailsService(chercheurs, doctorants, domaines);

    Compte deposant = Compte.builder().id(9L).prenom("Amel").nom("Testeur").role(Role.ROLE_MODERATEUR).build();
    Chercheur amel = Chercheur.builder().id(4L).compte(deposant).build();
    Domaine axe = Domaine.builder().id(2L).nom("Imagerie médicale").build();

    PublicationDetailsDto revue() {
        return PublicationDetailsDto.builder().type("REVUE").journal("Journal of Test Imaging").quartile("q1")
                .facteurImpact("3,2").indexation(List.of("Scopus", "Scopus", "Web of Science")).axes(List.of(2L))
                .auteurs(List.of(
                        AuteurDto.builder().interne(true).ref("testeur-amel-4").prenom("Amel").nom("Testeur").build(),
                        AuteurDto.builder().interne(false).prenom("Jean").nom("Externe").etablissement("Univ. fictive").build()))
                .build();
    }

    @Test
    void articleDeRevueComplet() {
        when(chercheurs.findById(4L)).thenReturn(Optional.of(amel));
        when(domaines.findAllById(any())).thenReturn(List.of(axe));
        Publication p = new Publication();

        service.appliquer(p, revue(), deposant);

        assertThat(p.getType()).isEqualTo(TypePublication.REVUE);
        assertThat(p.getRevue()).isEqualTo("Journal of Test Imaging");
        assertThat(p.getQuartile()).isEqualTo("Q1");
        assertThat(p.getFacteurImpact()).isEqualByComparingTo("3.2");
        assertThat(p.getIndexations()).containsExactly("Scopus", "Web of Science");
        assertThat(p.getAxes()).containsExactly(axe);
        assertThat(p.getAuteurs()).extracting(AuteurPublication::nomComplet).containsExactly("Amel Testeur", "Jean Externe");
        assertThat(p.getAuteurs().get(0).getChercheur()).isSameAs(amel);
        assertThat(p.getAuteurs().get(1).getOrdre()).isEqualTo(1);
        assertThat(PublicationDetailsService.indexationTexte(p)).isEqualTo("Scopus, Web of Science · Q1");
        assertThat(PublicationDetailsService.venue(p)).isEqualTo("Journal of Test Imaging");

        PublicationDetailsDto relu = service.details(p);
        assertThat(relu.getJournal()).isEqualTo("Journal of Test Imaging");
        assertThat(relu.getAuteurs().get(0).getRef()).isEqualTo("testeur-amel-4");
        assertThat(relu.getAuteurs().get(0).getChercheurId()).isEqualTo(4L);
        assertThat(relu.getAxes()).containsExactly(2L);
        assertThat(relu.getVisibilite()).isEqualTo("PUBLIC");
    }

    @Test
    void champsObligatoiresSelonLeType() {
        Publication p = new Publication();
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().build(), deposant))
                .hasMessageContaining("type");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("REVUE").build(), deposant))
                .hasMessageContaining("revue");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("CONFERENCE_NATIONALE").build(), deposant))
                .hasMessageContaining("conférence");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("CHAPITRE").ouvrage("Livre").build(), deposant))
                .hasMessageContaining("éditeur");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("RAPPORT_TECHNIQUE").build(), deposant))
                .hasMessageContaining("institution");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("CONFERENCE_INTERNATIONALE")
                .conference("Conf").dateDebut("2026-05-10").dateFin("2026-05-01").build(), deposant))
                .hasMessageContaining("précède");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("REVUE").journal("J")
                .quartile("Q5").build(), deposant)).hasMessageContaining("Quartile");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("REVUE").journal("J")
                .issn("12345").build(), deposant)).hasMessageContaining("ISSN");
        assertThatThrownBy(() -> service.appliquer(p, PublicationDetailsDto.builder().type("INCONNU").build(), deposant))
                .hasMessageContaining("inconnu");
    }

    @Test
    void sansAuteurLeDeposantEstAuteurUnique_etUnAuteurInterneEstExige() {
        when(chercheurs.findByCompteId(9L)).thenReturn(Optional.of(amel));
        Publication p = new Publication();
        service.appliquer(p, PublicationDetailsDto.builder().type("RAPPORT_TECHNIQUE").institution("LIMTIC").build(), deposant);
        assertThat(p.getAuteurs()).hasSize(1);
        assertThat(p.getAuteurs().get(0).getChercheur()).isSameAs(amel);

        assertThatThrownBy(() -> service.appliquer(new Publication(), PublicationDetailsDto.builder().type("RAPPORT_TECHNIQUE")
                .institution("LIMTIC").auteurs(List.of(AuteurDto.builder().prenom("Jean").nom("Externe").build())).build(), deposant))
                .hasMessageContaining("membre du LIMTIC");
    }

    @Test
    void axeInconnuRefuse() {
        when(domaines.findAllById(any())).thenReturn(List.of());
        assertThatThrownBy(() -> service.appliquer(new Publication(), PublicationDetailsDto.builder().type("OUVRAGE")
                .editeur("Éditions fictives").axes(List.of(99L)).build(), deposant)).hasMessageContaining("Axe");
    }

    @Test
    void slugIdentiqueAuFront() {
        assertThat(PublicationDetailsService.slug("Testeur", "Amél", 12L)).isEqualTo("testeur-amel-12");
        assertThat(PublicationDetailsService.idDuSlug("testeur-amel-12")).isEqualTo(12L);
        assertThat(PublicationDetailsService.idDuSlug("sans-identifiant")).isNull();
    }

    @Test
    void visibiliteDeLaFicheEtDuPdf() {
        Compte visiteur = Compte.builder().id(50L).role(Role.ROLE_UTILISATEUR).build();
        Compte membre = Compte.builder().id(51L).role(Role.ROLE_MODERATEUR).build();
        Compte admin = Compte.builder().id(1L).role(Role.ROLE_ADMIN).build();
        Publication p = Publication.builder().id(3L).titre("T").compte(deposant).statut(StatutPublication.EN_ATTENTE)
                .cheminFichierPdf("x.pdf").build();

        // Non validée : auteurs et administration seulement
        assertThat(PublicationService.visible(p, null)).isFalse();
        assertThat(PublicationService.visible(p, membre)).isFalse();
        assertThat(PublicationService.visible(p, deposant)).isTrue();
        assertThat(PublicationService.visible(p, admin)).isTrue();

        p.setStatut(StatutPublication.PUBLIEE);
        p.setVisibilite(Visibilite.RESUME);
        assertThat(PublicationService.visible(p, null)).isTrue();
        assertThat(PublicationService.pdfAccessible(p, null)).isFalse();
        assertThat(PublicationService.pdfAccessible(p, visiteur)).as("un visiteur inscrit n'est pas membre").isFalse();
        assertThat(PublicationService.pdfAccessible(p, membre)).isTrue();

        p.setVisibilite(Visibilite.INTERNE);
        assertThat(PublicationService.visible(p, visiteur)).isFalse();
        assertThat(PublicationService.visible(p, membre)).isTrue();

        p.setVisibilite(Visibilite.PRIVE);
        assertThat(PublicationService.visible(p, membre)).isFalse();
        assertThat(PublicationService.pdfAccessible(p, deposant)).isTrue();

        p.setVisibilite(Visibilite.PUBLIC);
        assertThat(PublicationService.pdfAccessible(p, null)).isTrue();
    }

    @Test
    void filtresDesListesPubliques() {
        Publication p = Publication.builder().titre("Segmentation IRM").anneePublication(2026).type(TypePublication.CONFERENCE_NATIONALE)
                .conference("Colloque fictif").indexations(List.of("Scopus")).axes(new java.util.LinkedHashSet<>(Set.of(axe))).build();
        assertThat(new PublicationService.FiltrePublications("CONFERENCE", null, null, null, null, null, null).accepte(p)).isTrue();
        assertThat(new PublicationService.FiltrePublications("REVUE", null, null, null, null, null, null).accepte(p)).isFalse();
        assertThat(new PublicationService.FiltrePublications(null, 2026, null, null, 2L, "scopus", "colloque").accepte(p)).isTrue();
        assertThat(new PublicationService.FiltrePublications(null, null, 2027, null, null, null, null).accepte(p)).isFalse();
    }
}
