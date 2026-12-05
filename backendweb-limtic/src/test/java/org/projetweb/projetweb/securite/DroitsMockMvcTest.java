package org.projetweb.projetweb.securite;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.AuthController;
import org.projetweb.projetweb.controller.CompteController;
import org.projetweb.projetweb.controller.ModeratorController.ModeratorEventController;
import org.projetweb.projetweb.controller.ModeratorController.ModeratorHomeController;
import org.projetweb.projetweb.controller.ModeratorController.ModeratorNewsController;
import org.projetweb.projetweb.controller.ModeratorController.ModeratorProjectController;
import org.projetweb.projetweb.controller.PublicationController;
import org.projetweb.projetweb.dto.AuthDtoss.CompteDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.AuthService;
import org.projetweb.projetweb.service.CompteAdminService;
import org.projetweb.projetweb.service.ModeratorService.EventService;
import org.projetweb.projetweb.service.ModeratorService.HomeContentService;
import org.projetweb.projetweb.service.ModeratorService.NewsService;
import org.projetweb.projetweb.service.ModeratorService.ProjectService;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.projetweb.projetweb.service.PublicationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Droits d'accès (phase 1) pour les profils visiteur, utilisateur, chercheur (propriétaire ou non),
 * administrateur et directeur. Les services métier sont simulés ; SecurityConfig, la hiérarchie
 * des rôles, les @PreAuthorize et le contrôle de propriété sont réels.
 */
@WebMvcTest(controllers = {
        AuthController.class, CompteController.class, ModeratorNewsController.class,
        ModeratorProjectController.class, ModeratorHomeController.class, ModeratorEventController.class,
        PublicationController.class})
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class, ProprieteContenuService.class})
class DroitsMockMvcTest {

    static final long ID_CHERCHEUR = 10L;

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean AuthService authService;
    @MockBean org.projetweb.projetweb.service.IaService iaService;
    @MockBean org.projetweb.projetweb.service.ModeratorService.CaptchaService captchaService;
    @MockBean CompteAdminService compteAdminService;
    @MockBean CompteRepository compteRepository;
    @MockBean NewsService newsService;
    @MockBean ProjectService projectService;
    @MockBean EventService eventService;
    @MockBean HomeContentService homeContentService;
    @MockBean PublicationService publicationService;
    @MockBean NewsRepository newsRepository;
    @MockBean ProjectRepository projectRepository;
    @MockBean EventRepository eventRepository;
    @MockBean PublicationRepository publicationRepository;
    @MockBean org.projetweb.projetweb.repository.ChercheurRepository chercheurRepository;

    static final Map<String, Compte> PROFILS = Map.of(
            "utilisateur", compte(1L, Role.ROLE_UTILISATEUR),
            "chercheur", compte(ID_CHERCHEUR, Role.ROLE_MODERATEUR),
            "autreChercheur", compte(11L, Role.ROLE_MODERATEUR),
            "admin", compte(2L, Role.ROLE_ADMIN),
            "directeur", compte(3L, Role.ROLE_DIRECTEUR));

    static Compte compte(Long id, Role role) {
        return Compte.builder().id(id).nom("Nom" + id).prenom("Prenom").email("c" + id + "@limtic.tn")
                .motDePasse("hash-factice").role(role).actif(true).build();
    }

    static RequestPostProcessor en(String profil) {
        if ("visiteur".equals(profil)) return r -> r;
        return user(PROFILS.get(profil));
    }

