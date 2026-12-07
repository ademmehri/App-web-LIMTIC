
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ModeratorDto.EventDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;

@Service
public class EventService {

    private final EventRepository eventRepository;

    @Value("${application.upload.events-path:./uploads/events}")
    private String uploadDirectory;

    private final AuditService audit;

    private final org.projetweb.projetweb.repository.ModeratorRepository.GalleryRepository galleryRepository;

    public EventService(EventRepository eventRepository, AuditService audit,
                        org.projetweb.projetweb.repository.ModeratorRepository.GalleryRepository galleryRepository) {
        this.eventRepository = eventRepository;
        this.audit = audit;
        this.galleryRepository = galleryRepository;
    }

    /** État journalisé d'un événement (champs du formulaire). */
    static java.util.Map<String, Object> etat(Event e) {
        return DonneesAudit.etat("title", e.getTitle(), "type", e.getType(), "startDate", e.getStartDate(),
                "endDate", e.getEndDate(), "location", e.getLocation(), "description", e.getDescription(),
                "speakers", e.getSpeakers(), "programme", e.getProgramPdfName());
    }

    private void journal(ActionAudit action, Event e, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.EVENEMENT, e.getId(), e.getTitle()).avant(avant).apres(apres));
    }

    // Création d'un événement
    @Transactional
    public Event create(EventDto dto, Compte author) {

        validateDates(dto);

        Event event = new Event();

        event.setTitle(dto.getTitle());
        event.setType(dto.getType());
        event.setStartDate(dto.getStartDate());
        event.setEndDate(dto.getEndDate());
        event.setLocation(dto.getLocation());
        event.setDescription(dto.getDescription());
        event.setSpeakers(dto.getSpeakers());
        appliquerCouverture(event, dto);
        event.setAuthor(author);

        event.updateStatus();

        Event cree = eventRepository.save(event);
        journal(ActionAudit.CREATION, cree, null, etat(cree));
        return cree;
    }

    // Modification d'un événement
    @Transactional
    public Event update(Long id, EventDto dto) {

        validateDates(dto);

        Event event = findById(id);
        java.util.Map<String, Object> avant = etat(event);

        event.setTitle(dto.getTitle());
        event.setType(dto.getType());
        event.setStartDate(dto.getStartDate());
        event.setEndDate(dto.getEndDate());
        event.setLocation(dto.getLocation());
        event.setDescription(dto.getDescription());
        event.setSpeakers(dto.getSpeakers());
        appliquerCouverture(event, dto);

        event.updateStatus();

        Event modifie = eventRepository.save(event);
        journal(ActionAudit.MODIFICATION, modifie, avant, etat(modifie));
        return modifie;
    }

    /** Photo de la galerie, avec ou sans l'adresse du serveur devant. */
    private static final java.util.regex.Pattern PHOTO =
            java.util.regex.Pattern.compile("^(?:https?://[^/\\s]+)?(/api/moderateur/gallery/image/\\d+)$");

    /**
     * Couverture : une photo de la galerie (enregistrée sans l'adresse du serveur) ; null ou vide la retire.
     * Toute autre adresse est refusée.
     */
    static void appliquerCouverture(Event event, EventDto dto) {
        String url = dto.getImageUrl() == null ? "" : dto.getImageUrl().trim();
        if (url.isEmpty()) {
            event.setImageUrl(null);
            event.setImageAlt(null);
            return;
        }
        java.util.regex.Matcher m = PHOTO.matcher(url);
        if (!m.matches()) throw new IllegalArgumentException("Image de couverture : choisissez une photo de la galerie de l'événement.");
        event.setImageUrl(m.group(1));
        String alt = dto.getImageAlt() == null ? "" : dto.getImageAlt().trim();
        event.setImageAlt(alt.isEmpty() ? null : alt);
    }

    // Suppression d'un événement et de son PDF
    @Transactional
    public void delete(Long id) {

        Event event = findById(id);

        deletePhysicalFile(event.getProgramPdfPath());
        // Photos de l'événement (BUG-22) : conservées dans la galerie générale
        galleryRepository.detacherDeLEvenement(id);

        eventRepository.delete(event);
        journal(ActionAudit.SUPPRESSION, event, etat(event), null);
    }

    // Récupérer tous les événements
    public List<Event> findAll() {
        return eventRepository.findAll();
    }

    // Récupérer un événement par son ID
    public Event findById(Long id) {
        return eventRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Événement introuvable avec ID : " + id));
    }

    // Filtrer par statut
    public List<Event> findByStatus(Event.EventStatus status) {
        return eventRepository.findByStatus(status);
    }

    // Filtrer par type
    public List<Event> findByType(Event.EventType type) {
        return eventRepository.findByType(type);
    }

    // Rechercher par titre
    public List<Event> searchByTitle(String title) {
        return eventRepository.findByTitleContainingIgnoreCase(title);
    }

    // Ajouter ou remplacer le programme PDF
    @Transactional
    public Event uploadProgramPdf(Long id, MultipartFile file) {

        Event event = findById(id);

        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException(
                    "Veuillez sélectionner un fichier PDF.");
        }

        if (file.getSize() > 20 * 1024 * 1024) {
            throw new IllegalArgumentException(
                    "Le fichier ne doit pas dépasser 20 MB.");
        }

        String originalName = StringUtils.cleanPath(file.getOriginalFilename());

        if (!originalName.toLowerCase().endsWith(".pdf")) {
            throw new IllegalArgumentException(
                    "Seuls les fichiers PDF sont acceptés.");
        }

        String contentType = file.getContentType();

        if (contentType != null
                && !contentType.equalsIgnoreCase("application/pdf")) {
            throw new IllegalArgumentException(
                    "Le fichier doit être au format PDF.");
        }

        try {
            Path directory = Paths.get(uploadDirectory)
                    .toAbsolutePath()
                    .normalize();

            Files.createDirectories(directory);

            String storedName = UUID.randomUUID() + ".pdf";
            Path destination = directory.resolve(storedName);

            Files.copy(
                    file.getInputStream(),
                    destination,
                    StandardCopyOption.REPLACE_EXISTING);

            // Supprimer l'ancien fichier après la sauvegarde du nouveau
            deletePhysicalFile(event.getProgramPdfPath());

            event.setProgramPdfPath(destination.toString());
            event.setProgramPdfName(
                    Paths.get(originalName).getFileName().toString());

            return eventRepository.save(event);

        } catch (IOException e) {
            throw new RuntimeException(
                    "Erreur lors de l'enregistrement du PDF.", e);
        }
    }

    // Récupérer le chemin du programme PDF
    public Path getProgramPdfPath(Long id) {

        Event event = findById(id);

        if (event.getProgramPdfPath() == null) {
            throw new RuntimeException(
                    "Cet événement ne possède pas de programme PDF.");
        }

        Path path = Paths.get(event.getProgramPdfPath());

        if (!Files.exists(path)) {
            throw new RuntimeException("Le fichier PDF est introuvable.");
        }

        return path;
    }

    // Supprimer uniquement le programme PDF
    @Transactional
    public void deleteProgramPdf(Long id) {

        Event event = findById(id);

        if (event.getProgramPdfPath() == null) {
            throw new RuntimeException(
                    "Cet événement ne possède pas de programme PDF.");
        }

        deletePhysicalFile(event.getProgramPdfPath());

        event.setProgramPdfPath(null);
        event.setProgramPdfName(null);

        eventRepository.save(event);
    }

    // Supprimer physiquement un fichier
    private void deletePhysicalFile(String filePath) {

        if (filePath == null || filePath.isBlank()) {
            return;
        }

        try {
            Files.deleteIfExists(Paths.get(filePath));
        } catch (IOException e) {
            throw new RuntimeException(
                    "Impossible de supprimer le fichier PDF.", e);
        }
    }

    // Vérifier la cohérence des dates
    private void validateDates(EventDto dto) {

        if (dto.getEndDate().isBefore(dto.getStartDate())) {
            throw new IllegalArgumentException(
                    "La date de fin doit être postérieure à la date de début.");
        }
    }
}
