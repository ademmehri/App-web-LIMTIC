package org.projetweb.projetweb.securite;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.projetweb.projetweb.controller.site.*;
import org.projetweb.projetweb.dto.SiteDtos.DirectionDtos;
import org.projetweb.projetweb.dto.SiteDtos.LaboratoireDtos.Presentation;
import org.projetweb.projetweb.dto.SiteDtos.PageLegaleDtos;
import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos;
import org.projetweb.projetweb.dto.SiteDtos.StatistiquesPubliquesDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.site.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Droits d'accès de la phase 2 (paramètres, laboratoire, pages légales, direction, chiffres) pour
 * les profils visiteur, utilisateur, chercheur, administrateur et directeur. Services simulés ;
 * SecurityConfig, hiérarchie des rôles et @PreAuthorize réels.
 */
@WebMvcTest(controllers = {
        StatistiquesPubliquesController.class, ParametresController.class, LaboratoireController.class,
        PagesLegalesController.class, FichiersSiteController.class})
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class})
class DroitsPhase2MockMvcTest {

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean StatistiquesPubliquesService statistiques;
    @MockBean ParametresService parametres;
    @MockBean LaboratoireService laboratoire;
    @MockBean DirectionService direction;
    @MockBean PageLegaleService pagesLegales;
    @MockBean FichierSiteService fichiers;

    static final Map<String, Compte> PROFILS = Map.of(
            "utilisateur", compte(1L, Role.ROLE_UTILISATEUR),
            "chercheur", compte(10L, Role.ROLE_MODERATEUR),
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

    static final PageLegaleDtos.Page PAGE = new PageLegaleDtos.Page("confidentialite", "Politique de confidentialité",
            "", List.of(), "", "BROUILLON", null, List.of());

    @BeforeEach
    void reponses() {
        when(statistiques.calculer()).thenReturn(new StatistiquesPubliquesDto(41L, 37L, 214L, 8L, null, 4L, null));
        when(parametres.contact()).thenReturn(ParametresDtos.Contact.vide());
        when(parametres.modifierContact(any(), any())).thenReturn(ParametresDtos.Contact.vide());
        when(parametres.envoyerFichier(anyString(), any(), any())).thenReturn("http://localhost:8080/api/fichiers/x.png");
        when(laboratoire.publique()).thenReturn(Presentation.vide());
        when(laboratoire.admin()).thenReturn(Presentation.vide());
        when(laboratoire.enregistrer(any(), any(), any())).thenReturn(Presentation.vide());
        when(pagesLegales.publique(anyString())).thenReturn(new PageLegaleDtos.Bundle(PAGE, PageLegaleDtos.Complements.vides()));
        when(pagesLegales.admin(anyString())).thenReturn(new PageLegaleDtos.Bundle(PAGE, PageLegaleDtos.Complements.vides()));
        when(pagesLegales.enregistrer(anyString(), any(), any())).thenReturn(PAGE);
        when(pagesLegales.modifierComplements(any(), any())).thenReturn(PageLegaleDtos.Complements.vides());
        when(fichiers.lire(anyString())).thenReturn(java.util.Optional.empty());
    }

    private void verifier(MockHttpServletRequestBuilder requete, String profil, int attendu) throws Exception {
        mvc.perform(requete.with(en(profil))).andExpect(status().is(attendu));
    }

    // ─── Lecture publique ─────────────────────────────────────────────────────

    @ParameterizedTest(name = "GET {0} en visiteur → 200")
    @ValueSource(strings = {"/api/public/stats", "/api/parametres", "/api/parametres/contact",
            "/api/laboratoire/presentation", "/api/laboratoire/directeur", "/api/pages-legales/confidentialite"})
    void lecturesPubliques(String url) throws Exception {
        verifier(get(url), "visiteur", 200);
    }

    @Test
    void fichierInconnu404() throws Exception {
        verifier(get("/api/fichiers/0123456789abcdef0123456789abcdef.png"), "visiteur", 404);
    }

    @Test
    void statsNullQuandInconnu() throws Exception {
        mvc.perform(get("/api/public/stats"))
                .andExpect(jsonPath("$.chercheurs").value(41))
                .andExpect(jsonPath("$.publications").value(214))
                .andExpect(jsonPath("$.thesesSoutenues").doesNotExist())
                .andExpect(jsonPath("$.paysPartenaires").doesNotExist());
    }

    /** Les routes publiques sont en lecture seule : un visiteur ne peut rien écrire. */
    @ParameterizedTest(name = "{0} {1} en visiteur → 401")
    @CsvSource({"PUT,/api/parametres/contact", "POST,/api/parametres", "PUT,/api/laboratoire/presentation",
            "PUT,/api/pages-legales/confidentialite", "DELETE,/api/fichiers/0123456789abcdef0123456789abcdef.png"})
    void ecrituresPubliquesRefusees(String methode, String url) throws Exception {
        verifier(request(HttpMethod.valueOf(methode), url).contentType(MediaType.APPLICATION_JSON).content("{}"),
                "visiteur", 401);
    }

    // ─── Paramètres : administrateur et directeur ─────────────────────────────

    @ParameterizedTest(name = "PUT contact en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void modifierContact(String profil, int attendu) throws Exception {
        verifier(put("/api/admin/parametres/contact").contentType(MediaType.APPLICATION_JSON).content("""
                {"email":"limtic@isi.utm.tn","telephone":"+216 71 000 000","reseaux":{"linkedin":"https://www.linkedin.com/company/limtic"}}
                """), profil, attendu);
    }

    @Test
    void contactValideLeCorps() throws Exception {
        mvc.perform(put("/api/admin/parametres/contact").with(en("admin")).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                        {"email":"pas-un-email","reseaux":{"facebook":"javascript:alert(1)"},"conservationMessagesMois":0}
                        """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erreurs.email").exists())
                .andExpect(jsonPath("$.erreurs['reseaux.facebook']").exists())
                .andExpect(jsonPath("$.erreurs.conservationMessagesMois").exists());
        verify(parametres, never()).modifierContact(any(), any());
    }

    @ParameterizedTest(name = "PUT identite en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void modifierIdentite(String profil, int attendu) throws Exception {
        verifier(put("/api/admin/parametres/identite").contentType(MediaType.APPLICATION_JSON).content("""
                {"nom":"Laboratoire LIMTIC","acronyme":"LIMTIC","etablissement":"ISI","universite":"UTM","presentation":""}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "POST fichier en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void envoyerFichier(String profil, int attendu) throws Exception {
        verifier(multipart("/api/admin/parametres/fichiers/logo-clair")
                .file(new MockMultipartFile("fichier", "logo.png", "image/png", new byte[]{1})), profil, attendu);
    }

    // ─── Laboratoire : administrateur et directeur ────────────────────────────

    @ParameterizedTest(name = "PUT présentation en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void enregistrerPresentation(String profil, int attendu) throws Exception {
        verifier(multipart(HttpMethod.PUT, "/api/admin/laboratoire/presentation")
                .file(new MockMultipartFile("donnees", "blob", "application/json", "{\"introduction\":\"…\"}".getBytes()))
                .file(new MockMultipartFile("photo_mission_0", "a.jpg", "image/jpeg", new byte[]{1})), profil, attendu);
    }

    @Test
    void laPartieDonneesNestPasUnFichier() throws Exception {
        mvc.perform(multipart(HttpMethod.PUT, "/api/admin/laboratoire/presentation")
                        .file(new MockMultipartFile("donnees", "blob", "application/json", "{}".getBytes()))
                        .file(new MockMultipartFile("video", "v.mp4", "video/mp4", new byte[]{1}))
                        .with(en("admin")))
                .andExpect(status().isOk());
        verify(laboratoire).enregistrer(any(), argThat(m -> m.keySet().equals(java.util.Set.of("video"))), any());
    }

    @ParameterizedTest(name = "GET présentation admin en {0} → {1}")
    @CsvSource({"visiteur,401", "chercheur,403", "admin,200", "directeur,200"})
    void presentationAdmin(String profil, int attendu) throws Exception {
        verifier(get("/api/admin/laboratoire/presentation"), profil, attendu);
    }

    // ─── Direction et pages légales : directeur seulement ─────────────────────

    @ParameterizedTest(name = "GET directeur (gestion) en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,204", "directeur,204"})
    void directeurGestion(String profil, int attendu) throws Exception {
        verifier(get("/api/admin/laboratoire/directeur"), profil, attendu);
    }

    @ParameterizedTest(name = "PUT directeur en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,200", "directeur,200"})
    void enregistrerDirecteur(String profil, int attendu) throws Exception {
        verifier(multipart(HttpMethod.PUT, "/api/admin/laboratoire/directeur")
                .file(new MockMultipartFile("donnees", "blob", "application/json", """
                        {"chercheurSlug":"haddad-leila-3","fonction":"Directrice du laboratoire","parcours":[]}
                        """.getBytes())), profil, attendu);
    }

