
package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;

import org.projetweb.projetweb.dto.ModeratorDto.EventDto;
import org.projetweb.projetweb.dto.ModeratorDto.EventResponseDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.service.ModeratorService.EventService;
import org.projetweb.projetweb.service.ProprieteContenuService;

import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/moderateur/events")
public class ModeratorEventController {

    private final EventService eventService;
    private final ProprieteContenuService propriete;

    public ModeratorEventController(EventService eventService, ProprieteContenuService propriete) {
        this.eventService = eventService;
        this.propriete = propriete;
    }

    // Créer un événement
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<EventResponseDto> create(
            @Valid @RequestBody EventDto dto,
            @AuthenticationPrincipal Compte author) {

        Event event = eventService.create(dto, author);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new EventResponseDto(event));
    }

    // Modifier un événement
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<EventResponseDto> update(
            @PathVariable Long id,
            @Valid @RequestBody EventDto dto,
            @AuthenticationPrincipal Compte acteur) {

        propriete.verifierEvenement(id, acteur);
        Event event = eventService.update(id, dto);

        return ResponseEntity.ok(new EventResponseDto(event));
    }

    // Supprimer un événement
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Map<String, String>> delete(
            @PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {

        propriete.verifierEvenement(id, acteur);
        eventService.delete(id);

        Map<String, String> response = new HashMap<>();
        response.put("message", "L'événement a été supprimé avec succès.");
        response.put("status", "success");

        return ResponseEntity.ok(response);
    }

    // Récupérer tous les événements
    @GetMapping
    public ResponseEntity<List<EventResponseDto>> getAll() {

        List<EventResponseDto> events = eventService.findAll()
                .stream()
                .map(EventResponseDto::new)
                .toList();

        return ResponseEntity.ok(events);
    }

    // Récupérer un événement par ID
    @GetMapping("/{id}")
    public ResponseEntity<EventResponseDto> getById(
            @PathVariable Long id) {

        Event event = eventService.findById(id);

        return ResponseEntity.ok(new EventResponseDto(event));
    }

    // Filtrer par statut
    @GetMapping("/status/{status}")
    public ResponseEntity<List<EventResponseDto>> getByStatus(
            @PathVariable Event.EventStatus status) {

        List<EventResponseDto> events = eventService.findByStatus(status)
                .stream()
                .map(EventResponseDto::new)
                .toList();

        return ResponseEntity.ok(events);
    }

    // Filtrer par type
    @GetMapping("/type/{type}")
    public ResponseEntity<List<EventResponseDto>> getByType(
            @PathVariable Event.EventType type) {

        List<EventResponseDto> events = eventService.findByType(type)
                .stream()
                .map(EventResponseDto::new)
                .toList();

        return ResponseEntity.ok(events);
    }

    // Rechercher par titre
    @GetMapping("/search")
    public ResponseEntity<List<EventResponseDto>> search(
            @RequestParam String title) {

        List<EventResponseDto> events = eventService.searchByTitle(title)
                .stream()
                .map(EventResponseDto::new)
                .toList();

        return ResponseEntity.ok(events);
    }

    // Téléverser ou remplacer le programme PDF
    @PostMapping(
            value = "/{id}/program",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<EventResponseDto> uploadProgram(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal Compte acteur) {

        propriete.verifierEvenement(id, acteur);
        Event event = eventService.uploadProgramPdf(id, file);

        return ResponseEntity.ok(new EventResponseDto(event));
    }

    // Télécharger le programme PDF
    @GetMapping("/{id}/program")
    public ResponseEntity<Resource> downloadProgram(
            @PathVariable Long id) throws Exception {

        Event event = eventService.findById(id);
        Path path = eventService.getProgramPdfPath(id);

        Resource resource = new UrlResource(path.toUri());

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + event.getProgramPdfName() + "\""
                )
                .body(resource);
    }

    // Supprimer uniquement le programme PDF
    @DeleteMapping("/{id}/program")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Map<String, String>> deleteProgram(
            @PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {

        propriete.verifierEvenement(id, acteur);
        eventService.deleteProgramPdf(id);

        Map<String, String> response = new HashMap<>();
        response.put("message", "Programme PDF supprimé avec succès.");
        response.put("status", "success");

        return ResponseEntity.ok(response);
    }
}
