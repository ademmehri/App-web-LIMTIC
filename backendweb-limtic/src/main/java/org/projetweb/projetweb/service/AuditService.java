package org.projetweb.projetweb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.criteria.Predicate;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.AuditEntryDto;
import org.projetweb.projetweb.model.AuditLog;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.AuditLogRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditService {

    private static final ZoneId TUNIS_ZONE = ZoneId.of("Africa/Tunis");
    private final AuditLogRepository auditLogRepository;
    private final ObjectMapper objectMapper;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void enregistrer(Compte auteur, String action, String entite, Long entiteId,
                            String libelle, String motif) {
        enregistrerComplet(auteur, action, entite, entiteId, libelle, motif,
                "BACK_OFFICE", null, null, null, null, null);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void enregistrerComplet(Compte auteur, String action, String entite, Long entiteId,
                                   String libelle, String motif, String origine,
                                   String fichier, Integer lignes,
                                   OffsetDateTime dateAvant,
                                   Map<String, Object> avant, Map<String, Object> apres) {
        try {
            HttpServletRequest req = currentRequest();
            String ip = req != null ? extractIp(req) : null;
            String ua = req != null ? req.getHeader("User-Agent") : null;

            AuditLog entry = AuditLog.builder()
                    .action(action)
                    .entite(entite)
                    .entiteId(entiteId)
                    .libelle(libelle)
                    .auteur(auteur != null ? (auteur.getPrenom() + " " + auteur.getNom()).trim() : "Système")
                    .email(auteur != null ? auteur.getEmail() : "systeme")
                    .role(mapRole(auteur != null ? auteur.getRole() : null))
                    .origine(origine != null ? origine : "BACK_OFFICE")
                    .date(OffsetDateTime.now(TUNIS_ZONE))
                    .motif(motif)
                    .fichier(fichier)
                    .lignes(lignes)
                    .ip(ip)
                    .navigateur(parseBrowser(ua))
                    .systeme(parseOs(ua))
                    .dateAvant(dateAvant)
                    .avantJson(avant != null ? objectMapper.writeValueAsString(sanitizeMap(avant)) : null)
                    .apresJson(apres != null ? objectMapper.writeValueAsString(sanitizeMap(apres)) : null)
                    .build();

            auditLogRepository.save(entry);
        } catch (Exception e) {
            log.warn("Impossible d'enregistrer l'entrée d'audit ({} {}): {}", action, entite, e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> rechercher(Compte caller, String q, String action, String type,
                                          String utilisateur, String role, String element,
                                          String du, String au, String tri, int page, int taille) {
        Specification<AuditLog> spec = buildSpec(q, action, type, utilisateur, role, element, du, au);
        Sort sort = parseSort(tri);
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(200, Math.max(1, taille)), sort);
        Page<AuditLog> result = auditLogRepository.findAll(spec, pageable);

        boolean includeTech = AdminAccess.isSuperAdmin(caller);
        List<AuditEntryDto> items = result.getContent().stream()
                .map(a -> toDto(a, includeTech, false))
                .toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("items", items);
        res.put("total", result.getTotalElements());
        res.put("page", result.getNumber());
        res.put("taille", result.getSize());
        return res;
    }

    @Transactional(readOnly = true)
    public Optional<AuditEntryDto> detail(Compte caller, Long id) {
        boolean includeTech = AdminAccess.isSuperAdmin(caller);
        return auditLogRepository.findById(id).map(a -> toDto(a, includeTech, true));
    }

    @Transactional(readOnly = true)
    public List<AuditEntryDto> recent(Compte caller, int limite) {
        boolean includeTech = AdminAccess.isSuperAdmin(caller);
        int lim = Math.min(50, Math.max(1, limite));
        return auditLogRepository.findTop20ByOrderByDateDesc().stream()
                .limit(lim)
                .map(a -> toDto(a, includeTech, false))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Map<String, String>> listerUtilisateurs() {
        return auditLogRepository.findDistinctUtilisateurs().stream()
                .map(row -> Map.of(
                        "email", row[0] != null ? row[0].toString() : "",
                        "nom", row[1] != null ? row[1].toString() : "",
                        "role", row[2] != null ? row[2].toString() : ""
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public String exportCsv(Compte caller, String q, String action, String type,
                            String utilisateur, String role, String element,
                            String du, String au, String tri) {
        Specification<AuditLog> spec = buildSpec(q, action, type, utilisateur, role, element, du, au);
        List<AuditLog> rows = auditLogRepository.findAll(spec, parseSort(tri));
        boolean includeTech = AdminAccess.isSuperAdmin(caller);

        StringBuilder sb = new StringBuilder();
        sb.append("ID;Date;Action;Entite;EntiteId;Libelle;Auteur;Email;Role;Origine;Motif;Fichier;Lignes");
        if (includeTech) sb.append(";IP;Navigateur;Systeme");
        sb.append("\n");

        for (AuditLog a : rows) {
            sb.append(csvCell(a.getId())).append(';')
              .append(csvCell(a.getDate())).append(';')
              .append(csvCell(a.getAction())).append(';')
              .append(csvCell(a.getEntite())).append(';')
              .append(csvCell(a.getEntiteId())).append(';')
              .append(csvCell(a.getLibelle())).append(';')
              .append(csvCell(a.getAuteur())).append(';')
              .append(csvCell(a.getEmail())).append(';')
              .append(csvCell(a.getRole())).append(';')
              .append(csvCell(a.getOrigine())).append(';')
              .append(csvCell(a.getMotif())).append(';')
              .append(csvCell(a.getFichier())).append(';')
              .append(csvCell(a.getLignes()));
            if (includeTech) {
                sb.append(';').append(csvCell(a.getIp()))
                  .append(';').append(csvCell(a.getNavigateur()))
                  .append(';').append(csvCell(a.getSysteme()));
            }
            sb.append('\n');
        }
        return sb.toString();
    }

    private Specification<AuditLog> buildSpec(String q, String action, String type,
                                              String utilisateur, String role, String element,
                                              String du, String au) {
        return (root, query, cb) -> {
            List<Predicate> preds = new ArrayList<>();
            if (notBlank(q)) {
                String like = "%" + q.toLowerCase(Locale.ROOT) + "%";
                preds.add(cb.or(
                        cb.like(cb.lower(root.get("libelle")), like),
                        cb.like(cb.lower(root.get("auteur")), like),
                        cb.like(cb.lower(root.get("email")), like),
                        cb.like(cb.lower(root.get("motif")), like)
                ));
            }
            if (notBlank(action)) preds.add(cb.equal(root.get("action"), action));
            if (notBlank(type)) preds.add(cb.equal(root.get("entite"), type));
            if (notBlank(utilisateur)) preds.add(cb.equal(root.get("email"), utilisateur));
            if (notBlank(role)) preds.add(cb.equal(root.get("role"), role));
            if (notBlank(element) && element.contains(":")) {
                String[] parts = element.split(":", 2);
                preds.add(cb.equal(root.get("entite"), parts[0]));
                try {
                    long eid = Long.parseLong(parts[1]);
                    preds.add(cb.equal(root.get("entiteId"), eid));
                } catch (NumberFormatException e) {
                    preds.add(cb.equal(root.get("libelle"), parts[1]));
                }
            }
            if (notBlank(du)) {
                OffsetDateTime start = parseDateBound(du, true);
                if (start != null) preds.add(cb.greaterThanOrEqualTo(root.get("date"), start));
            }
            if (notBlank(au)) {
                OffsetDateTime end = parseDateBound(au, false);
                if (end != null) preds.add(cb.lessThanOrEqualTo(root.get("date"), end));
            }
            return cb.and(preds.toArray(new Predicate[0]));
        };
    }

    private OffsetDateTime parseDateBound(String val, boolean startOfDay) {
        try {
            if (val.length() == 10) {
                LocalDate d = LocalDate.parse(val);
                return startOfDay
                        ? d.atStartOfDay(TUNIS_ZONE).toOffsetDateTime()
                        : d.plusDays(1).atStartOfDay(TUNIS_ZONE).toOffsetDateTime().minusNanos(1);
            }
            return OffsetDateTime.parse(val);
        } catch (Exception e) {
            return null;
        }
    }

    private Sort parseSort(String tri) {
        if ("date".equals(tri)) return Sort.by(Sort.Direction.ASC, "date");
        return Sort.by(Sort.Direction.DESC, "date");
    }

    private AuditEntryDto toDto(AuditLog a, boolean includeTech, boolean includeDiff) {
        AuditEntryDto.AuditEntryDtoBuilder b = AuditEntryDto.builder()
                .id(a.getId())
                .uid(a.getUid())
                .action(a.getAction())
                .entite(a.getEntite())
                .libelle(a.getLibelle())
                .entiteId(a.getEntiteId())
                .auteur(a.getAuteur())
                .email(a.getEmail())
                .photoUrl(a.getPhotoUrl())
                .role(a.getRole())
                .origine(a.getOrigine())
                .date(a.getDate())
                .motif(a.getMotif())
                .fichier(a.getFichier())
                .lignes(a.getLignes());
        if (includeTech) {
            b.ip(a.getIp()).navigateur(a.getNavigateur()).systeme(a.getSysteme());
        }
        if (includeDiff) {
            b.dateAvant(a.getDateAvant())
             .avant(parseJsonMap(a.getAvantJson()))
             .apres(parseJsonMap(a.getApresJson()));
        }
        return b.build();
    }

    private Map<String, Object> parseJsonMap(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            Map<String, Object> map = objectMapper.readValue(json, new TypeReference<>() {});
            return sanitizeMap(map);
        } catch (Exception e) {
            return null;
        }
    }

    private Map<String, Object> sanitizeMap(Map<String, Object> raw) {
        if (raw == null) return null;
        Map<String, Object> clean = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : raw.entrySet()) {
            String k = e.getKey();
            if (k == null) continue;
            String kl = k.toLowerCase(Locale.ROOT);
            if (kl.contains("motdepasse") || kl.contains("password") || kl.contains("token")) {
                continue;
            }
            Object v = e.getValue();
            if ("cin".equals(kl) && v != null) {
                String s = v.toString().replaceAll("\\s+", "");
                String tail = s.length() >= 4 ? s.substring(s.length() - 4) : s;
                clean.put(k, "•••• " + tail);
            } else {
                clean.put(k, v);
            }
        }
        return clean;
    }

    private static String mapRole(Role role) {
        if (role == null) return "SYSTEME";
        return switch (role) {
            case ROLE_ADMIN -> "ADMIN";
            case ROLE_DIRECTEUR -> "DIRECTEUR";
            case ROLE_GESTIONNAIRE -> "GESTIONNAIRE";
            case ROLE_MODERATEUR -> "CHERCHEUR";
            case ROLE_UTILISATEUR -> "UTILISATEUR";
        };
    }

    private static HttpServletRequest currentRequest() {
        var attrs = RequestContextHolder.getRequestAttributes();
        if (attrs instanceof ServletRequestAttributes sra) {
            return sra.getRequest();
        }
        return null;
    }

    private static String extractIp(HttpServletRequest req) {
        return req.getRemoteAddr();
    }

    private static String parseBrowser(String ua) {
        if (ua == null) return null;
        if (ua.contains("Edg/")) return "Edge";
        if (ua.contains("Firefox/")) return "Firefox";
        if (ua.contains("Chrome/")) return "Chrome";
        if (ua.contains("Safari/")) return "Safari";
        return "Navigateur";
    }

    private static String parseOs(String ua) {
        if (ua == null) return null;
        if (ua.contains("Windows")) return "Windows";
        if (ua.contains("Mac OS")) return "macOS";
        if (ua.contains("Linux")) return "Linux";
        if (ua.contains("Android")) return "Android";
        return "Autre";
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String csvCell(Object val) {
        if (val == null) return "";
        String s = val.toString();
        if (!s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        s = s.replace("\"", "\"\"");
        if (s.contains(";") || s.contains("\"") || s.contains("\n")) {
            return "\"" + s + "\"";
        }
        return s;
    }
}
