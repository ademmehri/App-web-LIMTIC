package org.projetweb.projetweb.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.projetweb.projetweb.dto.MembreDtos.AxeDetailDto;
import org.projetweb.projetweb.dto.MembreDtos.AxeModificationRequest;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.DomaineImage;
import org.projetweb.projetweb.model.DomaineSousTheme;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DomaineImageRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.DomaineSousThemeRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.site.FichierSiteService;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Page d'un axe enregistrée depuis l'administration (PUT /api/admin/axes/{id}). */
class AxeAdminServiceTest {

    private DomaineRepository domaines;
    private DomaineSousThemeRepository sousThemes;
    private DomaineImageRepository images;
    private ChercheurRepository chercheurs;
    private FichierSiteService fichiers;
    private AxeAdminService service;
    private Domaine axe;

    @BeforeEach
    void init() {
        domaines = mock(DomaineRepository.class);
        sousThemes = mock(DomaineSousThemeRepository.class);
        images = mock(DomaineImageRepository.class);
        chercheurs = mock(ChercheurRepository.class);
        fichiers = mock(FichierSiteService.class);
        MembrePublicService publics = mock(MembrePublicService.class);
        when(publics.axe(anyLong())).thenReturn(mock(AxeDetailDto.class));
        service = new AxeAdminService(domaines, sousThemes, images, chercheurs, fichiers, publics, mock(AuditService.class));

        axe = Domaine.builder().id(3L).nom("Ancien nom").imagePrincipaleUrl("http://h/api/fichiers/ancienne.png").build();
        when(domaines.findById(3L)).thenReturn(Optional.of(axe));
        when(domaines.findByNom(anyString())).thenReturn(Optional.empty());
        when(sousThemes.findByDomaineIdOrderByOrdreAsc(3L)).thenReturn(List.of());
        when(images.findByDomaineIdOrderByOrdreAsc(3L)).thenReturn(List.of());
        when(chercheurs.findByDomainesContaining(axe)).thenReturn(List.of());
        when(fichiers.enregistrer(any(), any(), anyLong(), anyString())).thenReturn("http://h/api/fichiers/nouvelle.png");
    }

    private static AxeModificationRequest requete(String presentation, AxeDetailDto.PhraseForte phrase,
                                                  List<String> membres, List<AxeModificationRequest.SousTheme> themes,
                                                  List<AxeModificationRequest.Image> galerie, boolean supprimerPrincipale) {
        return new AxeModificationRequest("Sécurité des systèmes", "SSI", "Courte description", presentation, phrase,
                List.of("sonia-ben-ali-7"), membres, themes, galerie, supprimerPrincipale, false);
    }

    private static MultipartFile png() {
        return new MockMultipartFile("galerie", "p.png", "image/png", new byte[]{1});
    }

    @Test
    void lesTextesSontEnregistresEtLaPresentationNettoyee() {
        Chercheur sonia = Chercheur.builder().id(7L).build();
        when(chercheurs.findAllById(List.of(7L))).thenReturn(List.of(sonia));

        service.modifier(3L, requete("<p>Texte <strong>fort</strong></p><script>alert(1)</script>",
                new AxeDetailDto.PhraseForte("Protéger les réseaux industriels", List.of("réseaux industriels", "absent")),
                List.of(), List.of(new AxeModificationRequest.SousTheme(null, "Détection d'intrusions", "Desc", List.of("IDS", " ", "IDS"))),
                List.of(), true), null, null, null);

        assertThat(axe.getNom()).isEqualTo("Sécurité des systèmes");
        assertThat(axe.getAcronyme()).isEqualTo("SSI");
        assertThat(axe.getPresentation()).isEqualTo("<p>Texte <strong>fort</strong></p>");
        assertThat(axe.getPhraseForte()).isEqualTo("Protéger les réseaux industriels");
        assertThat(axe.getMotsEnValeur()).isEqualTo("réseaux industriels");
        assertThat(axe.getResponsables()).containsExactly(sonia);
        assertThat(axe.getImagePrincipaleUrl()).isNull();
        verify(fichiers).supprimerApresValidation("http://h/api/fichiers/ancienne.png");

        ArgumentCaptor<DomaineSousTheme> theme = ArgumentCaptor.forClass(DomaineSousTheme.class);
        verify(sousThemes).save(theme.capture());
        assertThat(theme.getValue().getSlug()).isEqualTo("detection-d-intrusions");
        assertThat(theme.getValue().getMotsCles()).isEqualTo("IDS");
        assertThat(theme.getValue().getOrdre()).isEqualTo(1);
    }

