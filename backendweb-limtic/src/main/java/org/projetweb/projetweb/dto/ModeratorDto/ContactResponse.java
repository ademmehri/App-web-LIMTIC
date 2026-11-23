
package org.projetweb.projetweb.dto.ModeratorDto;

import org.projetweb.projetweb.model.ModeratorModel.ContactMessage;
import java.time.LocalDateTime;

public class ContactResponse {

    private Long id;
    private String nom;
    private String email;
    private String sujet;
    private String message;
    private LocalDateTime dateReception;
    private boolean lu;

    public ContactResponse(ContactMessage contact) {
        this.id = contact.getId();
        this.nom = contact.getNom();
        this.email = contact.getEmail();
        this.sujet = contact.getSujet();
        this.message = contact.getMessage();
        this.dateReception = contact.getDateReception();
        this.lu = contact.isLu();
    }

    public Long getId() {
        return id;
    }

    public String getNom() {
        return nom;
    }

    public String getEmail() {
        return email;
    }

    public String getSujet() {
        return sujet;
    }

    public String getMessage() {
        return message;
    }

    public LocalDateTime getDateReception() {
        return dateReception;
    }

    public boolean isLu() {
        return lu;
    }
}
