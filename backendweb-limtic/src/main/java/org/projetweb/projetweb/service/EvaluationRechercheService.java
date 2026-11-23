package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.DocumentDto.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import java.util.*;

@Service
@RequiredArgsConstructor
public class EvaluationRechercheService {
    private final RechercheDocumentService recherche;
    private final JdbcTemplate jdbc;

    public EvaluationResponse evaluer(EvaluationRequest request) {
        if (request.requetes() == null || request.requetes().size() < 30)
            throw new IllegalArgumentException("Le corpus d'évaluation doit contenir au moins 30 requêtes jugées.");
        double ndcg = 0, precision = 0;
        boolean fuite = false;
        for (EvaluationRequest.Cas cas : request.requetes()) {
            if (cas.requete() == null || cas.requete().isBlank() || cas.pertinences() == null)
                throw new IllegalArgumentException(
                        "Chaque cas doit contenir une requête et les jugements de pertinence.");
            List<RechercheDocumentDto.Resultat> hits = recherche.rechercher(cas.requete(), 0, 10).resultats();
            double dcg = 0;
            int pertinents = 0;
            for (int i = 0; i < hits.size(); i++) {
                var h = hits.get(i);
                int rel = cas.pertinences().getOrDefault(h.documentId(), 0);
                if (rel > 0)
                    pertinents++;
                dcg += (Math.pow(2, rel) - 1) / (Math.log(i + 2) / Math.log(2));
                Integer prive = jdbc.queryForObject(
                        "SELECT CASE WHEN statut='PUBLIE' AND visibilite IN ('PUBLIC','PUBLIC_RESUME_SEUL') THEN 0 ELSE 1 END FROM documents WHERE id=?",
                        Integer.class, h.documentId());
                if (prive != null && prive == 1)
                    fuite = true;
            }
            List<Integer> ideal = cas.pertinences().values().stream().sorted(Comparator.reverseOrder()).limit(10)
                    .toList();
            double idcg = 0;
            for (int i = 0; i < ideal.size(); i++)
                idcg += (Math.pow(2, ideal.get(i)) - 1) / (Math.log(i + 2) / Math.log(2));
            ndcg += idcg == 0 ? 0 : dcg / idcg;
            precision += pertinents / 10.0;
        }
        int n = request.requetes().size();
        double nval = ndcg / n, pval = precision / n;
        String conclusion = fuite ? "ÉCHEC : fuite de document non public détectée."
                : "Aucune fuite détectée dans les résultats évalués. Les métriques dépendent des jugements fournis.";
        String rapport = "# Rapport d'évaluation du moteur de recherche\n\n- Requêtes jugées : " + n
                + "\n- nDCG@10 moyen : " + round(nval) + "\n- Précision@10 moyenne : " + round(pval)
                + "\n- Fuite de document non public : " + (fuite ? "OUI" : "NON") + "\n\n" + conclusion
                + "\n\nLes jugements de pertinence sont fournis par l'évaluateur dans la requête POST. Les résultats ne sont pas interprétables sans corpus représentatif.";
        return new EvaluationResponse(n, round(nval), round(pval), fuite, conclusion, rapport);
    }

    private double round(double v) {
        return Math.round(v * 10000.0) / 10000.0;
    }
}
