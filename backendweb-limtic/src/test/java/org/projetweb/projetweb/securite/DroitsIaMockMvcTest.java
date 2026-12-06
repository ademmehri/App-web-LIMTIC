package org.projetweb.projetweb.securite;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.AssistantIaController;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.AccesDocumentService;
import org.projetweb.projetweb.service.ia.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Aides de l'IA (/api/ia) : la route est en permitAll dans SecurityConfig, les droits sont donc portés
 * par chaque méthode. Rédaction : chercheur, administration, direction. Messages de contact :
 * administration et direction. Experts et assistant public : tout le monde.
 */
@WebMvcTest(controllers = AssistantIaController.class)
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class})
class DroitsIaMockMvcTest {

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean DocumentsIaService documentsIa;
    @MockBean AccesDocumentService accesDocuments;
    @MockBean RedactionIaService redaction;
    @MockBean ConnaissancesIaService connaissances;
    @MockBean BilanIaService bilan;
    @MockBean PublicationsIaService publicationsIa;
    @MockBean ContenusIaService contenus;
    @MockBean AssistantPublicIaService assistantPublic;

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

    @ParameterizedTest(name = "{0} {1} en {2} → {3}")
    @CsvSource({
            // Rédaction : membres du laboratoire seulement
            "POST, /api/ia/documents/5/metadonnees, visiteur,    401",
            "POST, /api/ia/documents/5/metadonnees, utilisateur, 403",
            "POST, /api/ia/documents/5/metadonnees, chercheur,   200",
            "POST, /api/ia/traduire,                visiteur,    401",
            "POST, /api/ia/traduire,                directeur,   200",
            "POST, /api/ia/rapport/2025/bilan,      utilisateur, 403",
            "POST, /api/ia/rapport/2025/bilan,      admin,       200",
            "POST, /api/ia/publications/reference,  visiteur,    401",
            "POST, /api/ia/publications/reference,  chercheur,   200",
            "POST, /api/ia/publications/axes,       utilisateur, 403",
            "POST, /api/ia/publications/axes,       chercheur,   200",
            "POST, /api/ia/publications/proches,    visiteur,    401",
            "POST, /api/ia/publications/proches,    admin,       200",
            "POST, /api/ia/actualites/brouillon,    utilisateur, 403",
            "POST, /api/ia/actualites/brouillon,    chercheur,   200",
            // Messages de contact : administration et direction
            "POST, /api/ia/contact/7/analyse,       visiteur,    401",
            "POST, /api/ia/contact/7/analyse,       chercheur,   403",
            "POST, /api/ia/contact/7/analyse,       admin,       200",
            "POST, /api/ia/contact/7/analyse,       directeur,   200",
            // Public
            "GET,  /api/ia/experts?q=reseaux,       visiteur,    200",
            "POST, /api/ia/assistant,               visiteur,    200",
    })
    void droits(String methode, String url, String profil, int attendu) throws Exception {
        when(redaction.traduire(any(), any())).thenReturn("traduction");
        mvc.perform(request(HttpMethod.valueOf(methode), url).with(en(profil))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"texte\":\"x\",\"langue\":\"EN\",\"titre\":\"t\",\"resume\":\"r\",\"source\":\"PUBLICATION\",\"id\":1,\"question\":\"q\"}"))
                .andExpect(status().is(attendu));
    }
}
