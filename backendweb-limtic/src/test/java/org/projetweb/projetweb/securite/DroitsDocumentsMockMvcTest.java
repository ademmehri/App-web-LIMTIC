package org.projetweb.projetweb.securite;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.projetweb.projetweb.controller.DocumentController;
import org.projetweb.projetweb.controller.DocumentGestionController;
import org.projetweb.projetweb.controller.DocumentPageController;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentReferenceRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;
import org.projetweb.projetweb.security.SecurityConfig;
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.service.AccesDocumentService;
import org.projetweb.projetweb.service.DocumentExtractionService;
import org.projetweb.projetweb.service.DocumentGestionService;
import org.projetweb.projetweb.service.DocumentProcessingService;
import org.projetweb.projetweb.service.DocumentService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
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
 * Documents de l'espace de gestion : l'administration et la direction voient tout ; un chercheur ne voit
 * et ne gère que les documents qu'il a téléversés (404 pour les autres, sans révéler leur existence).
 * Document 1 : téléversé par Sonia. Document 2 : antérieur, sans déposant connu.
 */
@WebMvcTest(controllers = {DocumentController.class, DocumentGestionController.class, DocumentPageController.class})
@Import({SecurityConfig.class, JwtAuthEntryPoint.class, JwtAccessDeniedHandler.class, AccesDocumentService.class})
class DroitsDocumentsMockMvcTest {

    static final long SONIA = 10L;
    static final long NADIA = 11L;

    @Autowired MockMvc mvc;

    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;
    @MockBean DocumentService documentService;
    @MockBean DocumentProcessingService processingService;
    @MockBean DocumentReferenceRepository referenceRepository;
    @MockBean DocumentGestionService gestion;
    @MockBean DocumentExtractionService extractionService;
    @MockBean DocumentRepository documents;

    @TempDir Path dossier;

    static final Map<String, Compte> PROFILS = Map.of(
            "utilisateur", compte(1L, Role.ROLE_UTILISATEUR),
            "sonia", compte(SONIA, Role.ROLE_MODERATEUR),
            "nadia", compte(NADIA, Role.ROLE_MODERATEUR),
            "admin", compte(2L, Role.ROLE_ADMIN),
            "directeur", compte(3L, Role.ROLE_DIRECTEUR));

    static Compte compte(Long id, Role role) {
        return Compte.builder().id(id).nom("Nom" + id).prenom("Prenom").email("c" + id + "@limtic.tn")
                .motDePasse("hash-factice").role(role).actif(true).build();
    }

    static RequestPostProcessor en(String profil) {
        return "visiteur".equals(profil) ? r -> r : user(PROFILS.get(profil));
    }

    Document deSonia;
    Document ancien;

    @BeforeEach
    void documents() throws Exception {
        Path pdf = Files.write(dossier.resolve("article.pdf"), "%PDF-1.4".getBytes());
        deSonia = document(1L, SONIA);
        DocumentFichier f = new DocumentFichier();
        f.setNomOriginal("article.pdf");
        f.setCheminFichier(pdf.toString());
        f.setDocument(deSonia);
        deSonia.getFichiers().add(f);
        ancien = document(2L, null);

        when(documents.findById(1L)).thenReturn(Optional.of(deSonia));
        when(documents.findById(2L)).thenReturn(Optional.of(ancien));
        when(documents.findAll()).thenReturn(List.of(deSonia, ancien));
        when(documents.findByDeposantId(SONIA)).thenReturn(List.of(deSonia));
        when(documents.findByDeposantId(NADIA)).thenReturn(List.of());
        when(documentService.trouverDocument(1L)).thenReturn(deSonia);
        when(documentService.televerser(any(), any())).thenReturn(document(3L, SONIA));
        when(gestion.modifier(anyLong(), any())).thenReturn(deSonia);
    }

    static Document document(Long id, Long deposant) {
        Document d = new Document();
        d.setId(id);
        d.setTitre("Document " + id);
        d.setDeposantId(deposant);
        d.setStatut(Document.StatutDocument.A_VERIFIER);
        d.setVisibilite(Document.VisibiliteDocument.PRIVE);
        d.setDateCreation(LocalDateTime.now().minusDays(id));
        return d;
    }

    private void verifier(MockHttpServletRequestBuilder requete, String profil, int attendu) throws Exception {
        mvc.perform(requete.with(en(profil))).andExpect(status().is(attendu));
    }

    // ─── Liste ───────────────────────────────────────────────────────────────