    @Test
    void directeurValideLeCorps() throws Exception {
        mvc.perform(multipart(HttpMethod.PUT, "/api/admin/laboratoire/directeur")
                        .file(new MockMultipartFile("donnees", "blob", "application/json", """
                                {"chercheurSlug":"","citation":"%s",
                                 "parcours":[{"intitule":"Directeur","dateDebut":"2020/09"}]}
                                """.formatted("x".repeat(301)).getBytes()))
                        .with(en("directeur")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erreurs.chercheurSlug").exists())
                .andExpect(jsonPath("$.erreurs.citation").exists())
                .andExpect(jsonPath("$.erreurs['parcours[0].dateDebut']").exists());
        verify(direction, never()).enregistrer(any(DirectionDtos.MiseAJour.class), any(), any(), any());
    }

    @ParameterizedTest(name = "PUT page légale en {0} → {1}")
    @CsvSource({"visiteur,401", "utilisateur,403", "chercheur,403", "admin,403", "directeur,200"})
    void enregistrerPageLegale(String profil, int attendu) throws Exception {
        verifier(put("/api/admin/pages-legales/confidentialite").contentType(MediaType.APPLICATION_JSON).content("""
                {"introduction":"…","enBref":[{"icone":"shield","texte":"…"}],"contenu":"<p>…</p>","statut":"BROUILLON"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "PUT compléments légaux en {0} → {1}")
    @CsvSource({"visiteur,401", "chercheur,403", "admin,403", "directeur,200"})
    void complementsLegaux(String profil, int attendu) throws Exception {
        verifier(put("/api/admin/pages-legales/complements").contentType(MediaType.APPLICATION_JSON).content("""
                {"hebergeur":"ISI","declarationInpdp":null,"durees":{"comptes":"3 ans"}}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "GET page légale admin en {0} → {1}")
    @CsvSource({"visiteur,401", "chercheur,403", "admin,200", "directeur,200"})
    void pageLegaleAdmin(String profil, int attendu) throws Exception {
        verifier(get("/api/admin/pages-legales/confidentialite"), profil, attendu);
    }

    @Test
    void pageLegaleStatutInvalide() throws Exception {
        mvc.perform(put("/api/admin/pages-legales/confidentialite").with(en("directeur"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"EN_LIGNE\",\"enBref\":[{\"icone\":\"bombe\",\"texte\":\"x\"}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erreurs.statut").exists())
                .andExpect(jsonPath("$.erreurs['enBref[0].icone']").exists());
    }
}
