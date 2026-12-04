package org.projetweb.projetweb.service.rapport.controles;

import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.*;
import org.projetweb.projetweb.model.rapport.ControleIgnore;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Contexte;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Element;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Niveau;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Resultat;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Exécute les contrôles comme {@code runChecks} du front : une règle × une rubrique = un résultat (REUSSI, ECHEC
 * ou IGNORE) ; un contrôle sans objet est omis. Compteurs : contrôles en échec par niveau (un avertissement ignoré
 * n'est pas compté). Un contrôle bloquant ne s'ignore jamais.
 */
@Service
public class ControlesRapportService {

    private final List<ControleRapport> controles;

    public ControlesRapportService(List<ControleRapport> controles) {
        List<ControleRapport> l = new ArrayList<>(controles);
        l.sort(Comparator.comparingInt(c -> {
            int i = ControleRapport.ORDRE.indexOf(c.code());
            return i < 0 ? Integer.MAX_VALUE : i;
        }));
        this.controles = List.copyOf(l);
    }

    public List<ControleRapport> controles() {
        return controles;
    }

    public Optional<ControleRapport> controle(String code) {
        return controles.stream().filter(c -> c.code().equals(code)).findFirst();
    }

    /** Tous les contrôles ; {@code bloquantsSeulement} : sans les avertissements (passage d'étape). */
    public List<Resultat> executer(Contexte ctx, boolean bloquantsSeulement) {
        Map<String, ControleIgnore> ignores = new HashMap<>();
        if (ctx.campagne() != null) ctx.campagne().getControlesIgnores().forEach(i -> ignores.put(i.getControleId(), i));
        List<Resultat> out = new ArrayList<>();
        for (ControleRapport c : controles) {
            if (bloquantsSeulement && c.niveau() != Niveau.BLOQUANT) continue;
            for (String section : c.sections()) {
                List<Element> elements = c.evaluer(section, ctx);
                if (elements == null) continue;
                String id = c.code() + ":" + section;
                ControleIgnore ig = c.niveau() == Niveau.AVERTISSEMENT && !elements.isEmpty() ? ignores.get(id) : null;
                String etat = elements.isEmpty() ? "REUSSI" : ig != null ? "IGNORE" : "ECHEC";
                out.add(new Resultat(id, c.code(), c.niveau(), section, etat,
                        elements.isEmpty() ? "" : c.message(elements.size(), section), elements,
                        ig == null ? null : new Ignore(ig.getMotif(), ig.getPar(), ig.getLe())));
            }
        }
        return out;
    }

    public long bloquants(Contexte ctx) {
        return executer(ctx, true).stream().filter(Resultat::echec).count();
    }

    public DetailControles detail(Contexte ctx) {
        List<Resultat> r = executer(ctx, false);
        long bloquants = r.stream().filter(x -> x.echec() && x.niveau() == Niveau.BLOQUANT).count();
        long avertissements = r.stream().filter(x -> x.echec() && x.niveau() == Niveau.AVERTISSEMENT).count();
        long reussis = r.stream().filter(x -> x.etat().equals("REUSSI")).count();
        long ignores = r.stream().filter(x -> x.etat().equals("IGNORE")).count();
        return new DetailControles(ctx.annee(), LocalDateTime.now(), bloquants, avertissements, reussis, ignores,
                r.stream().map(x -> new ResultatControle(x.id(), x.code(), x.niveau().name(), x.section(), x.etat(),
                        x.message(), x.elements().stream().map(e -> new ElementControle(e.libelle(), e.detail(), e.ligne())).toList(),
                        x.ignore())).toList());
    }
}
