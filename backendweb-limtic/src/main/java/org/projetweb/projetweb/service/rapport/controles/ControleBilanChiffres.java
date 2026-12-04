package org.projetweb.projetweb.service.rapport.controles;

import org.projetweb.projetweb.model.rapport.ResumeRapport;
import org.projetweb.projetweb.service.rapport.controles.ExtracteurChiffresBilan.Chiffre;
import org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

/**
 * BILAN_CHIFFRES (avertissement, optionnel) : chaque nombre suivi d'un indicateur dans le bilan F2 est égal à la
 * valeur calculée du récapitulatif. Nombres extraits par Ollama ({@link ExtracteurChiffresBilan}) ; sans réponse
 * d'Ollama, le contrôle est sans objet (omis), il ne bloque jamais.
 */
@Component
public class ControleBilanChiffres extends ControlesStandard.Base {

    private final ExtracteurChiffresBilan extracteur;

    public ControleBilanChiffres(ExtracteurChiffresBilan extracteur) {
        super("BILAN_CHIFFRES", Niveau.AVERTISSEMENT, List.of("F2"));
        this.extracteur = extracteur;
    }

    @Override
    public List<Element> evaluer(String section, Contexte ctx) {
        Optional<ResumeRapport> r = ControlesStandard.resume(ctx);
        if (r.isEmpty() || r.get().getBilan() == null || r.get().getBilan().isBlank() || ctx.valeurs() == null) return null;
        Optional<List<Chiffre>> chiffres = extracteur.extraire(r.get().getBilan());
        if (chiffres.isEmpty()) return null;
        return chiffres.get().stream().filter(c -> {
            Long v = ctx.valeurs().get(c.indicateur());
            return v != null && v != c.nombre();
        }).map(c -> {
            LignesRecapitulatif.Ligne l = LignesRecapitulatif.parCle(c.indicateur()).orElseThrow();
            return ControlesStandard.rubrique("« " + c.citation() + " » dans le bilan",
                    "Récapitulatif " + l.code() + " " + l.intitule() + " : " + ctx.valeurs().get(c.indicateur()));
        }).toList();
    }

    @Override
    public String message(int n, String section) {
        return "Le bilan cite " + ControlesStandard.s(n, "chiffre différent", "chiffres différents") + " du récapitulatif";
    }
}
