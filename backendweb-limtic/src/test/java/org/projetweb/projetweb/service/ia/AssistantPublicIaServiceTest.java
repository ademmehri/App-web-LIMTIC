package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.service.RechercheDocumentService;
import org.projetweb.projetweb.service.RechercheDocumentService.PassagePublic;

import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Point 6 : l'assistant public ne répond qu'à partir de sources publiques, citées. */
class AssistantPublicIaServiceTest {

    private static Publication publication(long id, String titre, String resume) {
        Publication p = new Publication();
        p.setId(id);
        p.setTitre(titre);
        p.setResume(resume);
        p.setAnneePublication(2024);
        return p;
    }

    private static AssistantPublicIaService service(String reponse, AtomicReference<String> prompt,
                                                    List<ConnaissancesIaService.Proche> pubs, List<PassagePublic> passages) {
        ConnaissancesIaService c = mock(ConnaissancesIaService.class);
        when(c.proches(anyString(), anyInt())).thenReturn(pubs);
        RechercheDocumentService r = mock(RechercheDocumentService.class);
        when(r.passagesPublics(anyString(), anyInt())).thenReturn(passages);
        return new AssistantPublicIaService(new ModeleIa(p -> { if (prompt != null) prompt.set(p); return reponse; }, 5, "http://x"), c, r);
    }

    private static AssistantPublicIaService.Preparation preparation() {
        var src = new AssistantPublicIaService.Source(1, "PUBLICATION", 7L, "Détection d'intrusions", null);
        return new AssistantPublicIaService.Preparation(List.of(new AssistantPublicIaService.Extrait(src, "Résumé")), "consigne");
    }

    private static AssistantPublicIaService diffusion(String... jetons) {
        ModeleIa m = new ModeleIa(p -> String.join("", jetons), p -> reactor.core.publisher.Flux.just(jetons), 5, "http://x");
        return new AssistantPublicIaService(m, mock(ConnaissancesIaService.class), mock(RechercheDocumentService.class));
    }

    @Test
    void laDiffusionEnvoieLeTexteAuFilDeLEauPuisLaReponseVerifiee() {
        var morceaux = diffusion("Le laboratoire étudie ", "la détection d'intrusions ", "par apprentissage profond [1]", " et [9].")
                .diffuser(preparation()).collectList().block();
        String diffuse = morceaux.stream().filter(x -> x.texte() != null).map(AssistantPublicIaService.Morceau::texte)
                .reduce("", String::concat);
        assertThat(diffuse).startsWith("Le laboratoire étudie la détection");
        var fin = morceaux.get(morceaux.size() - 1).fin();
        assertThat(fin.trouve()).isTrue();
        assertThat(fin.reponse()).contains("[1]").doesNotContain("[9]");
        assertThat(fin.sources()).extracting(AssistantPublicIaService.Source::id).containsExactly(7L);
    }

    @Test
    void uneReponseSansCitationDefilePuisEstRemplaceeParLaReponseVerifiee() {
        var morceaux = diffusion("Le laboratoire travaille ", "sur la segmentation d'images médicales ", "avec des transformeurs.")
                .diffuser(preparation()).collectList().block();
        assertThat(morceaux.get(0).texte()).startsWith("Le labo"); // les 12 derniers caractères restent retenus
        var fin = morceaux.get(morceaux.size() - 1).fin();
        assertThat(fin.trouve()).isFalse();
        assertThat(fin.reponse()).isEqualTo(AssistantPublicIaService.INTROUVABLE);
    }

    @Test
    void introuvableNEstJamaisAfficheMotAMot() {
        var morceaux = diffusion("INTROU", "VABLE").diffuser(preparation()).collectList().block();
        assertThat(morceaux).allMatch(x -> x.texte() == null);
        assertThat(morceaux.get(morceaux.size() - 1).fin().trouve()).isFalse();
    }

    @Test
    void uneRechercheSansSourceRepondDirectementIntrouvable() {
        var morceaux = diffusion("x").diffuser(new AssistantPublicIaService.Preparation(List.of(), null)).collectList().block();
        assertThat(morceaux).singleElement().satisfies(x -> assertThat(x.fin().reponse()).isEqualTo(AssistantPublicIaService.INTROUVABLE));
    }

    @Test
    void unePanneDuModeleDevientUnMessageDErreur() {
        ModeleIa m = new ModeleIa(p -> "x", p -> reactor.core.publisher.Flux.error(new RuntimeException("Connection refused")), 5, "http://x");
        var morceaux = new AssistantPublicIaService(m, mock(ConnaissancesIaService.class), mock(RechercheDocumentService.class))
                .diffuser(preparation()).collectList().block();
        assertThat(morceaux).singleElement().satisfies(x -> assertThat(x.erreur()).isNotBlank());
    }

    @Test
    void laReponseCiteSesSourcesEtSeulesLesSourcesCiteesSontRenvoyees() {
        AtomicReference<String> prompt = new AtomicReference<>();
        AssistantPublicIaService s = service("Le laboratoire étudie la détection d'intrusions [1] avec des réseaux de neurones [2] [9].", prompt,
                List.of(new ConnaissancesIaService.Proche(publication(5, "Détection d'intrusions", "Un résumé."), 0.82),
                        new ConnaissancesIaService.Proche(publication(6, "Sans rapport", "Autre."), 0.30)),
                List.of(new PassagePublic(11L, "Rapport réseaux", 3, "Les réseaux de neurones…", 0.20),
                        new PassagePublic(12L, "Lointain", 1, "Texte éloigné", 0.80)));

        AssistantPublicIaService.Reponse r = s.repondre("Sur quoi travaille le LIMTIC en sécurité ?");

        assertThat(prompt.get()).contains("[1] Détection d'intrusions", "[2] Rapport réseaux (page 3)")
                .doesNotContain("Sans rapport", "Lointain");
        assertThat(r.trouve()).isTrue();
        assertThat(r.reponse()).contains("[1]", "[2]").doesNotContain("[9]");
        assertThat(r.sources()).extracting(AssistantPublicIaService.Source::type).containsExactly("PUBLICATION", "DOCUMENT");
        assertThat(r.sources().get(1).page()).isEqualTo(3);
    }

    @Test
    void sansSourceProcheLIaNEstPasInterrogee() {
        AtomicReference<String> prompt = new AtomicReference<>();
        AssistantPublicIaService.Reponse r = service("ne doit pas être appelé", prompt, List.of(), List.of()).repondre("Quelle est la météo ?");
        assertThat(prompt.get()).isNull();
        assertThat(r.trouve()).isFalse();
        assertThat(r.sources()).isEmpty();
    }

    @Test
    void introuvableOuReponseSansCitationDonneLeMessageFixe() {
        List<ConnaissancesIaService.Proche> pubs = List.of(new ConnaissancesIaService.Proche(publication(5, "T", "R"), 0.9));
        assertThat(service("INTROUVABLE", null, pubs, List.of()).repondre("Question ?").reponse())
                .isEqualTo(AssistantPublicIaService.INTROUVABLE);
        AssistantPublicIaService.Reponse r = service("Le LIMTIC a été fondé en 1990.", null, pubs, List.of()).repondre("Question ?");
        assertThat(r.trouve()).isFalse();
        assertThat(r.sources()).isEmpty();
    }

    @Test
    void uneQuestionVideOuTropLongueEstRefusee() {
        AssistantPublicIaService s = service("x", null, List.of(), List.of());
        assertThatThrownBy(() -> s.repondre(" ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> s.repondre("x".repeat(301))).isInstanceOf(IllegalArgumentException.class);
    }
}
