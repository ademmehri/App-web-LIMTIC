package org.projetweb.projetweb.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.service.ModeratorService.NewsService;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.site.FichierSiteService;
import org.springframework.mock.web.MockMultipartFile;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Image de couverture des actualités : envoi du fichier, conservation, retrait. */
class ImageActualiteTest {

    static final Compte ADMIN = Compte.builder().id(1L).nom("Admin").prenom("A").email("a@limtic.tn").role(Role.ROLE_ADMIN).actif(true).build();
    static final String ANCIENNE = "http://localhost:8080/api/fichiers/ancienne.png";
    static final String NOUVELLE = "http://localhost:8080/api/fichiers/nouvelle.webp";

    NewsRepository repo;
    FichierSiteService fichiers;
    NewsService service;

    @BeforeEach
    void init() {
        repo = mock(NewsRepository.class);
        fichiers = mock(FichierSiteService.class);
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        when(fichiers.verifierUrl(any(), anyString())).thenAnswer(i -> i.getArgument(0));
        service = new NewsService(repo, mock(AuditService.class), fichiers);
    }

    @Test
    void creationAvecImageDejaEnvoyeeEtTexteAlternatif() {
        News n = service.create(dto(ANCIENNE, "  Salle de conférence "), ADMIN);
        assertThat(n.getImageUrl()).isEqualTo(ANCIENNE);
        assertThat(n.getImageAlt()).isEqualTo("Salle de conférence");
    }

    @Test
    void nouvelleImageRemplaceLAncienne() {
        News n = existante();
        when(fichiers.enregistrer(any(), any(), anyLong(), eq("Image"))).thenReturn(NOUVELLE);

        service.enregistrerImage(5L, new MockMultipartFile("image", "c.webp", "image/webp", new byte[]{1}));

        assertThat(n.getImageUrl()).isEqualTo(NOUVELLE);
        assertThat(n.getImageAlt()).as("le texte alternatif est conservé").isEqualTo("Ancien texte");
        verify(fichiers).supprimerApresValidation(ANCIENNE);
        verify(fichiers).supprimerSiAnnulation(NOUVELLE);
    }

    @Test
    void modificationSansImageLaRetireEtSupprimeLeFichier() {
        News n = existante();
        service.update(5L, dto(null, "ignoré"), ADMIN);
        assertThat(n.getImageUrl()).isNull();
        assertThat(n.getImageAlt()).isNull();
        verify(fichiers).supprimerApresValidation(ANCIENNE);
    }

    @Test
    void modificationQuiGardeLImageNeSupprimeRien() {
        News n = existante();
        service.update(5L, dto(ANCIENNE, "Nouveau texte"), ADMIN);
        assertThat(n.getImageUrl()).isEqualTo(ANCIENNE);
        assertThat(n.getImageAlt()).isEqualTo("Nouveau texte");
        verify(fichiers, never()).supprimerApresValidation(anyString());
    }

    @Test
    void texteAlternatifTropLongRefuse() {
        assertThatThrownBy(() -> service.create(dto(ANCIENNE, "x".repeat(201)), ADMIN)).isInstanceOf(IllegalArgumentException.class);
    }

    private News existante() {
        News n = new News();
        n.setId(5L);
        n.setTitle("Séminaire");
        n.setType(News.NewsType.ACTUALITY);
        n.setImageUrl(ANCIENNE);
        n.setImageAlt("Ancien texte");
        when(repo.findById(5L)).thenReturn(Optional.of(n));
        return n;
    }

    private static NewsDto dto(String imageUrl, String alt) {
        NewsDto d = new NewsDto();
        d.setTitle("Séminaire");
        d.setContent("<p>Texte</p>");
        d.setType("ACTUALITY");
        d.setPublished(true);
        d.setImageUrl(imageUrl);
        d.setImageAlt(alt);
        return d;
    }
}
