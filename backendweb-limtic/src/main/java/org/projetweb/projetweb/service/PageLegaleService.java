package org.projetweb.projetweb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.PageLegale;
import org.projetweb.projetweb.repository.PageLegaleRepository;
import org.jsoup.Jsoup;
import org.jsoup.safety.Safelist;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PageLegaleService {

    public static final Set<String> CODES = Set.of("confidentialite", "mentions-legales");
    private static final String COMPLEMENTS = "complements";
    private static final Safelist SAFE = Safelist.none()
            .addTags("p", "br", "h2", "h3", "strong", "em", "ul", "ol", "li", "a", "blockquote")
            .addAttributes("a", "href")
            .addProtocols("a", "href", "http", "https", "mailto");

    private final PageLegaleRepository repo;
    private final AuditService auditService;
    private final ObjectMapper mapper;

    @Transactional
    public Map<String, Object> lire(String code, boolean admin) {
        verifierCode(code);
        PageLegale p = repo.findById(code).orElseGet(() -> repo.save(PageLegale.builder().code(code).build()));
        boolean publiee = "PUBLIEE".equals(p.getStatut());
        boolean visible = admin || publiee;
        Map<String, Object> page = new LinkedHashMap<>();
        page.put("code", p.getCode());
        page.put("titre", p.getTitre());
        page.put("introduction", visible ? nz(p.getIntroduction()) : "");
        page.put("enBref", visible ? liste(p.getEnBrefJson()) : List.of());
        page.put("contenu", visible ? nz(p.getContenu()) : "");
        page.put("statut", p.getStatut());
        page.put("dateMiseAJour", p.getDateMiseAJour());
        page.put("versions", liste(p.getVersionsJson()));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("page", page);
        res.put("complements", complements());
        return res;
    }

    @SuppressWarnings("unchecked")
    @Transactional
    public Map<String, Object> enregistrer(String code, Map<String, Object> body, Compte auteur) {
        verifierCode(code);
        PageLegale p = repo.findById(code).orElseGet(() -> PageLegale.builder().code(code).build());
        if (body.containsKey("introduction")) p.setIntroduction(str(body.get("introduction")));
        if (body.containsKey("enBref")) p.setEnBrefJson(json(body.get("enBref")));
        if (body.containsKey("contenu")) p.setContenu(Jsoup.clean(nz(str(body.get("contenu"))), SAFE));
        String statut = "PUBLIEE".equals(body.get("statut")) ? "PUBLIEE" : "BROUILLON";
        String resume = str(body.get("resume"));
        p.setStatut(statut);
        if ("PUBLIEE".equals(statut)) {
            if (resume == null || resume.isBlank())
                throw new IllegalArgumentException("Le résumé de la modification est obligatoire à la publication.");
            p.setDateMiseAJour(LocalDateTime.now());
            List<Object> versions = new ArrayList<>(liste(p.getVersionsJson()));
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("date", p.getDateMiseAJour().toString());
            v.put("resume", resume);
            v.put("auteur", auteur.getPrenom() + " " + auteur.getNom());
            versions.add(0, v);
            p.setVersionsJson(json(versions));
        }
        repo.save(p);
        auditService.enregistrer(auteur, "PUBLIEE".equals(statut) ? "VALIDATION" : "MODIFICATION",
                "PARAMETRES", null, "Page légale " + code, resume);
        return lire(code, true);
    }

    @Transactional
    public Map<String, Object> enregistrerComplements(Map<String, Object> body, Compte auteur) {
        PageLegale c = repo.findById(COMPLEMENTS).orElseGet(() -> PageLegale.builder().code(COMPLEMENTS).build());
        c.setHebergeur(str(body.get("hebergeur")));
        c.setDeclarationInpdp(str(body.get("declarationInpdp")));
        if (body.get("durees") instanceof Map<?, ?> d) {
            c.setDureeComptes(str(d.get("comptes")));
            c.setDureeMembres(str(d.get("membres")));
            c.setDureeJournal(str(d.get("journal")));
        }
        repo.save(c);
        auditService.enregistrer(auteur, "MODIFICATION", "PARAMETRES", null, "Compléments pages légales", "groupe:legal");
        return complements();
    }

    private Map<String, Object> complements() {
        PageLegale c = repo.findById(COMPLEMENTS).orElse(new PageLegale());
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("comptes", c.getDureeComptes());
        d.put("membres", c.getDureeMembres());
        d.put("journal", c.getDureeJournal());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("hebergeur", c.getHebergeur());
        m.put("declarationInpdp", c.getDeclarationInpdp());
        m.put("durees", d);
        return m;
    }

    private void verifierCode(String code) {
        if (!CODES.contains(code)) throw new IllegalArgumentException("Page légale inconnue : " + code);
    }

    private List<Object> liste(String json) {
        if (json == null || json.isBlank()) return new ArrayList<>();
        try { return mapper.readValue(json, new TypeReference<List<Object>>() {}); }
        catch (Exception e) { return new ArrayList<>(); }
    }

    private String json(Object o) {
        try { return mapper.writeValueAsString(o); } catch (Exception e) { return "[]"; }
    }

    private static String str(Object o) { return o == null ? null : o.toString(); }
    private static String nz(String s) { return s == null ? "" : s; }
}
