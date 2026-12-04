package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Ligne;
import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.rapport.BudgetRapport;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.ResumeRapport;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.projetweb.projetweb.service.rapport.LignesRapportService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.projetweb.projetweb.service.rapport.Rubriques;
import org.projetweb.projetweb.service.rapport.generation.DonneesDocument.*;
import org.projetweb.projetweb.service.rapport.recapitulatif.CalculRecapitulatif;
import org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.projetweb.projetweb.service.site.ParametresService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Construit le contenu figé du rapport ({@link DonneesDocument}) et l'aperçu (ReportPreviewData) à partir des
 * lignes validées de l'année. Le CIN est masqué (« •••• 1234 ») sauf demande explicite (directeur).
 */
@Service
@Transactional
public class ConstructeurDocument {

    private static final Map<String, String> PARTIES = Map.of("I", "I. Effectifs",
            "II", "II. Production scientifique et formation", "III", "III. Ouverture");

    private final LignesRapportService lignes;
    private final RecapitulatifService recapitulatif;
    private final ParametresService parametres;

    public ConstructeurDocument(LignesRapportService lignes, RecapitulatifService recapitulatif,
                                ParametresService parametres) {
        this.lignes = lignes;
        this.recapitulatif = recapitulatif;
        this.parametres = parametres;
    }

    /** CIN masqué : quatre derniers chiffres seulement. */
    public static String masquer(String cin) {
        if (cin == null || cin.isBlank()) return cin;
        String c = cin.trim();
        return "•••• " + (c.length() > 4 ? c.substring(c.length() - 4) : c);
    }

    public DonneesDocument construire(int annee, boolean finale, boolean avecCin, Compte auteur) {
        CampagneRapport campagne = lignes.campagne(annee);
        Map<String, List<Source>> toutes = lignes.toutes(annee);

        List<Rubrique> rubriques = new ArrayList<>();
        Resume resume = null;
        List<LigneBudget> budget = new ArrayList<>();
        for (Rubriques.Rubrique def : Rubriques.toutes()) {
            if (def.code().equals("F1")) continue;
            List<Source> validees = toutes.getOrDefault(def.code(), List.of()).stream()
                    .filter(CalculRecapitulatif::validee).toList();
            if (def.code().equals("F2")) {
                resume = validees.stream().map(Source::entite).filter(ResumeRapport.class::isInstance)
                        .map(ResumeRapport.class::cast).findFirst()
                        .map(r -> new Resume(nz(r.getHistorique()), nz(r.getThematiques()), nz(r.getBilan()))).orElse(null);
            }
            if (def.code().equals("F18")) {
                validees.stream().map(Source::entite).filter(BudgetRapport.class::isInstance).map(BudgetRapport.class::cast)
                        .findFirst().ifPresent(b -> b.getLignes().forEach(l -> budget.add(
                                new LigneBudget(l.getRubrique(), l.getAlloue(), l.getEngage(), l.reliquat()))));
            }
            List<Map<String, String>> l = new ArrayList<>();
            for (Source s : validees) l.add(cellules(s.cellules(), avecCin));
            rubriques.add(new Rubrique(def.code(), numero(def.code()), def.titre(), campagne.estNeant(def.code()),
                    def.colonnes(), l));
        }

        RecapitulatifService.Calcul calcul = recapitulatif.calculer(annee, toutes);
        Map<String, List<LigneRecap>> parPartie = new LinkedHashMap<>();
        for (LignesRecapitulatif.Ligne l : LignesRecapitulatif.TOUTES) {
            parPartie.computeIfAbsent(l.partie(), k -> new ArrayList<>()).add(new LigneRecap(l.code(), l.intitule(),
                    calcul.valeurs().get(l.cle()), calcul.precedent() == null ? null : calcul.precedent().get(l.cle())));
        }
        List<PartieRecap> recap = parPartie.entrySet().stream()
                .map(e -> new PartieRecap(PARTIES.get(e.getKey()), e.getValue())).toList();

        return new DonneesDocument(annee, finale, avecCin, LocalDateTime.now(), JournalRapport.nomAffiche(auteur),
                identite(toutes), resume, rubriques, budget, recap);
    }

    /** Page de garde : identité du site (F1), acronyme, fonction du chef et logo. */
    Map<String, String> identite(Map<String, List<Source>> toutes) {
        Map<String, String> id = new LinkedHashMap<>();
        toutes.getOrDefault("F1", List.of()).stream().findFirst().ifPresent(s -> id.putAll(s.cellules()));
        ParametresDtos.Identite i = parametres.identite();
        id.putIfAbsent("denomination", i.nom());
        id.putIfAbsent("code", i.code());
        id.putIfAbsent("etablissement", i.etablissement());
        id.putIfAbsent("universite", i.universite());
        id.put("acronyme", i.acronyme());
        id.put("fonction", "Directeur du laboratoire");
        id.put("logo", parametres.logos().clair());
        return id;
    }

    // ─── Aperçu (GET /api/report/{year}/preview) ───────────────────────────

    /** ReportPreviewData : lignes validées au format SectionRow, CIN masqué sauf {@code avecCin}. */
    public Map<String, Object> apercu(int annee, boolean avecCin, Compte moi) {
        lignes.campagne(annee);
        Map<String, List<Source>> toutes = lignes.toutes(annee);
        LignesRapportService.Contexte ctx = lignes.contexte(annee, moi);
        DonneesDocument d = construire(annee, false, avecCin, moi);

        List<Map<String, Object>> sections = new ArrayList<>();
        LocalDateTime miseAJour = null;
        for (Rubriques.Rubrique def : Rubriques.toutes()) {
            if (def.code().equals("F1")) continue;
            List<Ligne> l = new ArrayList<>();
            for (Source s : toutes.getOrDefault(def.code(), List.of())) {
                if (!CalculRecapitulatif.validee(s)) continue;
                Ligne x = lignes.ligne(s, ctx);
                l.add(new Ligne(x.id(), x.code(), x.intitule(), cellules(x.cellules(), avecCin),
                        x.valeurs() == null ? null : cellules(x.valeurs(), avecCin), x.etat(), x.auteur(), x.creeLe(),
                        x.soumisLe(), x.validePar(), x.valideLe(), x.motif(), x.mienne(), x.origine(), x.pieceJointe(),
                        x.annee()));
                if (x.valideLe() != null && (miseAJour == null || x.valideLe().isAfter(miseAJour))) miseAJour = x.valideLe();
            }
            Map<String, Object> sec = new LinkedHashMap<>();
            sec.put("code", def.code());
            sec.put("neant", d.rubrique(def.code()).neant());
            sec.put("lignes", l);
            sections.add(sec);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("annee", annee);
        out.put("miseAJour", miseAJour);
        out.put("identite", d.identite());
        out.put("resume", d.resume());
        out.put("sections", sections);
        out.put("budget", d.budget().stream().map(b -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("rubrique", b.rubrique());
            m.put("alloue", b.alloue());
            m.put("engage", b.engage());
            m.put("reliquat", b.reliquat());
            return m;
        }).toList());
        out.put("recapitulatif", recapitulatif.recapitulatif(annee).lignes());
        out.put("avecCin", avecCin);
        return out;
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    static String numero(String code) {
        return String.valueOf(Rubriques.ORDRE.indexOf(code) + 1);
    }

    private static Map<String, String> cellules(Map<String, String> c, boolean avecCin) {
        Map<String, String> out = new LinkedHashMap<>(c);
        if (!avecCin && out.containsKey("cin")) out.put("cin", masquer(out.get("cin")));
        return out;
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
