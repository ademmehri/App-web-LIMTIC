package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.service.DocumentExtractionService;
import org.projetweb.projetweb.service.DocumentProcessingService;
import org.projetweb.projetweb.service.DocumentService;
import org.projetweb.projetweb.service.RechercheDocumentService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.*;

/** Point 0 : une panne de l'IA ne casse plus rien, elle devient « IA indisponible ». */
class ModeleIaTest {

    @Test
    void laReponseJsonEstExtraiteDuTexteAutour() {
        ModeleIa m = new ModeleIa(p -> "Voici :\n```json\n{\"titre\": \"T\", \"liste\": [1, 2]}\n```\nBonne lecture", 5, "http://x");
        assertThat(m.demanderJson("?").get("titre").asText()).isEqualTo("T");
        assertThat(ModeleIa.extraireJson("bla [ {\"a\":1} ] fin")).isEqualTo("[ {\"a\":1} ]");
    }

    @Test
    void unRetourALaLigneBrutOuUneVirguleFinaleNeFontPasEchouer() {
        ModeleIa m = new ModeleIa(p -> "{\"resume\": \"ligne 1\nligne 2\", \"mots\": ['a', 'b',],}", 5, "http://x");
        var r = m.demanderJson("?");
        assertThat(r.get("resume").asText()).isEqualTo("ligne 1\nligne 2");
        assertThat(r.get("mots")).hasSize(2);
    }

    @Test
    void uneReponseIllisibleEstRedemandeeUneFois() {
        java.util.concurrent.atomic.AtomicInteger appels = new java.util.concurrent.atomic.AtomicInteger();
        ModeleIa m = new ModeleIa(p -> appels.incrementAndGet() == 1 ? "Je ne peux pas" : "{\"ok\": true}", 5, "http://x");
        assertThat(m.demanderJson("?").get("ok").asBoolean()).isTrue();
        assertThat(appels.get()).isEqualTo(2);
    }

    @Test
    void uneReponseIllisibleOuUnePanneDeviennentIaIndisponible() {
        assertThatThrownBy(() -> new ModeleIa(p -> "pas de json {", 5, "http://x").demanderJson("?"))
                .isInstanceOf(IaIndisponibleException.class);
        assertThatThrownBy(() -> new ModeleIa(p -> { throw new RuntimeException("Connection refused"); }, 5, "http://x").demander("?"))
                .isInstanceOf(IaIndisponibleException.class);
        assertThatThrownBy(() -> new ModeleIa(p -> "  ", 5, "http://x").demander("?"))
                .isInstanceOf(IaIndisponibleException.class);
    }

    @Test
    void unModeleTropLentEstAbandonneApresLeDelai() {
        ModeleIa lent = new ModeleIa(p -> {
            try { Thread.sleep(5_000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            return "{}";
        }, 1, "http://x");
        long debut = System.currentTimeMillis();
        assertThatThrownBy(() -> lent.demander("?")).isInstanceOf(IaIndisponibleException.class)
                .hasMessageContaining("trop de temps");
        assertThat(System.currentTimeMillis() - debut).isLessThan(4_000);
    }

    @Test
    void ollamaArreteEstSignaleIndisponible() {
        assertThat(new ModeleIa(p -> "", 1, "http://127.0.0.1:1").disponible()).isFalse();
    }

    @Test
    void sansIaLeDocumentPasseQuandMemeAVerifier() throws Exception {
        DocumentService documents = mock(DocumentService.class);
        DocumentExtractionService extraction = mock(DocumentExtractionService.class);
        RechercheDocumentService recherche = mock(RechercheDocumentService.class);
        when(documents.peutEtreTraite(7L)).thenReturn(true);
        Document d = new Document();
        d.setStatut(Document.StatutDocument.TELEVERSE);
        when(documents.trouverDocument(7L)).thenReturn(d);
        doThrow(new RuntimeException("Ollama : connexion refusée")).when(recherche).indexerPassages(7L);

        new DocumentProcessingService(documents, extraction, recherche, mock(DocumentsIaService.class)).traiterAsync(7L);

        verify(extraction).extraireEtEnregistrer(7L);
        verify(documents).noter(eq(7L), eq("INDEXATION_REPORTEE"), startsWith("L'IA n'a pas pu indexer"));
        verify(documents).marquerAVerifier(7L);
        verify(documents, never()).marquerEchec(anyLong(), anyString());
    }

    private static String anyString() {
        return org.mockito.ArgumentMatchers.anyString();
    }
}