    @Test
    void laGalerieGardeMetAJourAjouteEtRetireLesPhotos() {
        DomaineImage gardee = new DomaineImage();
        gardee.setId(10L);
        gardee.setUrl("http://h/api/fichiers/gardee.png");
        DomaineImage retiree = new DomaineImage();
        retiree.setId(11L);
        retiree.setUrl("http://h/api/fichiers/retiree.png");
        when(images.findByDomaineIdOrderByOrdreAsc(3L)).thenReturn(List.of(gardee, retiree));

        service.modifier(3L, requete("", null, List.of(), List.of(), List.of(
                new AxeModificationRequest.Image(null, "Nouvelle", 2025, null, "Équipe au salon"),
                new AxeModificationRequest.Image(10L, "Gardée", null, "Légende", "Banc de test")), false),
                null, null, List.of(png()));

        assertThat(gardee.getOrdre()).isEqualTo(2);
        assertThat(gardee.getLegende()).isEqualTo("Légende");
        ArgumentCaptor<DomaineImage> saved = ArgumentCaptor.forClass(DomaineImage.class);
        verify(images, times(2)).save(saved.capture());
        assertThat(saved.getAllValues().get(0).getUrl()).isEqualTo("http://h/api/fichiers/nouvelle.png");
        assertThat(saved.getAllValues().get(0).getOrdre()).isEqualTo(1);
        verify(images).delete(retiree);
        verify(fichiers).supprimerApresValidation("http://h/api/fichiers/retiree.png");
        verify(fichiers, never()).supprimerApresValidation("http://h/api/fichiers/gardee.png");
    }

    @Test
    void uneNouvellePhotoSansFichierEstRefusee() {
        assertThatThrownBy(() -> service.modifier(3L, requete("", null, List.of(), List.of(),
                List.of(new AxeModificationRequest.Image(null, "T", null, null, "Alt")), false), null, null, null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Galerie");
    }

    @Test
    void unChercheurNeQuittePasSonSeulAxe() {
        Domaine autre = Domaine.builder().id(4L).nom("Autre").build();
        Chercheur seul = Chercheur.builder().id(1L).domaines(new ArrayList<>(List.of(axe))).build();
        Chercheur deux = Chercheur.builder().id(2L).domaines(new ArrayList<>(List.of(axe, autre))).build();
        Chercheur nouveau = Chercheur.builder().id(5L).domaines(new ArrayList<>(List.of(autre))).build();
        when(chercheurs.findByDomainesContaining(axe)).thenReturn(List.of(seul, deux));
        when(chercheurs.findAllById(argThat(ids -> ids != null && ids.iterator().hasNext() && ids.iterator().next().equals(5L))))
                .thenReturn(List.of(nouveau));

        service.modifier(3L, requete("", null, List.of("ali-ben-salah-5"), List.of(), List.of(), false), null, null, null);

        assertThat(seul.getDomaines()).containsExactly(axe);
        assertThat(deux.getDomaines()).containsExactly(autre);
        assertThat(nouveau.getDomaines()).containsExactly(autre, axe);
    }

    @Test
    void unNomDejaPrisParUnAutreAxeEstRefuse() {
        when(domaines.findByNom("Sécurité des systèmes")).thenReturn(Optional.of(Domaine.builder().id(9L).build()));
        assertThatThrownBy(() -> service.modifier(3L, requete("", null, List.of(), List.of(), List.of(), false), null, null, null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("déjà");
    }

    @Test
    void lesIdentifiantsSontTiresDesSlugs() {
        assertThat(AxeAdminService.ids(List.of("sonia-ben-ali-7", "12", "sans-id", "x-7"))).containsExactly(7L, 12L);
    }
}
