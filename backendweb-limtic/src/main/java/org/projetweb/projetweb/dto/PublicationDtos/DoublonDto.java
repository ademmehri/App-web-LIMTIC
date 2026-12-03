package org.projetweb.projetweb.dto.PublicationDtos;

/** Publication susceptible d'être un doublon (même DOI ou même titre normalisé). */
public record DoublonDto(Long id, String titre, int anneePublication, String doi, String motif) {
}
