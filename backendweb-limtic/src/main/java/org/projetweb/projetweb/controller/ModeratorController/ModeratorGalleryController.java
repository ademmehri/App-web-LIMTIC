
package org.projetweb.projetweb.controller.ModeratorController;

import org.projetweb.projetweb.dto.ModeratorDto.GalleryPhotoDto;
import org.projetweb.projetweb.model.ModeratorModel.GalleryPhoto;
import org.projetweb.projetweb.service.ModeratorService.GalleryService;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;

@RestController
@RequestMapping("/api/moderateur/gallery")
public class ModeratorGalleryController {

    private final GalleryService galleryService;

    public ModeratorGalleryController(GalleryService galleryService) {
        this.galleryService = galleryService;
    }

    /** Toutes les photos, ou celles d'un événement ({@code ?evenement=}, BUG-22). */
    @GetMapping
    public List<GalleryPhotoDto> obtenirPhotos(@RequestParam(value = "evenement", required = false) Long evenement) {
        return evenement == null ? galleryService.obtenirToutesLesPhotos() : galleryService.photosDeLEvenement(evenement);
    }

    @PostMapping("/upload")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public List<GalleryPhotoDto> ajouterPhotos(
            @RequestParam("fichiers") List<MultipartFile> fichiers,
            @RequestParam(value = "legendes", required = false) List<String> legendes,
            @RequestParam(value = "ordres", required = false) List<Integer> ordres,
            @RequestParam(value = "evenementId", required = false) Long evenementId
    ) throws IOException {
        return galleryService.ajouterPhotos(fichiers, legendes, ordres, evenementId);
    }

    @GetMapping("/image/{id}")
    public ResponseEntity<Resource> afficherImage(@PathVariable Long id) throws IOException {
        GalleryPhoto photo = galleryService.obtenirPhotoEntite(id);
        Path chemin = Paths.get(photo.getFilePath()).toAbsolutePath().normalize();
        Resource resource = new UrlResource(chemin.toUri());

        if (!resource.exists() || !resource.isReadable()) {
            return ResponseEntity.notFound().build();
        }

        String nom = photo.getFileName().toLowerCase();
        MediaType type = nom.endsWith(".png") ? MediaType.IMAGE_PNG :
                nom.endsWith(".webp") ? MediaType.parseMediaType("image/webp") :
                MediaType.IMAGE_JPEG;

        return ResponseEntity.ok()
                .contentType(type)
                .body(resource);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public GalleryPhotoDto modifierPhoto(
            @PathVariable Long id,
            @RequestParam(required = false) String legende,
            @RequestParam(required = false) Integer ordre) {
        return galleryService.modifierPhoto(id, legende, ordre);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Void> supprimerPhoto(@PathVariable Long id) throws IOException {
        galleryService.supprimerPhoto(id);
        return ResponseEntity.noContent().build();
    }
}
