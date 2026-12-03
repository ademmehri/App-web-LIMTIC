package org.projetweb.projetweb.dto.PublicationDtos;

import java.util.List;

/** Page de résultats sérialisable (évite d'exposer PageImpl). */
public record PageResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
