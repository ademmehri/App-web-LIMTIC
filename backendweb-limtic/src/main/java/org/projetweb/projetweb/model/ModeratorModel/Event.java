
package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.*;
import org.projetweb.projetweb.model.Compte;

import java.time.LocalDateTime;

@Entity
@Table(name = "events")
public class Event {

    public enum EventType {
        CONFERENCE,
        JOURNEE_SCIENTIFIQUE,
        SEMINAIRE,
        ATELIER
    }

    public enum EventStatus {
        A_VENIR,
        EN_COURS,
        TERMINE
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EventType type;

    @Column(nullable = false)
    private LocalDateTime startDate;

    @Column(nullable = false)
    private LocalDateTime endDate;

    @Column(nullable = false, length = 255)
    private String location;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(columnDefinition = "TEXT")
    private String speakers;

    private String programPdfPath;

    private String programPdfName;

    /** Image de couverture : une photo de la galerie de l'événement (/api/moderateur/gallery/image/{id}). */
    @Column(length = 500)
    private String imageUrl;

    @Column(length = 200)
    private String imageAlt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EventStatus status;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    @ManyToOne
    @JoinColumn(name = "author_id")
    private Compte author;

    public Event() {
    }

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
        updateStatus();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
        updateStatus();
    }

    public void updateStatus() {
        LocalDateTime now = LocalDateTime.now();

        if (startDate == null || endDate == null) {
            return;
        }

        if (now.isBefore(startDate)) {
            status = EventStatus.A_VENIR;
        } else if (now.isAfter(endDate)) {
            status = EventStatus.TERMINE;
        } else {
            status = EventStatus.EN_COURS;
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public EventType getType() {
        return type;
    }

    public void setType(EventType type) {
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

    public String getProgramPdfPath() {
        return programPdfPath;
    }

    public void setProgramPdfPath(String programPdfPath) {
        this.programPdfPath = programPdfPath;
    }

    public String getProgramPdfName() {
        return programPdfName;
    }

    public void setProgramPdfName(String programPdfName) {
        this.programPdfName = programPdfName;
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

    public EventStatus getStatus() {
        return status;
    }

    public void setStatus(EventStatus status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public Compte getAuthor() {
        return author;
    }

    public void setAuthor(Compte author) {
        this.author = author;
    }
}
