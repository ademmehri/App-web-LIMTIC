package org.projetweb.projetweb.securite;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.ImportController;
import org.projetweb.projetweb.controller.rapport.RapportFichiersController;
import org.projetweb.projetweb.controller.rapport.TelechargementController;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.importation.ImportAssistantService;
import org.projetweb.projetweb.service.rapport.generation.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.Map;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Droits de la phase 5 : génération, versions, téléchargement signé, aperçu, import. */
@WebMvcTest(controllers = {RapportFichiersController.class, TelechargementController.class, ImportController.class})
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class})
class DroitsPhase5MockMvcTest {

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean GenerationService generation;
    @MockBean TelechargementService telechargements;
    @MockBean ConstructeurDocument constructeur;
    @MockBean GenerateurWord word;
    @MockBean GenerateurPdf pdf;
    @MockBean ImportAssistantService imports;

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
        return "visiteur".equals(profil) ? r -> r : user(PROFILS.get(profil));
    }

    @ParameterizedTest(name = "{0} {1} par {2} → {3}")
    @CsvSource({
            "POST, /api/report/2026/generate, visiteur, 401",
            "POST, /api/report/2026/generate, chercheur, 403",
            "POST, /api/report/2026/generate, admin, 202",
            "GET, /api/report/tasks/t1, chercheur, 403",
            "GET, /api/report/tasks/t1, admin, 200",
            "GET, /api/report/2026/versions, chercheur, 403",
            "GET, /api/report/2026/versions?detail=true, admin, 200",
            "GET, /api/report/files/1/download, chercheur, 403",
            "GET, /api/report/files/1/download, admin, 200",
            "GET, /api/report/files/1/downloads, utilisateur, 403",
            "PATCH, /api/report/versions/1/archive, chercheur, 403",
            "GET, /api/report/2026/preview, chercheur, 403",
            "GET, /api/report/2026/preview, admin, 200",
            "GET, /api/report/2026/preview?cin=true, admin, 403",
            "GET, /api/report/2026/preview?cin=true, directeur, 200",
            "GET, /api/report/2026/preview.pdf?cin=true, admin, 403",
            "GET, /api/import/doctorants/modele, chercheur, 403",
            "GET, /api/import/doctorants/modele, admin, 200",
            "POST, /api/import/doctorants/verification, utilisateur, 403",
            "POST, /api/import/doctorants/verification, admin, 200",
            "POST, /api/import/doctorants, admin, 202",
            "GET, /api/import/taches/i1, chercheur, 403",
            "DELETE, /api/import/5, chercheur, 403",
            "DELETE, /api/import/5, admin, 204",
    })
    void droits(String methode, String url, String profil, int attendu) throws Exception {
        when(imports.modele(anyString())).thenReturn(new byte[]{'a'});
        String corps = url.contains("/generate") ? "{\"formats\":[\"DOCX\"],\"final\":false,\"withCin\":false}"
                : url.startsWith("/api/import/doctorants") && !url.endsWith("modele")
                ? "{\"fichier\":\"t.csv\",\"mettreAJour\":false,\"tableaux\":[]}" : "{}";
        mvc.perform(request(HttpMethod.valueOf(methode), url).with(en(profil))
                        .contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().is(attendu));
    }

    @Test
    void lien_signe_accessible_sans_jeton_mais_refuse_en_403_si_invalide() throws Exception {
        when(telechargements.ouvrir(anyLong(), anyLong(), anyLong(), anyString()))
                .thenThrow(new AccessDeniedException("Lien de téléchargement invalide."));
        mvc.perform(get("/api/report/files/1/contenu?u=2&exp=1&sig=faux")).andExpect(status().isForbidden());
    }
}
