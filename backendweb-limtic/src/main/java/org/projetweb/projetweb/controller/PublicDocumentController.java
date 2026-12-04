package org.projetweb.projetweb.controller;

import org.projetweb.projetweb.service.DocumentGestionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** GET /api/public/documents/{id} : fiche publique d'un document (page /documents/{id} du site), 404 sinon. */
@RestController
public class PublicDocumentController {

    private final DocumentGestionService gestion;

    public PublicDocumentController(DocumentGestionService gestion) {
        this.gestion = gestion;
    }

    @GetMapping("/api/public/documents/{id}")
    public DocumentGestionService.FichePublique fiche(@PathVariable Long id) {
        return gestion.fichePublique(id);
    }
}
