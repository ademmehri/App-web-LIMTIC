package org.projetweb.projetweb.securite;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.audit.AuditController;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.AuditLog;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.audit.AuditLogRepository;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.ConsultationAuditService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Journal d'audit : lecture seule, administrateur et directeur ; format de {@code audit.model.ts} ;
 * élément supprimé sans identifiant ; état avant / après.
 */
@WebMvcTest(controllers = AuditController.class)
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class, ConsultationAuditService.class})
class DroitsAuditMockMvcTest {

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean AuditLogRepository repository;
    @MockBean AuditService audit;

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

    static AuditLog entree() {
        AuditLog a = new AuditLog();
        a.setId(4012L);
        a.setUid("2fd472f9-dc97-48cc-aaf5-021fe22794fe");
        a.setDate(Instant.parse("2026-11-19T09:12:00Z"));
        a.setAction(ActionAudit.MODIFICATION);
        a.setType(TypeAudit.DOCTORANT);
        a.setElementId("31");
        a.setLibelle("Meriem Toumi");
        a.setAuteurNom("Salma Riahi");
        a.setEmail("s.riahi@limtic.tn");
        a.setRole("ADMIN");
        a.setOrigine(OrigineAudit.BACK_OFFICE);
        a.setIp("196.203.12.4");
        a.setNavigateur("Firefox 132");
        a.setSysteme("Windows");
        a.setAvant("{\"cin\":\"•••• 0412\",\"anneeThese\":2}");
        a.setApres("{\"cin\":\"•••• 0418\",\"anneeThese\":3}");
        return a;
    }

    @SuppressWarnings("unchecked")
    void donnees() {
        when(repository.findAll(any(Specification.class), any(Pageable.class))).thenReturn(new PageImpl<>(List.of(entree())));
        when(repository.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(List.of(entree())));
        when(repository.findById(4012L)).thenReturn(Optional.of(entree()));
        when(repository.utilisateurs()).thenReturn(List.<Object[]>of(new Object[]{"s.riahi@limtic.tn", "Salma Riahi", "ADMIN"}));
    }

    @ParameterizedTest(name = "{0} {1} par {2} → {3}")
    @CsvSource({
            "GET, /api/admin/audit, visiteur, 401",
            "GET, /api/admin/audit, utilisateur, 403",
            "GET, /api/admin/audit, chercheur, 403",
            "GET, /api/admin/audit, admin, 200",
            "GET, /api/admin/audit, directeur, 200",
            "GET, /api/admin/audit/4012, chercheur, 403",
            "GET, /api/admin/audit/4012, admin, 200",
            "GET, /api/admin/audit/utilisateurs, chercheur, 403",
            "GET, /api/admin/audit/utilisateurs, directeur, 200",
            "GET, /api/admin/audit/recent, chercheur, 403",
            "GET, /api/admin/audit/recent?limite=5, admin, 200",
            "GET, /api/admin/audit/export, chercheur, 403",
            "GET, /api/admin/audit/export?action=EXPORT, directeur, 200",
            // lecture seule : aucune écriture, même pour le directeur
            "DELETE, /api/admin/audit/4012, directeur, 405",
            "PUT, /api/admin/audit/4012, directeur, 405",
            "POST, /api/admin/audit, directeur, 405",
            "PATCH, /api/admin/audit/4012, admin, 405",
    })
    void droits(String methode, String url, String profil, int attendu) throws Exception {
        donnees();
        mvc.perform(request(HttpMethod.valueOf(methode), url).with(en(profil))).andExpect(status().is(attendu));
    }

    @Test
    void page_au_format_du_front_avec_ip_pour_l_administration() throws Exception {
        donnees();
        mvc.perform(get("/api/admin/audit?q=riahi&action=MODIFICATION&du=2026-11-01&au=2026-11-30&page=0&taille=10")
                        .with(en("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.taille").value(10))
                .andExpect(jsonPath("$.items[0].id").value(4012))
                .andExpect(jsonPath("$.items[0].entite").value("DOCTORANT"))
                .andExpect(jsonPath("$.items[0].entiteId").value(31))
                .andExpect(jsonPath("$.items[0].auteur").value("Salma Riahi"))
                .andExpect(jsonPath("$.items[0].date").value("2026-11-19T10:12:00+01:00"))
                .andExpect(jsonPath("$.items[0].ip").value("196.203.12.4"))
                .andExpect(jsonPath("$.items[0].navigateur").value("Firefox 132"))
                .andExpect(jsonPath("$.items[0].systeme").value("Windows"));
    }

    @Test
    void detail_avec_etat_avant_apres_cin_masque() throws Exception {
        donnees();
        mvc.perform(get("/api/admin/audit/4012").with(en("directeur")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.libelle").value("Meriem Toumi"))
                .andExpect(jsonPath("$.ip").value("196.203.12.4"))
                .andExpect(jsonPath("$.avant.cin").value("•••• 0412"))
                .andExpect(jsonPath("$.apres.anneeThese").value(3))
                .andExpect(jsonPath("$.dateAvant").value(nullValue()));
    }

    @Test
    void element_supprime_sans_identifiant() throws Exception {
        AuditLog a = entree();
        a.setElementSupprime(true);
        when(repository.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(List.of(a)));
        mvc.perform(get("/api/admin/audit/recent").with(en("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].entiteId").value(nullValue()))
                .andExpect(jsonPath("$[0].libelle").value("Meriem Toumi"));
    }

    @Test
    void filtres_invalides_400() throws Exception {
        donnees();
        mvc.perform(get("/api/admin/audit?action=INCONNUE").with(en("admin"))).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/audit?du=19/11/2026").with(en("admin"))).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/audit?element=DOCTORANT").with(en("admin"))).andExpect(status().isBadRequest());
    }

    @Test
    void export_csv() throws Exception {
        donnees();
        mvc.perform(get("/api/admin/audit/export").with(en("admin")))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/csv;charset=UTF-8"))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.startsWith("attachment; filename=\"journal_audit_")));
    }

    @Test
    void utilisateurs() throws Exception {
        donnees();
        when(repository.existsByRole("SYSTEME")).thenReturn(true);
        mvc.perform(get("/api/admin/audit/utilisateurs").with(en("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].nom").value("Salma Riahi"))
                .andExpect(jsonPath("$[1].email").value("systeme"));
    }

}
