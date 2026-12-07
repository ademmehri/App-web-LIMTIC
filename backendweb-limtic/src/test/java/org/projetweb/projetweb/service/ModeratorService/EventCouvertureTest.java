package org.projetweb.projetweb.service.ModeratorService;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.ModeratorDto.EventDto;
import org.projetweb.projetweb.model.ModeratorModel.Event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Image de couverture d'un événement : une photo de sa galerie. */
class EventCouvertureTest {

    private static EventDto dto(String url, String alt) {
        EventDto d = new EventDto();
        d.setImageUrl(url);
        d.setImageAlt(alt);
        return d;
    }

    @Test
    void unePhotoDeLaGalerieEstEnregistreeSansLAdresseDuServeur() {
        Event e = new Event();
        EventService.appliquerCouverture(e, dto("http://localhost:8080/api/moderateur/gallery/image/12", " Salle comble "));
        assertThat(e.getImageUrl()).isEqualTo("/api/moderateur/gallery/image/12");
        assertThat(e.getImageAlt()).isEqualTo("Salle comble");

        EventService.appliquerCouverture(e, dto("/api/moderateur/gallery/image/7", null));
        assertThat(e.getImageUrl()).isEqualTo("/api/moderateur/gallery/image/7");
        assertThat(e.getImageAlt()).isNull();
    }

    @Test
    void sansAdresseLaCouvertureEstRetiree() {
        Event e = new Event();
        e.setImageUrl("/api/moderateur/gallery/image/3");
        e.setImageAlt("Alt");
        EventService.appliquerCouverture(e, dto(null, "Alt"));
        assertThat(e.getImageUrl()).isNull();
        assertThat(e.getImageAlt()).isNull();
    }

    @Test
    void uneAutreAdresseEstRefusee() {
        Event e = new Event();
        assertThatThrownBy(() -> EventService.appliquerCouverture(e, dto("javascript:alert(1)", null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("galerie");
        assertThatThrownBy(() -> EventService.appliquerCouverture(e, dto("http://x/api/moderateur/gallery/image/3/../../secret", null)))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
