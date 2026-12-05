package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.service.ModeratorService.NewsService;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/moderateur/news")

public class ModeratorNewsController {

    private final NewsService newsService;
    private final ProprieteContenuService propriete;

    public ModeratorNewsController(NewsService newsService, ProprieteContenuService propriete) {
        this.newsService = newsService;
        this.propriete = propriete;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<News> create(@Valid @RequestBody NewsDto dto,
            @AuthenticationPrincipal Compte author) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(newsService.create(dto, author));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<News> update(@PathVariable Long id,
            @Valid @RequestBody NewsDto dto,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierActualite(id, acteur);
        return ResponseEntity.ok(newsService.update(id, dto, acteur));
    }

    /** Image de couverture (multipart, champ « image ») : l'auteur de l'actualité ou l'administration. */
    @PostMapping(value = "/{id}/image", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public News image(@PathVariable Long id, @RequestParam("image") org.springframework.web.multipart.MultipartFile image,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierActualite(id, acteur);
        return newsService.enregistrerImage(id, image);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Map<String, String>> delete(@PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierActualite(id, acteur);
        newsService.delete(id);

        Map<String, String> response = new HashMap<>();
        response.put("message", "L'actualité a été supprimée avec succès.");

        return ResponseEntity.ok(response);
    }

    /** Validation d'une actualité proposée (administration et directeur). */
    @PutMapping("/{id}/valider")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<News> valider(@PathVariable Long id, @AuthenticationPrincipal Compte validateur) {
        return ResponseEntity.ok(newsService.valider(id, validateur));
    }

    /** Rejet motivé (motif obligatoire, visible par l'auteur). */
    @PutMapping("/{id}/rejeter")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<News> rejeter(@PathVariable Long id, @RequestBody(required = false) Map<String, String> corps,
                                        @AuthenticationPrincipal Compte validateur) {
        return ResponseEntity.ok(newsService.rejeter(id, corps == null ? null : corps.get("motif"), validateur));
    }

    /**
     * Liste : un visiteur (ou un simple utilisateur inscrit) ne voit que les actualités publiées ; un chercheur
     * voit aussi les siennes (brouillon, en attente, rejetée) ; l'administration voit tout. {@code ?statut=}
     * filtre (ex. EN_ATTENTE pour la file de validation).
     */
    @GetMapping
    public ResponseEntity<List<News>> getAll(@AuthenticationPrincipal Compte compte,
                                             @RequestParam(required = false) News.Statut statut) {
        return ResponseEntity.ok(newsService.visiblesPar(compte, statut));
    }
}