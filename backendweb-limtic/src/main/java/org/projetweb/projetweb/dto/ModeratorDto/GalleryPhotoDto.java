
package org.projetweb.projetweb.dto.ModeratorDto;

import java.time.LocalDateTime;

public class GalleryPhotoDto {

    private Long id;
    private String fileName;
    private String caption;
    private Integer displayOrder;
    private LocalDateTime createdAt;
    private String imageUrl;
    /** Événement de la photo (BUG-22), null pour la galerie générale. */
    private Long evenementId;

    public GalleryPhotoDto() {
    }

    public GalleryPhotoDto(Long id, String fileName, String caption,
                           Integer displayOrder, LocalDateTime createdAt,
                           String imageUrl) {
        this.id = id;
        this.fileName = fileName;
        this.caption = caption;
        this.displayOrder = displayOrder;
        this.createdAt = createdAt;
        this.imageUrl = imageUrl;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public String getCaption() { return caption; }
    public void setCaption(String caption) { this.caption = caption; }

    public Integer getDisplayOrder() { return displayOrder; }
    public void setDisplayOrder(Integer displayOrder) { this.displayOrder = displayOrder; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }

    public Long getEvenementId() { return evenementId; }
    public void setEvenementId(Long evenementId) { this.evenementId = evenementId; }
}
