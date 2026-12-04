package org.projetweb.projetweb.service.site;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.projetweb.projetweb.dto.SiteDtos.PageLegaleDtos.*;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.site.PageLegale;
import org.projetweb.projetweb.model.site.PageLegaleVersion;
import org.projetweb.projetweb.repository.site.PageLegaleRepository;
import org.projetweb.projetweb.repository.site.PageLegaleVersionRepository;
import org.projetweb.projetweb.service.site.JournalParametres.Action;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

/**
 * Pages légales (Y-16). L'administration travaille sur une version de travail ; chaque publication
 * crée une version complète dans l'historique. Le site public ne lit que la dernière version
 * publiée : un brouillon en cours n'est jamais montré, et la page publiée reste en ligne pendant
 * qu'on prépare la suivante.
 */
@Service
@Transactional(readOnly = true)
public class PageLegaleService {

    static final ZoneId TUNIS = ZoneId.of("Africa/Tunis");
    static final Map<String, String> TITRES = Map.of(
            "confidentialite", "Politique de confidentialité",
            "mentions-legales", "Mentions légales");

    private final PageLegaleRepository pages;
    private final PageLegaleVersionRepository versions;
    private final ParametreStore store;
    private final JournalParametres journal;
    private final ObjectMapper objectMapper;
    private final Clock horloge = Clock.systemUTC();

    public PageLegaleService(PageLegaleRepository pages, PageLegaleVersionRepository versions, ParametreStore store,
                             JournalParametres journal, ObjectMapper objectMapper) {
        this.pages = pages;
        this.versions = versions;
        this.store = store;
        this.journal = journal;
        this.objectMapper = objectMapper;
    }

    /** GET /api/pages-legales/{code} : dernière version publiée, sinon page vide au statut BROUILLON. */
    public Bundle publique(String code) {
        verifierCode(code);
        Page page = versions.findFirstByCodeOrderByPublieeLeDescIdDesc(code)
                .map(v -> new Page(code, TITRES.get(code), texte(v.getIntroduction()), enBref(v.getEnBref()),
                        texte(v.getContenu()), "PUBLIEE", date(v.getPublieeLe()), historique(code)))
                .orElseGet(() -> new Page(code, TITRES.get(code), "", List.of(), "", "BROUILLON", null, List.of()));
        return new Bundle(page, complements());
    }

    /** GET /api/admin/pages-legales/{code} : version de travail, quel que soit son statut. */
    public Bundle admin(String code) {
        return new Bundle(pageAdmin(code), complements());
    }

    /** PUT /api/admin/pages-legales/{code}. */
    @Transactional
    public Page enregistrer(String code, MiseAJour m, Compte auteur) {
        verifierCode(code);
        boolean publier = "PUBLIEE".equals(m.statut());
        String introduction = Textes.ouVide(m.introduction(), 2000, "Introduction");
        List<PointEnBref> points = (m.enBref() == null ? List.<PointEnBref>of() : m.enBref()).stream()
                .map(p -> new PointEnBref(p.icone(), Textes.ouVide(p.texte(), 300, "En bref")))
                .toList();
        String contenu = NettoyageHtml.pageLegale(m.contenu());
        String resume = Textes.ouNull(m.resume(), 300, "Résumé");
        if (publier && resume == null) {
            throw new IllegalArgumentException("Le résumé des modifications est obligatoire pour publier.");
        }
        if (publier && contenu.isBlank()) {
            throw new IllegalArgumentException("Une page sans contenu ne peut pas être publiée.");
        }

        Instant maintenant = horloge.instant();
        PageLegale p = pages.findById(code).orElseGet(() -> {
            PageLegale n = new PageLegale();
            n.setCode(code);
            return n;
        });
        p.setIntroduction(introduction);
        p.setEnBref(json(points));
        p.setContenu(contenu);
        p.setStatut(publier ? "PUBLIEE" : "BROUILLON");
        p.setModifieLe(maintenant);
        p.setModifiePar(auteur == null ? null : auteur.getEmail());
        pages.save(p);

        if (publier) {
            PageLegaleVersion v = new PageLegaleVersion();
            v.setCode(code);
            v.setPublieeLe(maintenant);
            v.setResume(resume);
            v.setAuteur(JournalParametres.nomAffiche(auteur));
            v.setIntroduction(introduction);
            v.setEnBref(p.getEnBref());
            v.setContenu(contenu);
            versions.save(v);
        }
        journal.enregistrer(publier ? Action.VALIDATION : Action.MODIFICATION, "pages-legales/" + code, auteur, resume);
        return pageAdmin(code);
    }

    public Complements complements() {
        Complements c = store.lire(ParametreStore.COMPLEMENTS_LEGAUX, Complements.class, Complements::vides);
        return new Complements(c.hebergeur(), c.declarationInpdp(),
                c.durees() == null ? new Durees(null, null, null) : c.durees());
    }

    /** PUT /api/admin/pages-legales/complements. */
    @Transactional
    public Complements modifierComplements(Complements c, Compte auteur) {
        Durees d = c.durees() == null ? new Durees(null, null, null) : c.durees();
        Complements propre = new Complements(
                Textes.ouNull(c.hebergeur(), 300, "Hébergeur"),
                Textes.ouNull(c.declarationInpdp(), 200, "Déclaration INPDP"),
                new Durees(Textes.ouNull(d.comptes(), 200, "Durée (comptes)"),
                        Textes.ouNull(d.membres(), 200, "Durée (membres)"),
                        Textes.ouNull(d.journal(), 200, "Durée (journal)")));
        store.ecrire(ParametreStore.COMPLEMENTS_LEGAUX, propre, auteur);
        journal.enregistrer(Action.MODIFICATION, "pages-legales/complements", auteur, null);
        return propre;
    }

    private Page pageAdmin(String code) {
        verifierCode(code);
        String miseAJour = versions.findFirstByCodeOrderByPublieeLeDescIdDesc(code)
                .map(v -> date(v.getPublieeLe())).orElse(null);
        return pages.findById(code)
                .map(p -> new Page(code, TITRES.get(code), texte(p.getIntroduction()), enBref(p.getEnBref()),
                        texte(p.getContenu()), p.getStatut(), miseAJour, historique(code)))
                .orElseGet(() -> new Page(code, TITRES.get(code), "", List.of(), "", "BROUILLON", miseAJour,
                        historique(code)));
    }

    private List<Version> historique(String code) {
        return versions.findByCodeOrderByPublieeLeDescIdDesc(code).stream()
                .map(v -> new Version(date(v.getPublieeLe()), v.getResume(), v.getAuteur()))
                .toList();
    }

    static void verifierCode(String code) {
        if (code == null || !TITRES.containsKey(code)) {
            throw new ResourceNotFoundException("Page légale inconnue : " + code
                    + " (attendu : confidentialite, mentions-legales).");
        }
    }

    /** ISO 8601 avec le décalage de Tunis (« 2026-11-21T10:00:00+01:00 »). */
    static String date(Instant i) {
        return i == null ? null : i.atZone(TUNIS).toOffsetDateTime().withNano(0).toString();
    }

    private static String texte(String s) {
        return s == null ? "" : s;
    }

    private List<PointEnBref> enBref(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<PointEnBref>>() {});
        } catch (JsonProcessingException e) {
            return List.of();
        }
    }

    private String json(List<PointEnBref> points) {
        try {
            return objectMapper.writeValueAsString(points);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
