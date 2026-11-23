
package org.projetweb.projetweb.service.ModeratorService;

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

    public ContactService(
            ContactMessageRepository repository,
            CaptchaService captchaService) {
        this.repository = repository;
        this.captchaService = captchaService;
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
        contact.setLu(true);
        return repository.save(contact);
    }

    public void supprimer(Long id) {
        ContactMessage contact = obtenirParId(id);
        repository.delete(contact);
    }
}
