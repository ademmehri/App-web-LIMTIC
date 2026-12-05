package org.projetweb.projetweb.dto.ModeratorDto;

public class NewsDto {
    private String title;
    private String content;
    private String type; // "ACTUALITY" or "ANNOUNCEMENT"
    private boolean published;
    /** Image déjà en place (adresse renvoyée par le serveur) ; null retire l'image. Un nouveau fichier passe par POST …/{id}/image. */
    private String imageUrl;
    private String imageAlt;
    private String imageLegende;
    private String imageCredit;

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getImageAlt() { return imageAlt; }
    public void setImageAlt(String imageAlt) { this.imageAlt = imageAlt; }
    public String getImageLegende() { return imageLegende; }
    public void setImageLegende(String imageLegende) { this.imageLegende = imageLegende; }
    public String getImageCredit() { return imageCredit; }
    public void setImageCredit(String imageCredit) { this.imageCredit = imageCredit; }

    public NewsDto() {
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public boolean isPublished() {
        return published;
    }

    public void setPublished(boolean published) {
        this.published = published;
    }
}