    @BeforeEach
    void contenusDuChercheur() {
        Compte auteur = PROFILS.get("chercheur");

        News news = new News();
        news.setAuthor(auteur);
        when(newsRepository.findById(1L)).thenReturn(Optional.of(news));

        Project projet = new Project();
        projet.setAuteurId(ID_CHERCHEUR);
        when(projectRepository.findById(1L)).thenReturn(Optional.of(projet));

        Event event = new Event();
        event.setTitle("Séminaire");
        event.setAuthor(auteur);
        when(eventRepository.findById(1L)).thenReturn(Optional.of(event));
        when(eventService.update(eq(1L), any())).thenReturn(event);
        when(eventService.create(any(), any())).thenReturn(event);

        when(publicationRepository.findById(1L)).thenReturn(Optional.of(
                Publication.builder().id(1L).titre("T").anneePublication(2025).compte(auteur).build()));

        when(compteAdminService.creer(any())).thenReturn(dto(20L, "ROLE_ADMIN"));
        when(compteAdminService.modifier(anyLong(), any(), any())).thenReturn(dto(5L, "ROLE_MODERATEUR"));
    }

    static CompteDto dto(Long id, String role) {
        return new CompteDto(id, "Haddad", "Leïla", "l.haddad@isi.utm.tn", role, true, LocalDateTime.now());
    }

    private void verifier(MockHttpServletRequestBuilder requete, String profil, int attendu) throws Exception {
        mvc.perform(requete.with(en(profil))).andExpect(status().is(attendu));
    }

    // ─── 1. /api/auth/inscriptionAdmin : directeur seulement ─────────────────

