
package org.projetweb.projetweb.dto.DocumentDto;

import lombok.Getter;
import lombok.Setter;
import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;

import java.time.LocalDateTime;

@Getter
@Setter
public class DocumentFichierResponseDto {

    private Long id;
    private String nomOriginal;
    private String typeMimeReel;
    private Long taille;
    private LocalDateTime dateTeleversement;

    public static DocumentFichierResponseDto from(DocumentFichier fichier) {
        DocumentFichierResponseDto dto = new DocumentFichierResponseDto();

        dto.setId(fichier.getId());
        dto.setNomOriginal(fichier.getNomOriginal());
        dto.setTypeMimeReel(fichier.getTypeMimeReel());
        dto.setTaille(fichier.getTaille());
        dto.setDateTeleversement(fichier.getDateTeleversement());

        return dto;
    }
}
