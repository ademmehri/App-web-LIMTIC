
package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.ContactRequest;
import org.projetweb.projetweb.dto.ModeratorDto.ContactResponse;
import org.projetweb.projetweb.model.ModeratorModel.ContactMessage;
import org.projetweb.projetweb.service.ModeratorService.ContactService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/contact")
@CrossOrigin(origins = "*")
public class ContactController {

    private final ContactService contactService;

    public ContactController(ContactService contactService) {
        this.contactService = contactService;
    }

    // Formulaire public
    @PostMapping("/messages")
    public ResponseEntity<ContactResponse> envoyerMessage(
            @Valid @RequestBody ContactRequest request) {

        ContactMessage contact = contactService.creerMessage(request);
        return ResponseEntity.ok(new ContactResponse(contact));
    }

    // Consulter tous les messages (administrateur)
    @GetMapping("/admin/messages")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<ContactResponse>> obtenirTous() {
        List<ContactResponse> messages = contactService.obtenirTous()
                .stream()
                .map(ContactResponse::new)
                .toList();

        return ResponseEntity.ok(messages);
    }

    // Filtrer les messages lus ou non lus
    @GetMapping("/admin/messages/statut/{lu}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<ContactResponse>> obtenirParStatut(
            @PathVariable boolean lu) {

        List<ContactResponse> messages = contactService.obtenirParStatut(lu)
                .stream()
                .map(ContactResponse::new)
                .toList();

        return ResponseEntity.ok(messages);
    }

    // Consulter un message
    @GetMapping("/admin/messages/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<ContactResponse> obtenirParId(@PathVariable Long id) {
        return ResponseEntity.ok(
                new ContactResponse(contactService.obtenirParId(id))
        );
    }

    // Marquer un message comme lu
    @PutMapping("/admin/messages/{id}/lu")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<ContactResponse> marquerCommeLu(@PathVariable Long id) {
        return ResponseEntity.ok(
                new ContactResponse(contactService.marquerCommeLu(id))
        );
    }

    // Supprimer un message
    @DeleteMapping("/admin/messages/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        contactService.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}
