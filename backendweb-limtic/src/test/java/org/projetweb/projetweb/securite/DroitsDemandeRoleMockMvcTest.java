package org.projetweb.projetweb.securite;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.DemandeRoleChercheurController;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.DemandeRoleChercheurService;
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
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Demande de rôle chercheur : tout compte connecté dépose la sienne ; seuls l'admin et le directeur la traitent. */
@WebMvcTest(controllers = DemandeRoleChercheurController.class)
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class})
class DroitsDemandeRoleMockMvcTest {

    @Autowired MockMvc mvc;
    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean DemandeRoleChercheurService service;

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
            "GET,    /api/compte/demande-chercheur,                    visiteur,    401",
            "GET,    /api/compte/demande-chercheur,                    utilisateur, 204",
            "POST,   /api/compte/demande-chercheur,                    visiteur,    401",
            "POST,   /api/compte/demande-chercheur,                    utilisateur, 201",
            "GET,    /api/admin/demandes-chercheur,                    utilisateur, 403",
            "GET,    /api/admin/demandes-chercheur,                    chercheur,   403",
            "GET,    /api/admin/demandes-chercheur,                    admin,       200",
            "GET,    /api/admin/demandes-chercheur/en-attente,         directeur,   200",
            "POST,   /api/admin/demandes-chercheur/7/accepter,         utilisateur, 403",
            "POST,   /api/admin/demandes-chercheur/7/accepter,         directeur,   200",
            "POST,   /api/admin/demandes-chercheur/7/refuser,          chercheur,   403",
            "POST,   /api/admin/demandes-chercheur/7/refuser,          admin,       200",
    })
    void droits(String methode, String url, String profil, int attendu) throws Exception {
        when(service.derniere(any())).thenReturn(Optional.empty());
        mvc.perform(request(HttpMethod.valueOf(methode), url).with(en(profil))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"grade\":\"MC\",\"telephone\":\"71000111\",\"institution\":\"U\",\"domaineIds\":[1],\"motif\":\"m\"}"))
                .andExpect(status().is(attendu));
    }
}
