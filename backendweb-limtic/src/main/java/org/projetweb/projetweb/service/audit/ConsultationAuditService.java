package org.projetweb.projetweb.service.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.criteria.Predicate;
import org.projetweb.projetweb.dto.AuditDtos.AuditDtos.*;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.AuditLog;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.repository.audit.AuditLogRepository;
import org.projetweb.projetweb.service.csv.CsvUtil;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Lecture du journal (GET /api/admin/audit…). Lecture seule : aucune modification ni suppression d'entrée.
 * IP, navigateur et système ne sont renvoyés qu'à l'administrateur et au directeur.
 */
@Service
@Transactional(readOnly = true)
public class ConsultationAuditService {

    public static final ZoneId TUNIS = ZoneId.of("Africa/Tunis");
    static final int TAILLE_MAX = 200;
    static final int EXPORT_MAX = 20_000;

    private final AuditLogRepository repository;
    private final ObjectMapper json;
    private final AuditService audit;

    public ConsultationAuditService(AuditLogRepository repository, ObjectMapper json, AuditService audit) {
        this.repository = repository;
        this.json = json;
        this.audit = audit;
    }

    public AuditPage rechercher(AuditFiltre f, int page, int taille, Compte lecteur) {
        int t = taille <= 0 ? 25 : Math.min(taille, TAILLE_MAX);
        int p = Math.max(page, 0);
        Page<AuditLog> r = repository.findAll(specification(f), PageRequest.of(p, t, tri(f.tri())));
        boolean sensible = sensible(lecteur);
        return new AuditPage(r.getContent().stream().map(a -> entree(a, sensible)).toList(), r.getTotalElements(), p, t);
    }

    public List<AuditEntree> recentes(int limite, Compte lecteur) {
        int l = Math.min(Math.max(limite, 1), 50);
        boolean sensible = sensible(lecteur);
        return repository.findAll(PageRequest.of(0, l, Sort.by(Sort.Direction.DESC, "date", "id")))
                .map(a -> entree(a, sensible)).getContent();
    }

