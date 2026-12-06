
package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class DocumentProcessingService {

    private final DocumentService documentService;
    private final DocumentExtractionService extractionService;
    private final RechercheDocumentService rechercheDocumentService;
    private final org.projetweb.projetweb.service.ia.DocumentsIaService documentsIa;

    @Async
    public void traiterAsync(Long documentId) {

        try {

            log.info(
                "Début du traitement du document {}",
                documentId
            );

            if (!documentService.peutEtreTraite(documentId)) {

                log.warn(
                    "Traitement ignoré pour le document {} : statut incompatible.",
                    documentId
                );

                return;
            }

            // Passage au statut EN_TRAITEMENT.
            documentService.marquerEnTraitement(documentId);

            // B-06 : extraction complète du PDF.
            extractionService.extraireEtEnregistrer(documentId);

            // L'indexation par l'IA (recherche par le sens, documents similaires) est facultative :
            // si Ollama ne répond pas, le document passe quand même « à vérifier » et sera indexé plus tard.
            try {
                rechercheDocumentService.indexerPassages(documentId);
            } catch (Exception e) {
                log.warn("Indexation du document {} reportée : {}", documentId, e.getMessage());
                documentService.noter(documentId, "INDEXATION_REPORTEE",
                        "L'IA n'a pas pu indexer le texte : nouvel essai automatique plus tard.");
            }

            // Point 1 : l'IA complète les champs que l'extraction a laissés vides (à vérifier avant publication).
            documentsIa.completerChampsVides(documentId);

            // Passage au statut A_VERIFIER.
            documentService.marquerAVerifier(documentId);

            log.info(
                "Document {} extrait et prêt pour vérification.",
                documentId
            );

        } catch (Exception e) {

            log.error(
                "Échec du traitement du document {}",
                documentId,
                e
            );

            try {

                documentService.marquerEchec(
                    documentId,
                    e.getMessage() == null
                        ? "Erreur inconnue"
                        : e.getMessage()
                );

            } catch (Exception erreurHistorique) {

                log.error(
                    "Impossible d'enregistrer l'échec du document {}",
                    documentId,
                    erreurHistorique
                );
            }
        }
    }
}