    @ParameterizedTest(name = "inscriptionAdmin en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,403", "directeur,201"})
    void inscriptionAdmin(String profil, int attendu) throws Exception {
        verifier(post("/api/auth/inscriptionAdmin").contentType(MediaType.APPLICATION_JSON).content("""
                {"nom":"Riahi","prenom":"Salma","email":"s.riahi@isi.utm.tn","motDePasse":"motdepasse-solide","role":"ROLE_ADMIN"}
                """), profil, attendu);
    }

    @Test
    void inscriptionAdminNeRenvoieNiJetonNiMotDePasse() throws Exception {
        mvc.perform(post("/api/auth/inscriptionAdmin").with(en("directeur"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"nom":"Riahi","prenom":"Salma","email":"s.riahi@isi.utm.tn","motDePasse":"motdepasse-solide"}
                        """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").doesNotExist())
                .andExpect(jsonPath("$.motDePasse").doesNotExist())
                .andExpect(jsonPath("$.role").value("ROLE_ADMIN"));
    }

    // ─── 5. PUT /api/admin/comptes/{id} ──────────────────────────────────────

    @ParameterizedTest(name = "PUT compte en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void modifierCompte(String profil, int attendu) throws Exception {
        verifier(put("/api/admin/comptes/5").contentType(MediaType.APPLICATION_JSON).content("""
                {"nom":"Haddad","prenom":"Leïla","email":"l.haddad@isi.utm.tn"}
                """), profil, attendu);
    }

    @Test
    void modifierCompteValideLeCorps() throws Exception {
        mvc.perform(put("/api/admin/comptes/5").with(en("admin")).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                        {"nom":"","prenom":"Leïla","email":"pas-un-email"}
                        """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erreurs.email").exists())
                .andExpect(jsonPath("$.erreurs.nom").exists());
        verify(compteAdminService, never()).modifier(anyLong(), any(), any());
    }

    @Test
    void listeDesComptesSansMotDePasse() throws Exception {
        when(compteAdminService.lister()).thenReturn(java.util.List.of(dto(4L, "ROLE_MODERATEUR")));
        mvc.perform(get("/api/admin/comptes").with(en("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].actif").value(true))
                .andExpect(jsonPath("$[0].motDePasse").doesNotExist())
                .andExpect(jsonPath("$[0].password").doesNotExist());
    }

    // ─── 6. Actualités et projets : admin et directeur autorisés ─────────────

    @ParameterizedTest(name = "POST actualité en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,201", "admin,201", "directeur,201"})
    void creerActualite(String profil, int attendu) throws Exception {
        verifier(post("/api/moderateur/news").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"Prix","content":"…","type":"ACTUALITY","published":true}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "POST projet en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,201", "admin,201", "directeur,201"})
    void creerProjet(String profil, int attendu) throws Exception {
        verifier(post("/api/moderateur/projects").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"SAPHIRA"}
                """), profil, attendu);
    }

    // ─── 7. Contenu de la page d'accueil : admin et directeur ────────────────

    @ParameterizedTest(name = "POST accueil en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void ecrireAccueil(String profil, int attendu) throws Exception {
        verifier(post("/api/moderateur/home/content").contentType(MediaType.APPLICATION_JSON).content("""
                {"sectionKey":"about","sectionTitle":"À propos","content":"…","displayOrder":1,"active":true}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "DELETE accueil en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void supprimerAccueil(String profil, int attendu) throws Exception {
        verifier(delete("/api/moderateur/home/content/1"), profil, attendu);
    }

    // ─── 8. Contrôle de propriété ────────────────────────────────────────────

    @ParameterizedTest(name = "PUT actualité en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void modifierActualite(String profil, int attendu) throws Exception {
        verifier(put("/api/moderateur/news/1").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"Prix","content":"…","type":"ACTUALITY","published":true}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "DELETE actualité en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void supprimerActualite(String profil, int attendu) throws Exception {
        verifier(delete("/api/moderateur/news/1"), profil, attendu);
    }

    @ParameterizedTest(name = "PUT projet en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void modifierProjet(String profil, int attendu) throws Exception {
        verifier(put("/api/moderateur/projects/1").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"SAPHIRA"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "DELETE projet en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void supprimerProjet(String profil, int attendu) throws Exception {
        verifier(delete("/api/moderateur/projects/1"), profil, attendu);
    }

    @ParameterizedTest(name = "POST image d'une actualité en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void imageActualite(String profil, int attendu) throws Exception {
        verifier(multipart("/api/moderateur/news/1/image").file(new org.springframework.mock.web.MockMultipartFile(
                "image", "couverture.png", "image/png", new byte[]{1, 2, 3})), profil, attendu);
    }

    @ParameterizedTest(name = "POST valider un projet en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void validerProjet(String profil, int attendu) throws Exception {
        verifier(post("/api/moderateur/projects/1/valider"), profil, attendu);
    }

    @ParameterizedTest(name = "POST rejeter un projet en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void rejeterProjet(String profil, int attendu) throws Exception {
        verifier(post("/api/moderateur/projects/1/rejeter").contentType(MediaType.APPLICATION_JSON).content("""
                {"motif":"Budget à préciser"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "GET projets de l'espace membres en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "admin,200", "directeur,200"})
    void projetsEspaceMembres(String profil, int attendu) throws Exception {
        verifier(get("/api/moderateur/projects/gestion"), profil, attendu);
    }

    @ParameterizedTest(name = "PUT événement en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void modifierEvenement(String profil, int attendu) throws Exception {
        verifier(put("/api/moderateur/events/1").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"Séminaire","type":"SEMINAIRE","startDate":"2026-12-01T09:00:00",
                 "endDate":"2026-12-01T12:00:00","location":"ISI"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "DELETE événement en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void supprimerEvenement(String profil, int attendu) throws Exception {
        verifier(delete("/api/moderateur/events/1"), profil, attendu);
    }

    @ParameterizedTest(name = "POST événement en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,201", "admin,201", "directeur,201"})
    void creerEvenement(String profil, int attendu) throws Exception {
        verifier(post("/api/moderateur/events").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"Séminaire","type":"SEMINAIRE","startDate":"2026-12-01T09:00:00",
                 "endDate":"2026-12-01T12:00:00","location":"ISI"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "PUT publication en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void modifierPublication(String profil, int attendu) throws Exception {
        verifier(multipart(HttpMethod.PUT, "/api/publications/1")
                .param("titre", "Segmentation").param("anneePublication", "2025"), profil, attendu);
    }

    @ParameterizedTest(name = "DELETE publication en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,200", "autreChercheur,403", "admin,200", "directeur,200"})
    void supprimerPublication(String profil, int attendu) throws Exception {
        verifier(delete("/api/publications/1"), profil, attendu);
    }

    @Test
    void refusDePropriete403EnJson() throws Exception {
        mvc.perform(delete("/api/moderateur/news/1").with(en("autreChercheur")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCES_REFUSE"))
                .andExpect(jsonPath("$.message").value("Vous ne pouvez modifier ou supprimer que vos propres actualités."));
        verify(newsService, never()).delete(anyLong());
    }

    @Test
    void contenuSansAuteurReserveAuStaff() throws Exception {
        when(projectRepository.findById(2L)).thenReturn(Optional.of(new Project()));
        mvc.perform(delete("/api/moderateur/projects/2").with(en("chercheur"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/moderateur/projects/2").with(en("admin"))).andExpect(status().isOk());
    }

    @Test
    void membreDeLEquipeModifieLeProjetMaisNeLeSupprimePas() throws Exception {
        Project p = new Project();
        p.setAuteurId(ID_CHERCHEUR);
        p.getMembres().add(new org.projetweb.projetweb.model.ModeratorModel.ProjetMembre("CHERCHEUR", 70L, "Bilel", "Essai", null));
        when(projectRepository.findById(5L)).thenReturn(Optional.of(p));
        when(chercheurRepository.findByCompteId(11L)).thenReturn(Optional.of(
                org.projetweb.projetweb.model.Chercheur.builder().id(70L).build()));
        mvc.perform(put("/api/moderateur/projects/5").with(en("autreChercheur"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"SAPHIRA\"}")).andExpect(status().isOk());
        mvc.perform(delete("/api/moderateur/projects/5").with(en("autreChercheur"))).andExpect(status().isForbidden());
        // Coordinateur : modification et suppression
        p.setCoordinateurId(70L);
        mvc.perform(delete("/api/moderateur/projects/5").with(en("autreChercheur"))).andExpect(status().isOk());
    }

    // ─── Mot de passe provisoire : la session ne sert qu'à le changer (BUG-13) ───

    @Test
    void motDePasseProvisoireAChangerAvantToutAccesProtege() throws Exception {
        Compte provisoire = compte(30L, Role.ROLE_ADMIN);
        provisoire.setMotDePasseProvisoire(true);
        mvc.perform(get("/api/admin/comptes").with(user(provisoire)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MOT_DE_PASSE_PROVISOIRE"));
        mvc.perform(post("/api/moderateur/projects").with(user(provisoire))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"SAPHIRA\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MOT_DE_PASSE_PROVISOIRE"));
        // Changement du mot de passe et pages publiques : autorisés
        mvc.perform(put("/api/compte/moi/mot-de-passe").with(user(provisoire)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"ancienMotDePasse\":\"Provisoire-1\",\"nouveauMotDePasse\":\"Definitif-2026\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/publications").with(user(provisoire))).andExpect(status().isOk());
        // Une fois changé, l'accès est normal
        provisoire.setMotDePasseProvisoire(false);
        mvc.perform(get("/api/admin/comptes").with(user(provisoire))).andExpect(status().isOk());
    }

    @Test
    void projetCreeAvecSonAuteur() throws Exception {
        mvc.perform(post("/api/moderateur/projects").with(en("chercheur"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"SAPHIRA\"}"))
                .andExpect(status().isCreated());
        verify(projectService).create(any(), eq(PROFILS.get("chercheur")));
    }

    // ─── Lecture publique : l'auteur d'une actualité n'expose pas son hash ───

    @Test
    void actualitesPubliquesSansHashDeLAuteur() throws Exception {
        News news = new News();
        news.setTitle("Prix");
        news.setAuthor(PROFILS.get("chercheur"));
        when(newsService.visiblesPar(any(), any())).thenReturn(java.util.List.of(news));
        mvc.perform(get("/api/moderateur/news"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].author.email").doesNotExist())
                .andExpect(jsonPath("$[0].author.motDePasse").doesNotExist())
                .andExpect(jsonPath("$[0].author.password").doesNotExist());
    }
}
