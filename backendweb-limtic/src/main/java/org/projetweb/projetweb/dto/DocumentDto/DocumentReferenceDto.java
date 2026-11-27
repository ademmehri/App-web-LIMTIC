package org.projetweb.projetweb.dto.DocumentDto;

import org.projetweb.projetweb.model.DocumentModel.DocumentReference;

public record DocumentReferenceDto(Long id, Integer ordre, String contenu) {
    public static DocumentReferenceDto from(DocumentReference r) {
        return new DocumentReferenceDto(r.getId(), r.getOrdreReference(), r.getContenu());
    }
}
