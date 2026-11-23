
package org.projetweb.projetweb.dto.DocumentDto;

import lombok.Getter;
import lombok.Setter;

import org.projetweb.projetweb.model.DocumentModel.DocumentPage;

@Getter
@Setter
public class DocumentPageResponseDto {

    private Long id;
    private Integer numeroPage;
    private String contenu;

    public static DocumentPageResponseDto from(DocumentPage page) {

        DocumentPageResponseDto dto = new DocumentPageResponseDto();

        dto.setId(page.getId());
        dto.setNumeroPage(page.getNumeroPage());
        dto.setContenu(page.getContenu());

        return dto;
    }
}
