
package org.projetweb.projetweb.dto.DocumentDto;

import lombok.Getter;
import lombok.Setter;
import org.projetweb.projetweb.model.DocumentModel.DocumentHistorique;

import java.time.LocalDateTime;

@Getter
@Setter
public class DocumentHistoriqueResponseDto {

    private Long id;
    private String etape;
    private String details;
    private LocalDateTime dateEtape;

    public static DocumentHistoriqueResponseDto from(DocumentHistorique historique) {
        DocumentHistoriqueResponseDto dto = new DocumentHistoriqueResponseDto();

        dto.setId(historique.getId());
        dto.setEtape(historique.getEtape());
        dto.setDetails(historique.getDetails());
        dto.setDateEtape(historique.getDateEtape());

        return dto;
    }
}
