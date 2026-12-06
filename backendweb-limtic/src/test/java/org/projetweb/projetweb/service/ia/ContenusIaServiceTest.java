package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.projetweb.projetweb.model.ModeratorModel.ContactMessage;
import org.projetweb.projetweb.repository.ModeratorRepository.ContactMessageRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.PublicationRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Point 5 : tri des messages de contact et brouillon d'actualité. */
class ContenusIaServiceTest {

    private static ContactMessageRepository unMessage() {
        ContactMessage m = new ContactMessage();
        m.setId(7L);
        m.setNom("Entreprise X");
        m.setSujet("Collaboration");
        m.setMessage("Bonjour, nous souhaitons collaborer avec votre laboratoire.");
        ContactMessageRepository repo = mock(ContactMessageRepository.class);
        when(repo.findById(7L)).thenReturn(Optional.of(m));
        return repo;
    }

    private static ContenusIaService service(String reponse, ContactMessageRepository messages) {
        return new ContenusIaService(new ModeleIa(p -> reponse, 5, "http://x"), mock(PublicationRepository.class),
                mock(EventRepository.class), messages);
    }

    @Test
    void unMessageEstClasseResumeEtReponduAvecUneCategorieConnue() {
        ContenusIaService.AnalyseMessage a = service(
                "{\"categorie\": \"partenariat\", \"resume\": \"Proposition de collaboration.\", \"reponse\": \"Merci. L'équipe du LIMTIC\"}",
                unMessage()).analyserMessage(7L);
        assertThat(a.categorie()).isEqualTo("PARTENARIAT");
        assertThat(a.resume()).isEqualTo("Proposition de collaboration.");
        assertThat(a.reponse()).contains("LIMTIC");
    }

    @Test
    void uneCategorieInventeeDevientAutreEtUnSpamNaPasDeReponse() {
        assertThat(service("{\"categorie\": \"URGENT\", \"resume\": \"r\", \"reponse\": \"x\"}", unMessage())
                .analyserMessage(7L).categorie()).isEqualTo("AUTRE");
        assertThat(service("{\"categorie\": \"SPAM\", \"resume\": \"r\", \"reponse\": \"x\"}", unMessage())
                .analyserMessage(7L).reponse()).isEmpty();
    }

    @Test
    void uneSourceInconnueEstRefusee() {
        assertThatThrownBy(() -> service("{}", unMessage()).brouillonActualite("PROJET", 1L))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void leHtmlDuBrouillonEstEchappe() {
        assertThat(ContenusIaService.echapper("a <script> & b")).isEqualTo("a &lt;script&gt; &amp; b");
    }

    @Test
    void unBrouillonSansParagrapheEstSignale() {
        org.projetweb.projetweb.model.ModeratorModel.Event e = new org.projetweb.projetweb.model.ModeratorModel.Event();
        e.setTitle("Journée doctorale");
        EventRepository ev = mock(EventRepository.class);
        when(ev.findById(3L)).thenReturn(Optional.of(e));
        ContenusIaService s = new ContenusIaService(new ModeleIa(p -> "{\"titre\": \"Journée\", \"paragraphes\": []}", 5, "http://x"),
                mock(PublicationRepository.class), ev, mock(ContactMessageRepository.class));
        assertThatThrownBy(() -> s.brouillonActualite("evenement", 3L)).isInstanceOf(IaIndisponibleException.class);
    }
}
