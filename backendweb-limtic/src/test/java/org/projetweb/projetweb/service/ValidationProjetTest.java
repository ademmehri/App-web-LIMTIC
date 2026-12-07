package org.projetweb.projetweb.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.ModeratorModel.ProjetMembre;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.ModeratorService.ProjectService;
import org.projetweb.projetweb.service.audit.AuditService;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Projets créés par les chercheurs : validation par l'administration avant publication. */
class ValidationProjetTest {

    static final Compte ADMIN = compte(1L, Role.ROLE_ADMIN);
    static final Compte CHERCHEUR = compte(10L, Role.ROLE_MODERATEUR);
    static final Compte AUTRE = compte(11L, Role.ROLE_MODERATEUR);

    ProjectRepository repo;
    ChercheurRepository chercheurs;
    ProjectService service;
    ProprieteContenuService propriete;

    @BeforeEach
    void init() {
        repo = mock(ProjectRepository.class);
        chercheurs = mock(ChercheurRepository.class);
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        service = new ProjectService(repo, mock(AuditService.class), chercheurs, mock(DoctorantRepository.class));
        propriete = new ProprieteContenuService(mock(PublicationRepository.class), mock(NewsRepository.class), repo,
                mock(EventRepository.class), chercheurs);
    }

    @Test
    void unProjetCreeParUnChercheurAttendLaValidationEtNEstPasMisEnAvant() {
        Project p = service.create(dto(true), CHERCHEUR);
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
        assertThat(p.isFeatured()).isFalse();
        assertThat(p.estPublie()).isFalse();
    }

    @Test
    void unProjetCreeParLAdministrationEstPublieTouteDeSuite() {
        Project p = service.create(dto(true), ADMIN);
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.VALIDE);
        assertThat(p.isFeatured()).isTrue();
    }

    @Test
    void validationPuisModificationParLeChercheurRepasseEnAttente() {
        Project p = projet(5L, StatutValidation.SOUMIS, CHERCHEUR.getId());
        p.setFeatured(true);
        when(repo.findById(5L)).thenReturn(Optional.of(p));

        assertThat(service.valider(5L).getStatutValidation()).isEqualTo(StatutValidation.VALIDE);
        assertThatThrownBy(() -> service.valider(5L)).isInstanceOf(IllegalArgumentException.class);

        service.update(5L, dto(false), CHERCHEUR);
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
        assertThat(p.isFeatured()).as("la mise en avant reste celle de l'administration").isTrue();
    }

    @Test
    void rejetAvecMotifPuisNouvelleSoumission() {
        Project p = projet(6L, StatutValidation.SOUMIS, CHERCHEUR.getId());
        when(repo.findById(6L)).thenReturn(Optional.of(p));

        assertThatThrownBy(() -> service.rejeter(6L, " ")).isInstanceOf(IllegalArgumentException.class);
        service.rejeter(6L, "  Budget à préciser ");
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.BROUILLON);
        assertThat(p.getMotifRejet()).isEqualTo("Budget à préciser");
        assertThatThrownBy(() -> service.rejeter(6L, "encore")).isInstanceOf(IllegalArgumentException.class);

        service.update(6L, dto(false), CHERCHEUR);
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
        assertThat(p.getMotifRejet()).isNull();
    }

    @Test
    void leSiteNeMontreQueLesProjetsPubliesEtLesProjetsAnterieurs() {
        when(repo.findAll()).thenReturn(List.of(projet(1L, null, null), projet(2L, StatutValidation.VALIDE, 10L),
                projet(3L, StatutValidation.SOUMIS, 10L), projet(4L, StatutValidation.BROUILLON, 10L)));
        assertThat(service.findAll()).extracting(Project::getId).containsExactly(1L, 2L);
        assertThat(service.findAllGestion()).hasSize(4);
    }

    @Test
    void unProjetEnAttenteNEstVisibleQueDeCeuxQuiPeuventLeModifier() {
        Chercheur fiche = new Chercheur();
        fiche.setId(30L);
        when(chercheurs.findByCompteId(AUTRE.getId())).thenReturn(Optional.of(fiche));
        Project publie = projet(1L, StatutValidation.VALIDE, ADMIN.getId());
        Project duChercheur = projet(2L, StatutValidation.SOUMIS, CHERCHEUR.getId());
        Project ouAutreParticipe = projet(3L, StatutValidation.SOUMIS, CHERCHEUR.getId());
        ouAutreParticipe.getMembres().add(new ProjetMembre("CHERCHEUR", 30L, "A", "B", null));
        List<Project> tous = List.of(publie, duChercheur, ouAutreParticipe);

        assertThat(propriete.projetsVisibles(tous, CHERCHEUR)).extracting(Project::getId).containsExactly(1L, 2L, 3L);
        assertThat(publie.getModifiable()).isFalse();
        assertThat(duChercheur.getModifiable()).isTrue();

        assertThat(propriete.projetsVisibles(tous, AUTRE)).extracting(Project::getId).containsExactly(1L, 3L);
        assertThat(ouAutreParticipe.getModifiable()).isTrue();

        assertThat(propriete.projetsVisibles(tous, ADMIN)).hasSize(3).allMatch(Project::getModifiable);
    }

    @Test
    void lImageEnvoyeeEstEnregistreeEtConserveeAuxEnregistrementsSuivants() {
        var fichiers = mock(org.projetweb.projetweb.service.site.FichierSiteService.class);
        when(fichiers.enregistrer(any(), any(), org.mockito.ArgumentMatchers.anyLong(), any()))
                .thenReturn("http://localhost:8080/api/fichiers/abc.png");
        ProjectService avecFichiers = new ProjectService(repo, mock(AuditService.class), chercheurs, mock(DoctorantRepository.class), fichiers);
        Project p = projet(5L, StatutValidation.VALIDE, 1L);
        p.setImageUrl("blob:http://localhost:4200/perdu");
        when(repo.findById(5L)).thenReturn(Optional.of(p));

        avecFichiers.enregistrerImage(5L, new org.springframework.mock.web.MockMultipartFile("image", "p.png", "image/png", new byte[]{1}));
        assertThat(p.getImageUrl()).isEqualTo("http://localhost:8080/api/fichiers/abc.png");

        avecFichiers.update(5L, dto(false), ADMIN); // imageUrl null : image inchangée
        assertThat(p.getImageUrl()).isEqualTo("http://localhost:8080/api/fichiers/abc.png");

        ProjectDto retiree = dto(false);
        retiree.setImageUrl("");
        avecFichiers.update(5L, retiree, ADMIN); // chaîne vide : image retirée
        assertThat(p.getImageUrl()).isNull();
    }

    private static ProjectDto dto(boolean featured) {
        ProjectDto d = new ProjectDto();
        d.setTitle("SAPHIRA");
        d.setFeatured(featured);
        return d;
    }

    private static Project projet(Long id, StatutValidation statut, Long auteur) {
        Project p = new Project();
        p.setId(id);
        p.setTitle("Projet " + id);
        p.setStatutValidation(statut);
        p.setAuteurId(auteur);
        return p;
    }

    private static Compte compte(Long id, Role role) {
        return Compte.builder().id(id).nom("Nom" + id).prenom("Prénom").email("c" + id + "@limtic.tn").role(role).actif(true).build();
    }
}
