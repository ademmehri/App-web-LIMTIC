package org.projetweb.projetweb.service.ia;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;
import org.projetweb.projetweb.model.DocumentModel.DocumentPage;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentPageRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Point 1 : métadonnées proposées par l'IA, vérifiées avant d'être proposées. */
class DocumentsIaServiceTest {

    static final String REPONSE = """
            Voici les métadonnées :
            {"titre": "Détection d'intrusions par apprentissage profond",
             "auteurs": ["Sonia Belkadhi¹*", "Karim Methlouthi (LIMTIC)", "Université de Tunis El Manar", "Paul Durand2, p.durand@lyon.fr", "Sonia Belkadhi¹*"],
             "annee": "2025", "doi": "https://doi.org/10.1000/xyz123", "langue": "Français",
             "resumeFr": "Nous proposons une méthode de détection d'intrusions fondée sur des réseaux profonds.",
             "resumeEn": null, "motsCles": ["sécurité", "Sécurité.", "apprentissage profond", "x"]}
            """;

    @Test
    void lesValeursDouteusesSontEcartees() throws Exception {
        DocumentsIaService.Proposition p = DocumentsIaService.nettoyer(new ObjectMapper().readTree(ModeleIa.extraireJson(REPONSE)));
        assertThat(p.auteurs()).containsExactly("Sonia Belkadhi", "Karim Methlouthi", "Paul Durand");
        assertThat(p.annee()).isEqualTo(2025);
        assertThat(p.doi()).isEqualTo("10.1000/xyz123");
        assertThat(p.langue()).isEqualTo("FR");
        assertThat(p.resumeEn()).isNull();
        assertThat(p.motsCles()).containsExactly("sécurité", "apprentissage profond");
    }

    @Test
    void uneAnneeOuUnDoiAbsentsDuTexteSontEcartes() {
        var p = new DocumentsIaService.Proposition("Note interne", java.util.List.of("Sonia Belkadhi"), 2024, "10.1234/xyz", "FR",
                null, null, java.util.List.of());
        var v = DocumentsIaService.verifierDansLeTexte(p, "Note interne - Projet ZEPHYRIN-42. Sonia Belkadhi (LIMTIC)");
        assertThat(v.annee()).isNull();
        assertThat(v.doi()).isNull();
        var garde = DocumentsIaService.verifierDansLeTexte(p, "IEEE Access, 2024. DOI : 10.1234/XYZ");
        assertThat(garde.annee()).isEqualTo(2024);
        assertThat(garde.doi()).isEqualTo("10.1234/xyz");
    }

    @Test
    void lesAuteursRendusEnUneChaineOuEnObjetsSontRetrouves() throws Exception {
        var enUneChaine = DocumentsIaService.nettoyer(new com.fasterxml.jackson.databind.ObjectMapper().readTree("""
                {"auteurs": ["Sonia Belkadhi (LIMTIC), Karim Methlouthi (LIMTIC), Paul Durand (Université fictive de Lyon)"]}"""));
        assertThat(enUneChaine.auteurs()).containsExactly("Sonia Belkadhi", "Karim Methlouthi", "Paul Durand");

        var enObjets = DocumentsIaService.nettoyer(new com.fasterxml.jackson.databind.ObjectMapper().readTree("""
                {"auteurs": [{"prenom": "Sonia", "nom": "Belkadhi"}, {"name": "Paul Durand"}, "Methlouthi, Karim", "Ali Ben Ali and Lina Trabelsi"], "motsCles": ["null", "null"]}"""));
        assertThat(enObjets.motsCles()).isEmpty();
        assertThat(enObjets.auteurs()).containsExactly("Sonia Belkadhi", "Paul Durand", "Karim Methlouthi", "Ali Ben Ali", "Lina Trabelsi");
    }

    @Test
    void aLaCreationSeulsLesChampsVidesSontCompletes() {
        DocumentRepository documents = mock(DocumentRepository.class);
        DocumentPageRepository pages = mock(DocumentPageRepository.class);
        Document d = new Document();
        d.setId(1L);
        d.setTitre("article-final.pdf");
        d.setAnnee(2024); // déjà extrait : conservé
        DocumentFichier f = new DocumentFichier();
        f.setNomOriginal("article-final.pdf");
        d.getFichiers().add(f);
        DocumentPage page = new DocumentPage();
        page.setNumeroPage(1);
        page.setContenu("Détection d'intrusions par apprentissage profond. Sonia Belkadhi, Karim Methlouthi… 2025. DOI : 10.1000/xyz123");
        when(documents.findById(1L)).thenReturn(Optional.of(d));
        when(pages.findByDocumentIdOrderByNumeroPageAsc(1L)).thenReturn(List.of(page));
        ModeleIa modele = spy(new ModeleIa(prompt -> REPONSE, 5, "http://x"));
        doReturn(true).when(modele).disponible();

        new DocumentsIaService(modele, documents, pages).completerChampsVides(1L);

        assertThat(d.getTitre()).isEqualTo("Détection d'intrusions par apprentissage profond");
        assertThat(d.getAuteurs()).isEqualTo("Sonia Belkadhi; Karim Methlouthi; Paul Durand");
        assertThat(d.getAnnee()).isEqualTo(2024);
        assertThat(d.getDoi()).isEqualTo("10.1000/xyz123");
        assertThat(d.getHistorique()).singleElement().satisfies(h -> {
            assertThat(h.getEtape()).isEqualTo("METADONNEES_IA");
            assertThat(h.getDetails()).contains("titre", "auteurs", "à vérifier").doesNotContain("année");
        });
        verify(documents).save(d);
    }

    @Test
    void sansIaLeDocumentResteIntact() {
        DocumentRepository documents = mock(DocumentRepository.class);
        ModeleIa modele = spy(new ModeleIa(prompt -> { throw new RuntimeException("refus"); }, 5, "http://x"));
        doReturn(false).when(modele).disponible();
        new DocumentsIaService(modele, documents, mock(DocumentPageRepository.class)).completerChampsVides(1L);
        verify(documents, never()).save(any());
    }
}
