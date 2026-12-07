
package org.projetweb.projetweb.dto.ModeratorDto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.ModeratorModel.Event;

import java.time.LocalDateTime;

public class EventDto {

    @NotBlank(message = "Le titre est obligatoire.")
    @Size(max = 200, message = "Le titre ne doit pas dépasser 200 caractères.")
    private String title;

    @NotNull(message = "Le type d'événement est obligatoire.")
    private Event.EventType type;

    @NotNull(message = "La date de début est obligatoire.")
    private LocalDateTime startDate;

    @NotNull(message = "La date de fin est obligatoire.")
    private LocalDateTime endDate;

    @NotBlank(message = "Le lieu est obligatoire.")
    @Size(max = 255, message = "Le lieu ne doit pas dépasser 255 caractères.")
    private String location;

    private String description;
    private String speakers;

    /** Couverture : adresse d'une photo de la galerie de l'événement ; null retire la couverture. */
    @Size(max = 500, message = "L'adresse de l'image ne doit pas dépasser 500 caractères.")
    private String imageUrl;

    @Size(max = 200, message = "Le texte alternatif ne doit pas dépasser 200 caractères.")
    private String imageAlt;

    public EventDto() {
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public Event.EventType getType() {
        return type;
    }

    public void setType(Event.EventType type) {
        this.type = type;
    }

    public LocalDateTime getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDateTime startDate) {
        this.startDate = startDate;
    }

    public LocalDateTime getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDateTime endDate) {
        this.endDate = endDate;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getSpeakers() {
        return speakers;
    }

    public void setSpeakers(String speakers) {
        this.speakers = speakers;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public String getImageAlt() {
        return imageAlt;
    }

    public void setImageAlt(String imageAlt) {
        this.imageAlt = imageAlt;
    }
}
