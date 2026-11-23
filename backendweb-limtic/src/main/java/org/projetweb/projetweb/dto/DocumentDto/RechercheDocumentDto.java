package org.projetweb.projetweb.dto.DocumentDto;
import java.util.List;
public record RechercheDocumentDto(String requete, List<Resultat> resultats, int page, int taille, long total) {
 public record Resultat(Long documentId, String titre, Integer annee, String auteurs, String extrait, Integer numeroPage, double score) {}
}
