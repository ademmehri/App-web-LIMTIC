
package org.projetweb.projetweb.dto.ModeratorDto;

import org.projetweb.projetweb.model.ModeratorModel.Event;

import java.time.LocalDateTime;

public class EventResponseDto {

    private Long id;
    private String title;
    private Event.EventType type;
    private LocalDateTime startDate;
    private LocalDateTime endDate;
    private String location;
    private String description;
    private String speakers;
    private String programPdfPath;
    private String programPdfName;
    private String imageUrl;
    private String imageAlt;
    private Event.EventStatus status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    private Long authorId;
    private String authorNom;
    private String authorPrenom;
    private String authorEmail;

    public EventResponseDto(Event event) {

        this.id = event.getId();
        this.title = event.getTitle();
        this.type = event.getType();
        this.startDate = event.getStartDate();
        this.endDate = event.getEndDate();
        this.location = event.getLocation();
        this.description = event.getDescription();
        this.speakers = event.getSpeakers();
        this.programPdfPath = event.getProgramPdfPath();
        this.programPdfName = event.getProgramPdfName();
        this.imageUrl = event.getImageUrl();
        this.imageAlt = event.getImageAlt();
        this.status = event.getStatus();
        this.createdAt = event.getCreatedAt();
        this.updatedAt = event.getUpdatedAt();

        if (event.getAuthor() != null) {
            this.authorId = event.getAuthor().getId();
            this.authorNom = event.getAuthor().getNom();
            this.authorPrenom = event.getAuthor().getPrenom();
            this.authorEmail = event.getAuthor().getEmail();
        }
    }

    public Long getId() {
        return id;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public String getImageAlt() {
        return imageAlt;
    }

    public String getTitle() {
        return title;
    }

    public Event.EventType getType() {
        return type;
    }

    public LocalDateTime getStartDate() {
        return startDate;
    }

    public LocalDateTime getEndDate() {
        return endDate;
    }

    public String getLocation() {
        return location;
    }

    public String getDescription() {
        return description;
    }

    public String getSpeakers() {
        return speakers;
    }

    public String getProgramPdfPath() {
        return programPdfPath;
    }

    public String getProgramPdfName() {
        return programPdfName;
    }

    public Event.EventStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Long getAuthorId() {
        return authorId;
    }

    public String getAuthorNom() {
        return authorNom;
    }

    public String getAuthorPrenom() {
        return authorPrenom;
    }

    public String getAuthorEmail() {
        return authorEmail;
    }
}
