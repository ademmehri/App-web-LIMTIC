
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ModeratorDto.ContactRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.ModeratorModel.ContactMessage;
import org.projetweb.projetweb.repository.ModeratorRepository.ContactMessageRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ContactService {

    private final ContactMessageRepository repository;
    private final CaptchaService captchaService;
    private final AuditService audit;

    public ContactService(
            ContactMessageRepository repository,
            CaptchaService captchaService,
            AuditService audit) {
        this.repository = repository;
        this.captchaService = captchaService;
        this.audit = audit;
    }

    /** Actions de l'administration sur un message (le dépôt par un visiteur n'est pas journalisé). */
    private void journal(ActionAudit action, ContactMessage m, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.MESSAGE, m.getId(), m.getSujet())
                .avant(avant).apres(apres));
    }

    public ContactMessage creerMessage(ContactRequest request) {

        if (!captchaService.verifierToken(request.getCaptchaToken())) {
            throw new IllegalArgumentException(
                    "Vérification CAPTCHA invalide ou expirée."
            );
        }

        ContactMessage contact = new ContactMessage();
        contact.setNom(request.getNom().trim());
        contact.setEmail(request.getEmail().trim());
        contact.setSujet(request.getSujet().trim());
        contact.setMessage(request.getMessage().trim());

        return repository.save(contact);
    }

    public List<ContactMessage> obtenirTous() {
        return repository.findAllByOrderByDateReceptionDesc();
    }

    public List<ContactMessage> obtenirParStatut(boolean lu) {
        return repository.findByLuOrderByDateReceptionDesc(lu);
    }

    public ContactMessage obtenirParId(Long id) {
        return repository.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Message introuvable")
                );
    }

    public ContactMessage marquerCommeLu(Long id) {
        ContactMessage contact = obtenirParId(id);
        boolean etaitLu = contact.isLu();
        contact.setLu(true);
        ContactMessage m = repository.save(contact);
        if (!etaitLu) journal(ActionAudit.MODIFICATION, m, DonneesAudit.etat("lu", false), DonneesAudit.etat("lu", true));
        return m;
    }

    public void supprimer(Long id) {
        ContactMessage contact = obtenirParId(id);
        repository.delete(contact);
        journal(ActionAudit.SUPPRESSION, contact,
                DonneesAudit.etat("nom", contact.getNom(), "email", contact.getEmail(), "sujet", contact.getSujet()), null);
    }
}
