package org.projetweb.projetweb.dto.SiteDtos;

import java.util.List;

/** Format de {@code src/app/models/lab.model.ts} (GET/PUT …/laboratoire/presentation). */
public final class LaboratoireDtos {

    private LaboratoireDtos() {}

    public record Photo(String url, String alt) {}

    public record Section(String titre, String texte, List<String> points, List<Photo> photos) {
        public static Section vide() {
            return new Section("", "", List.of(), List.of());
        }
    }

    public record Sections(Section mission, Section vision, Section histoire) {}

    public record DateCle(Integer annee, String libelle) {}

    /** type : YOUTUBE ou FICHIER. */
    public record Video(String type, String url, String couverture) {}

    public record ElementFonctionnement(String icone, String titre, String texte) {}

    public record Temoignage(Long id, String nom, String fonction, String photoUrl, String citation, Boolean accord) {}

    public record Presentation(
            String introduction,
            Sections sections,
            List<DateCle> dates,
            String sousTitreFonctionnement,
            Video video,
            Photo photoFonctionnement,
            List<ElementFonctionnement> fonctionnement,
            List<Temoignage> temoignages) {

        public static Presentation vide() {
            return new Presentation("", new Sections(Section.vide(), Section.vide(), Section.vide()),
                    List.of(), "", null, null, List.of(), List.of());
        }
    }
}