    public AuditDetail detail(Long id, Compte lecteur) {
        AuditLog a = repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("entrée du journal", id));
        OffsetDateTime dateAvant = a.getElementId() == null || a.getAction() == ActionAudit.CREATION ? null
                : repository.findFirstByTypeAndElementIdAndDateBeforeOrderByDateDesc(a.getType(), a.getElementId(), a.getDate())
                .map(p -> date(p.getDate())).orElse(null);
        return new AuditDetail(entree(a, sensible(lecteur)), dateAvant, lire(a.getAvant()), lire(a.getApres()));
    }

    public List<AuditUtilisateur> utilisateurs() {
        List<AuditUtilisateur> l = new ArrayList<>(repository.utilisateurs().stream()
                .map(o -> new AuditUtilisateur((String) o[0], (String) o[1], (String) o[2])).toList());
        if (repository.existsByRole("SYSTEME")) l.add(new AuditUtilisateur("systeme", "Système", "SYSTEME"));
        return l;
    }

    /** CSV (séparateur « ; », UTF-8 avec BOM) ; l'export est lui-même journalisé. */
    public byte[] exporter(AuditFiltre f, Compte lecteur) {
        boolean sensible = sensible(lecteur);
        List<AuditLog> l = repository.findAll(specification(f), PageRequest.of(0, EXPORT_MAX, tri(f.tri()))).getContent();
        List<String> entetes = new ArrayList<>(List.of("Date", "Action", "Utilisateur", "E-mail", "Rôle", "Type",
                "Élément", "Identifiant de l'élément", "Origine", "Motif", "Fichier", "Lignes"));
        if (sensible) entetes.addAll(List.of("Adresse IP", "Navigateur", "Système"));
        entetes.add("Identifiant");
        List<List<String>> lignes = new ArrayList<>();
        for (AuditLog a : l) {
            List<String> c = new ArrayList<>(List.of(date(a.getDate()).toString(), a.getAction().name(), a.getAuteurNom(),
                    n(a.getEmail()), a.getRole(), a.getType().name(), n(a.getLibelle()),
                    a.isElementSupprime() ? "" : n(a.getElementId()), a.getOrigine().name(), n(a.getMotif()),
                    n(a.getFichier()), a.getLignes() == null ? "" : a.getLignes().toString()));
            if (sensible) c.addAll(List.of(n(a.getIp()), n(a.getNavigateur()), n(a.getSysteme())));
            c.add(a.getUid());
            lignes.add(c);
        }
        audit.enregistrer(EvenementAudit.de(ActionAudit.EXPORT, TypeAudit.AUDIT, null,
                "Journal d'audit (" + l.size() + " lignes)").par(lecteur).apres(f));
        return CsvUtil.ecrire(entetes, lignes);
    }

    // ─── Conversion ────────────────────────────────────────────────────────

    static boolean sensible(Compte lecteur) {
        return lecteur != null && lecteur.getRole() != null && lecteur.getRole().estStaff();
    }

    static AuditEntree entree(AuditLog a, boolean sensible) {
        return new AuditEntree(a.getId(), a.getUid(), a.getAction().name(), a.getType().name(), a.getLibelle(),
                a.isElementSupprime() ? null : identifiant(a.getElementId()), a.getAuteurNom(), a.getEmail(), null,
                a.getRole(), a.getOrigine().name(), date(a.getDate()), a.getMotif(), a.getFichier(), a.getLignes(),
                sensible ? a.getIp() : null, sensible ? a.getNavigateur() : null, sensible ? a.getSysteme() : null);
    }

    /** Nombre si l'identifiant est numérique (format du front), sinon texte ({@code doctorants-12}, année…). */
    static Object identifiant(String id) {
        if (id == null) return null;
        if (id.matches("\\d{1,18}")) return Long.parseLong(id);
        return id;
    }

    static OffsetDateTime date(Instant i) {
        return i.atZone(TUNIS).toOffsetDateTime();
    }

    private JsonNode lire(String s) {
        if (s == null) return null;
        try {
            return json.readTree(s);
        } catch (Exception e) {
            return null;
        }
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }

    // ─── Filtres ───────────────────────────────────────────────────────────

    static Sort tri(String tri) {
        Sort.Direction d = "date".equals(tri) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return Sort.by(d, "date").and(Sort.by(d, "id"));
    }

    /** Filtres lus et vérifiés avant la requête : une valeur invalide donne 400, jamais une erreur SQL. */
    static Specification<AuditLog> specification(AuditFiltre f) {
        ActionAudit action = vide(f.action()) ? null : enumeration(ActionAudit.class, f.action(), "action");
        TypeAudit type = vide(f.type()) ? null : enumeration(TypeAudit.class, f.type(), "type");
        String utilisateur = vide(f.utilisateur()) ? null : f.utilisateur().trim().toLowerCase(Locale.ROOT);
        String role = vide(f.role()) ? null : f.role().trim().toUpperCase(Locale.ROOT);
        TypeAudit typeElement = null;
        String valeurElement = null;
        if (!vide(f.element())) {
            String e = f.element().trim();
            int i = e.indexOf(':');
            if (i <= 0 || i == e.length() - 1) throw new IllegalArgumentException("element : format TYPE:id attendu.");
            typeElement = enumeration(TypeAudit.class, e.substring(0, i), "element");
            valeurElement = e.substring(i + 1);
        }
        Instant du = vide(f.du()) ? null : borne(f.du(), false);
        Instant au = vide(f.au()) ? null : borne(f.au(), true);
        boolean auJour = au != null && f.au().trim().length() == 10;
        List<String> mots = vide(f.q()) ? List.of()
                : List.of(DonneesAudit.sansAccents(f.q()).trim().split("\\s+"));
        TypeAudit te = typeElement;
        String ve = valeurElement;

        return (root, query, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (action != null) {
                // Le filtre « Export » du front regroupe exports et téléchargements.
                p.add(action == ActionAudit.EXPORT
                        ? root.get("action").in(ActionAudit.EXPORT, ActionAudit.TELECHARGEMENT)
                        : cb.equal(root.get("action"), action));
            }
            if (type != null) p.add(cb.equal(root.get("type"), type));
            if (utilisateur != null) {
                p.add("systeme".equals(utilisateur)
                        ? cb.equal(root.get("role"), "SYSTEME")
                        : cb.equal(cb.lower(root.get("email")), utilisateur));
            }
            if (role != null) p.add(cb.equal(root.get("role"), role));
            if (te != null) {
                p.add(cb.equal(root.get("type"), te));
                p.add(cb.or(cb.equal(root.get("elementId"), ve), cb.equal(root.get("libelle"), ve)));
            }
            if (du != null) p.add(cb.greaterThanOrEqualTo(root.get("date"), du));
            if (au != null) p.add(auJour ? cb.lessThan(root.get("date"), au) : cb.lessThanOrEqualTo(root.get("date"), au));
            for (String mot : mots) {
                String motif = "%" + mot.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                p.add(cb.like(root.get("recherche"), motif, '!'));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
    }

    /**
     * {@code AAAA-MM-JJ} : jour à Tunis (début du jour pour « du », début du lendemain, exclu, pour « au ») ;
     * sinon date-heure ISO 8601 (incluse).
     */
    static Instant borne(String valeur, boolean fin) {
        String v = valeur.trim();
        try {
            if (v.length() == 10) {
                LocalDate j = LocalDate.parse(v);
                return (fin ? j.plusDays(1) : j).atStartOfDay(TUNIS).toInstant();
            }
            try {
                return OffsetDateTime.parse(v).toInstant();
            } catch (DateTimeParseException e) {
                return LocalDateTime.parse(v).atZone(TUNIS).toInstant();
            }
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Date invalide : " + v + " (AAAA-MM-JJ ou date-heure ISO 8601).");
        }
    }

    private static <E extends Enum<E>> E enumeration(Class<E> c, String v, String champ) {
        try {
            return Enum.valueOf(c, v.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException(champ + " inconnu : " + v);
        }
    }

    private static boolean vide(String s) {
        return s == null || s.isBlank();
    }
}
