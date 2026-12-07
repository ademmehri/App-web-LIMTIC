
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.dto.ModeratorDto.GalleryPhotoDto;
import org.projetweb.projetweb.model.ModeratorModel.GalleryPhoto;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.GalleryRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.*;
import java.util.*;

@Service
public class GalleryService {

    private final GalleryRepository galleryRepository;
    private final EventRepository eventRepository;

    @Value("${application.upload.gallery-path:./uploads/gallery}")
    private String uploadPath;

    public GalleryService(GalleryRepository galleryRepository, EventRepository eventRepository) {
        this.galleryRepository = galleryRepository;
        this.eventRepository = eventRepository;
    }

    /** Photos d'un événement (BUG-22), dans l'ordre d'affichage. */
    public List<GalleryPhotoDto> photosDeLEvenement(Long evenementId) {
        return galleryRepository.findByEventIdOrderByDisplayOrderAscCreatedAtAsc(evenementId)
                .stream()
                .map(this::convertirEnDto)
                .toList();
    }

    public List<GalleryPhotoDto> obtenirToutesLesPhotos() {
        return galleryRepository.findAllByOrderByDisplayOrderAscCreatedAtDesc()
                .stream()
                .map(this::convertirEnDto)
                .toList();
    }

    public List<GalleryPhotoDto> ajouterPhotos(
            List<MultipartFile> fichiers,
            List<String> legendes,
            List<Integer> ordres) throws IOException {
        return ajouterPhotos(fichiers, legendes, ordres, null);
    }

    /** Ajout de photos, rattachées à un événement existant si {@code evenementId} est donné (BUG-22). */
    public List<GalleryPhotoDto> ajouterPhotos(
            List<MultipartFile> fichiers,
            List<String> legendes,
            List<Integer> ordres,
            Long evenementId) throws IOException {

        if (fichiers == null || fichiers.isEmpty()) {
            throw new IllegalArgumentException("Aucune image sélectionnée.");
        }
        if (evenementId != null && !eventRepository.existsById(evenementId)) {
            throw new IllegalArgumentException("Événement inconnu : " + evenementId + ".");
        }

        Path dossier = Paths.get(uploadPath).toAbsolutePath().normalize();
        Files.createDirectories(dossier);

        List<GalleryPhotoDto> resultats = new ArrayList<>();

        for (int i = 0; i < fichiers.size(); i++) {
            MultipartFile fichier = fichiers.get(i);

            if (fichier == null || fichier.isEmpty()) {
                throw new IllegalArgumentException("Un fichier est vide.");
            }

            String extension = StringUtils.getFilenameExtension(fichier.getOriginalFilename());
            if (extension == null ||
                    !List.of("jpg", "jpeg", "png", "webp").contains(extension.toLowerCase())) {
                throw new IllegalArgumentException("Format non autorisé : " + fichier.getOriginalFilename());
            }

            String type = fichier.getContentType();
            if (type == null || !List.of("image/jpeg", "image/png", "image/webp").contains(type)) {
                throw new IllegalArgumentException("Le fichier doit être une image JPG, PNG ou WEBP.");
            }

            String nomFichier = UUID.randomUUID() + "." + extension.toLowerCase();
            Path destination = dossier.resolve(nomFichier).normalize();

            if (!destination.startsWith(dossier)) {
                throw new IllegalArgumentException("Nom de fichier invalide.");
            }

            Files.copy(fichier.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);

            GalleryPhoto photo = new GalleryPhoto();
            photo.setFileName(nomFichier);
            photo.setFilePath(destination.toString());
            photo.setCaption(legendes != null && i < legendes.size() ? legendes.get(i) : "");
            photo.setDisplayOrder(ordres != null && i < ordres.size() && ordres.get(i) != null
                    ? ordres.get(i) : i);
            photo.setEventId(evenementId);

            resultats.add(convertirEnDto(galleryRepository.save(photo)));
        }

        return resultats;
    }

    public GalleryPhoto obtenirPhotoEntite(Long id) {
        return galleryRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Photo introuvable."));
    }

    public GalleryPhotoDto modifierPhoto(Long id, String legende, Integer ordre) {
        GalleryPhoto photo = obtenirPhotoEntite(id);

        if (legende != null) {
            photo.setCaption(legende);
        }

        if (ordre != null) {
            photo.setDisplayOrder(ordre);
        }

        return convertirEnDto(galleryRepository.save(photo));
    }

    public void supprimerPhoto(Long id) throws IOException {
        GalleryPhoto photo = obtenirPhotoEntite(id);

        Path chemin = Paths.get(photo.getFilePath()).toAbsolutePath().normalize();
        Files.deleteIfExists(chemin);

        galleryRepository.delete(photo);
        // La photo servait peut-être de couverture à un événement
        eventRepository.retirerCouverture("/api/moderateur/gallery/image/" + id);
    }

    private GalleryPhotoDto convertirEnDto(GalleryPhoto photo) {
        GalleryPhotoDto dto = new GalleryPhotoDto(
                photo.getId(),
                photo.getFileName(),
                photo.getCaption(),
                photo.getDisplayOrder(),
                photo.getCreatedAt(),
                "/api/moderateur/gallery/image/" + photo.getId()
        );
        dto.setEvenementId(photo.getEventId());
        return dto;
    }
}
