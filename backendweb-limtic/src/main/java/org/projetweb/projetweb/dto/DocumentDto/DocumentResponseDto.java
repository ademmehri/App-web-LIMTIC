
package org.projetweb.projetweb.dto.DocumentDto;

import lombok.Getter;
import lombok.Setter;
import org.projetweb.projetweb.model.DocumentModel.Document;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
public class DocumentResponseDto {

    private Long id;
    private String titre;
    private String auteurs;
    private Integer annee;
    private String doi;
    private String resumeFr;
    private String resumeEn;
    private String motsCles;
    private String langue;
    private Long publicationId;
    private String statut;
    private String visibilite;
    private LocalDateTime dateCreation;
    private LocalDateTime dateModification;
    private LocalDateTime dateFinEmbargo;

    private List<DocumentFichierResponseDto> fichiers;
    private List<DocumentHistoriqueResponseDto> historique;

    public static DocumentResponseDto from(Document document) {
        DocumentResponseDto dto = new DocumentResponseDto();

        dto.setId(document.getId());
        dto.setTitre(document.getTitre());
        dto.setAuteurs(document.getAuteurs());
        dto.setAnnee(document.getAnnee());
        dto.setDoi(document.getDoi());
        dto.setResumeFr(document.getResumeFr());
        dto.setResumeEn(document.getResumeEn());
        dto.setMotsCles(document.getMotsCles());
        dto.setLangue(document.getLangue());
        dto.setPublicationId(document.getPublication() == null ? null : document.getPublication().getId());
        dto.setDateFinEmbargo(document.getDateFinEmbargo());
        dto.setStatut(document.getStatut().name());
        dto.setVisibilite(document.getVisibilite().name());

        dto.setDateCreation(document.getDateCreation());
        dto.setDateModification(document.getDateModification());

        dto.setFichiers(
                document.getFichiers().stream()
                        .map(DocumentFichierResponseDto::from)
                        .toList());

        dto.setHistorique(
                document.getHistorique().stream()
                        .map(DocumentHistoriqueResponseDto::from)
                        .toList());

        return dto;
    }
}
