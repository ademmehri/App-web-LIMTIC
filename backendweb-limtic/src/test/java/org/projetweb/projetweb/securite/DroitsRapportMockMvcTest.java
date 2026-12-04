package org.projetweb.projetweb.securite;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.rapport.CampagneRapportController;
import org.projetweb.projetweb.controller.rapport.FormulairesRapportController;
import org.projetweb.projetweb.controller.rapport.RapportController;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.rapport.CampagneService;
import org.projetweb.projetweb.service.rapport.FormulairesRapportService;
import org.projetweb.projetweb.service.rapport.RapportService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.Map;

import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.ElementCompte;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.LigneRecap;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.Recapitulatif;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Droits des endpoints du rapport (phase 3) ; services simulés, sécurité réelle. */
@WebMvcTest(controllers = {CampagneRapportController.class, RapportController.class, FormulairesRapportController.class})
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class})
class DroitsRapportMockMvcTest {

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean CampagneService campagnes;
    @MockBean RapportService rapport;
    @MockBean FormulairesRapportService formulaires;
    @MockBean org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService recapitulatif;

    @org.junit.jupiter.api.BeforeEach
    void recapitulatifFictif() {
        var element = new ElementCompte("theses-1", "Thèse : A");
        var ligne = new LigneRecap("II-7", "II", "Thèses soutenues", "theses", "F13", "règle", 3L, null, List.of(element));
        when(recapitulatif.recapitulatif(anyInt())).thenReturn(
                new Recapitulatif(2026, "serveur", null, Map.of("theses", 3L), null, List.of(ligne), null));
        when(recapitulatif.exporter(anyInt(), anyString())).thenReturn(
                new org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService.Fichier(
                        "LIMTIC_Recapitulatif_2026.csv", "text/csv;charset=UTF-8", new byte[]{1}));
    }

    @Test
    void recapitulatif_sans_elements_pour_un_chercheur() throws Exception {
        mvc.perform(get("/api/report/2026/summary").with(en("chercheur")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valeurs.theses").value(3))
                .andExpect(jsonPath("$.lignes[0].elements").isEmpty());
        mvc.perform(get("/api/report/2026/summary").with(en("admin")))
                .andExpect(jsonPath("$.lignes[0].elements[0].ligne").value("theses-1"));
    }

    @Test
    void export_en_piece_jointe() throws Exception {
        mvc.perform(get("/api/report/2026/summary/export?format=csv").with(en("admin")))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("Content-Disposition", "attachment; filename=\"LIMTIC_Recapitulatif_2026.csv\""));
    }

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
            "GET, /api/report/campaigns, visiteur, 401",
            "GET, /api/report/campaigns, utilisateur, 403",
            "GET, /api/report/campaigns, chercheur, 200",
            "POST, /api/report/campaigns, chercheur, 403",
            "POST, /api/report/campaigns, admin, 201",
            "PATCH, /api/report/campaigns/2026/status, chercheur, 403",
            "PATCH, /api/report/campaigns/2026/status, admin, 200",
            "PATCH, /api/report/campaigns/2026/status, directeur, 200",
            "GET, /api/report/campaigns/2026/transition-checks, chercheur, 403",
            "PUT, /api/report/campaigns/2026/settings, chercheur, 403",
            "POST, /api/report/campaigns/2026/carry-over, chercheur, 403",
            "GET, /api/report/2026/sections, chercheur, 200",
            "GET, /api/report/2026/sections/F4/records, chercheur, 200",
            "PATCH, /api/report/2026/sections/F10, chercheur, 403",
            "PATCH, /api/report/2026/records/ouvrages-1/status, chercheur, 200",
            "POST, /api/report/2026/records/bulk-status, chercheur, 403",
            "GET, /api/report/2026/validation-queue, chercheur, 403",
            "GET, /api/report/2026/validation-queue, admin, 200",
            "GET, /api/report/2026/alerts, chercheur, 403",
            "GET, /api/report/2026/activity, admin, 200",
            "GET, /api/report/2026/tasks, chercheur, 200",
            "GET, /api/report/2026/my-tasks, chercheur, 200",
            "POST, /api/forms/F8, utilisateur, 403",
            "POST, /api/forms/F8, chercheur, 201",
            "PUT, /api/forms/F2, chercheur, 200",
            "GET, /api/forms/F18?annee=2026, utilisateur, 403",
            "GET, /api/report/2026/summary, utilisateur, 403",
            "GET, /api/report/2026/summary, chercheur, 200",
            "GET, /api/report/2026/summary/export?format=csv, chercheur, 403",
            "GET, /api/report/2026/checks, chercheur, 403",
            "GET, /api/report/2026/checks, admin, 200",
            "GET, /api/report/2026/checks/details, directeur, 200",
            "POST, /api/report/2026/checks/run, chercheur, 403",
            "POST, /api/report/2026/checks/run, admin, 200",
            "PATCH, /api/report/2026/checks/DOUBLON:F7/ignore, chercheur, 403",
            "PATCH, /api/report/2026/checks/DOUBLON:F7/ignore, admin, 200",
            "GET, /api/report/correspondances, chercheur, 403",
            "PUT, /api/report/correspondances, admin, 200",
    })
    void droits(String methode, String url, String profil, int attendu) throws Exception {
        String corps = switch (url.replaceAll("\\?.*", "")) {
            case "/api/report/campaigns" -> "{\"annee\":2027}";
            case "/api/report/campaigns/2026/status" -> "{\"statut\":\"SAISIE\"}";
            case "/api/report/campaigns/2026/settings" -> "{}";
            case "/api/report/2026/sections/F10" -> "{\"neant\":true}";
            case "/api/report/2026/records/ouvrages-1/status" -> "{\"etat\":\"SOUMIS\"}";
            case "/api/report/2026/records/bulk-status" -> "{\"ids\":[\"ouvrages-1\"],\"etat\":\"VALIDE\"}";
            case "/api/forms/F8" -> "{\"annee\":2026,\"valeurs\":{\"titre\":\"T\"}}";
            case "/api/forms/F2" -> "{\"annee\":2026,\"historique\":\"h\"}";
            default -> "{}";
        };
        mvc.perform(request(HttpMethod.valueOf(methode), url).with(en(profil))
                        .contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().is(attendu));
    }

    @Test
    void regle_refusee_renvoie_409_avec_code_et_details() throws Exception {
        when(campagnes.changerEtape(eq(2026), any(), any())).thenThrow(new RegleRapportException(
                "CONDITIONS_NON_REMPLIES", "Conditions de passage non remplies.", List.of("dates")));
        mvc.perform(patch("/api/report/campaigns/2026/status").with(en("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"statut\":\"SAISIE\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONDITIONS_NON_REMPLIES"))
                .andExpect(jsonPath("$.details[0]").value("dates"));
    }

    @Test
    void rejet_sans_motif_renvoie_400() throws Exception {
        when(rapport.changerEtat(eq(2026), eq("ouvrages-1"), eq("REJETE"), isNull(), any()))
                .thenThrow(new IllegalArgumentException("Le motif de rejet est obligatoire."));
        mvc.perform(patch("/api/report/2026/records/ouvrages-1/status").with(en("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"etat\":\"REJETE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Le motif de rejet est obligatoire."));
    }

    @Test
    void annee_non_numerique_non_routee() throws Exception {
        mvc.perform(get("/api/report/abcd/sections").with(en("admin"))).andExpect(status().isNotFound());
    }
}
