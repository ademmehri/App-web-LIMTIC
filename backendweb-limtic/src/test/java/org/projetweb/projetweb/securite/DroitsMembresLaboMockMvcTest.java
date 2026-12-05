package org.projetweb.projetweb.securite;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.MembresLaboController;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.MembrePublicService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.Map;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Listes de l'espace membres : réservées à l'administration, à la direction et aux chercheurs. */
@WebMvcTest(controllers = MembresLaboController.class)
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class})
class DroitsMembresLaboMockMvcTest {

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean MembrePublicService membres;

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

    @ParameterizedTest(name = "GET /api/membres/chercheurs par {0} → {1}")
    @CsvSource({
            "visiteur, 401",
            "utilisateur, 403",
            "chercheur, 200",
            "admin, 200",
            "directeur, 200",
    })
    void chercheursDuLabo(String profil, int attendu) throws Exception {
        when(membres.listerChercheursDuLabo()).thenReturn(List.of());
        mvc.perform(get("/api/membres/chercheurs").with(en(profil))).andExpect(status().is(attendu));
    }
}