    @Test
    void unChercheurNeVoitQueSesDocuments() throws Exception {
        mvc.perform(get("/api/documents").with(en("sonia"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(1));
        mvc.perform(get("/api/documents").with(en("nadia"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @ParameterizedTest(name = "liste complète en {0}")
    @CsvSource({"admin", "directeur"})
    void lAdministrationVoitTout(String profil) throws Exception {
        mvc.perform(get("/api/documents").with(en(profil))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void laListePagineeRecoitLeCompteConnecte() throws Exception {
        when(gestion.page(any(), eq(0), eq(20))).thenReturn(new DocumentGestionService.PageDocuments(List.of(), 0, 0, 20));
        mvc.perform(get("/api/documents").param("page", "0").with(en("nadia"))).andExpect(status().isOk());
        verify(gestion).page(eq(PROFILS.get("nadia")), eq(0), eq(20));
    }

    // ─── Téléversement : le déposant est le compte connecté ──────────────────

    @Test
    void leTeleversementEnregistreLeCompteConnecte() throws Exception {
        mvc.perform(multipart("/api/documents/upload").file(new MockMultipartFile("fichier", "a.pdf", "application/pdf", new byte[]{1}))
                .param("deposantId", String.valueOf(NADIA)).with(en("sonia"))).andExpect(status().isCreated());
        verify(documentService).televerser(any(), eq(SONIA));
    }

    // ─── Document de Sonia ───────────────────────────────────────────────────

    @ParameterizedTest(name = "{0} {1} en {2} → {3}")
    @CsvSource({
            "GET, /api/documents/1, visiteur, 401",
            "GET, /api/documents/1, utilisateur, 403",
            "GET, /api/documents/1, sonia, 200",
            "GET, /api/documents/1, nadia, 404",
            "GET, /api/documents/1, admin, 200",
            "GET, /api/documents/1, directeur, 200",
            "GET, /api/documents/1/historique, sonia, 200",
            "GET, /api/documents/1/historique, nadia, 404",
            "GET, /api/documents/1/pages, sonia, 200",
            "GET, /api/documents/1/pages, nadia, 404",
            "GET, /api/documents/1/pages, admin, 200",
            "GET, /api/documents/1/references, sonia, 200",
            "GET, /api/documents/1/references, nadia, 404",
            "PUT, /api/documents/1/publier, sonia, 200",
            "PUT, /api/documents/1/publier, nadia, 404",
            "PUT, /api/documents/1/publier, admin, 200",
            "PUT, /api/documents/1/retirer, sonia, 200",
            "PUT, /api/documents/1/retirer, nadia, 404",
            "PUT, /api/documents/1/publication/5, sonia, 200",
            "PUT, /api/documents/1/publication/5, nadia, 404",
            "DELETE, /api/documents/1/publication, sonia, 200",
            "DELETE, /api/documents/1/publication, nadia, 404",
            "POST, /api/documents/1/retraiter, sonia, 202",
            "POST, /api/documents/1/retraiter, nadia, 404",
            "POST, /api/documents/1/retraiter, directeur, 202",
    })
    void documentDeSonia(String methode, String url, String profil, int attendu) throws Exception {
        verifier(request(org.springframework.http.HttpMethod.valueOf(methode), url), profil, attendu);
    }

    @ParameterizedTest(name = "PUT visibilité en {0} → {1}")
    @CsvSource({"sonia,200", "nadia,404", "admin,200"})
    void visibilite(String profil, int attendu) throws Exception {
        verifier(put("/api/documents/1/visibilite").contentType(MediaType.APPLICATION_JSON).content("""
                {"visibilite":"PUBLIC"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "PUT métadonnées en {0} → {1}")
    @CsvSource({"sonia,200", "nadia,404", "admin,200"})
    void metadonnees(String profil, int attendu) throws Exception {
        verifier(put("/api/documents/1").contentType(MediaType.APPLICATION_JSON).content("""
                {"titre":"Nouveau titre"}
                """), profil, attendu);
    }

    @ParameterizedTest(name = "téléchargement du PDF privé en {0} → {1}")
    @CsvSource({"visiteur,404", "utilisateur,404", "sonia,200", "nadia,404", "admin,200", "directeur,200"})
    void telechargement(String profil, int attendu) throws Exception {
        verifier(get("/api/documents/1/download"), profil, attendu);
    }

    @Test
    void nadiaNePeutRienModifierSurLeDocumentDeSonia() throws Exception {
        verifier(put("/api/documents/1/publier"), "nadia", 404);
        verifier(put("/api/documents/1/retirer"), "nadia", 404);
        verify(documentService, never()).publier(anyLong());
        verify(documentService, never()).retirer(anyLong());
    }

    // ─── Document antérieur, sans déposant ───────────────────────────────────

    @ParameterizedTest(name = "document sans déposant en {0} → {1}")
    @CsvSource({"sonia,404", "nadia,404", "admin,200", "directeur,200"})
    void documentAnterieur(String profil, int attendu) throws Exception {
        verifier(get("/api/documents/2"), profil, attendu);
    }
}
