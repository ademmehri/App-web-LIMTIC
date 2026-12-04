package org.projetweb.projetweb.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AuditService;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * Journalise automatiquement toute écriture réussie (POST/PUT/PATCH/DELETE) faite par un utilisateur
 * connecté. Les contrôleurs qui appellent déjà AuditService eux-mêmes sont exclus pour éviter les doublons.
 */
@Component
@RequiredArgsConstructor
public class AuditInterceptor implements HandlerInterceptor {

    private static final Set<String> METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");
    private static final String[] EXCLUS = {
            "/api/auth/", "/api/ia/", "/api/chat/", "/api/search", "/api/compte/",
            "/api/admin/comptes", "/api/admin/parametres", "/api/admin/audit", "/api/import"
    };
    private static final Map<String, String> ENTITES = new LinkedHashMap<>();
    static {
        ENTITES.put("chercheur", "CHERCHEUR");
        ENTITES.put("doctorant", "DOCTORANT");
        ENTITES.put("masterien", "MASTERIEN");
        ENTITES.put("cadre", "CADRE");
        ENTITES.put("publication", "PUBLICATION");
        ENTITES.put("event", "EVENEMENT");
        ENTITES.put("evenement", "EVENEMENT");
        ENTITES.put("project", "PROJET");
        ENTITES.put("projet", "PROJET");
        ENTITES.put("news", "ACTUALITE");
        ENTITES.put("actualite", "ACTUALITE");
        ENTITES.put("domaine", "AXE");
        ENTITES.put("axe", "AXE");
        ENTITES.put("these", "THESE");
        ENTITES.put("master", "MASTERE");
        ENTITES.put("habilitation", "HABILITATION");
        ENTITES.put("document", "DOCUMENT");
        ENTITES.put("convention", "CONVENTION");
        ENTITES.put("gallery", "GALERIE");
        ENTITES.put("contact", "MESSAGE");
        ENTITES.put("home", "ACCUEIL");
        ENTITES.put("report", "RAPPORT");
        ENTITES.put("forms", "RAPPORT");
        ENTITES.put("import", "IMPORT");
        ENTITES.put("csv", "IMPORT");
        ENTITES.put("pages-legales", "PARAMETRES");
        ENTITES.put("laboratoire", "PARAMETRES");
    }

    private final AuditService auditService;

    @Override
    public void afterCompletion(HttpServletRequest req, HttpServletResponse res, Object handler, Exception ex) {
        try {
            if (!METHODS.contains(req.getMethod()) || res.getStatus() >= 400 || ex != null) return;
            String path = req.getRequestURI();
            for (String x : EXCLUS) if (path.startsWith(x)) return;
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !(auth.getPrincipal() instanceof Compte compte)) return;

            String[] seg = path.substring(1).split("/");
            String entite = "AUTRE";
            for (String s : seg) {
                String low = s.toLowerCase();
                for (Map.Entry<String, String> e : ENTITES.entrySet()) {
                    if (low.startsWith(e.getKey())) { entite = e.getValue(); break; }
                }
                if (!entite.equals("AUTRE")) break;
            }
            Long id = null;
            for (String s : seg) if (s.matches("\\d{1,18}")) { id = Long.parseLong(s); break; }

            String action = switch (req.getMethod()) {
                case "POST" -> "CREATION";
                case "DELETE" -> "SUPPRESSION";
                default -> "MODIFICATION";
            };
            if (path.contains("/valider")) action = "VALIDATION";
            else if (path.contains("/rejeter")) action = "REJET";
            else if (path.contains("import")) action = "IMPORT";

            auditService.enregistrer(compte, action, entite, id,
                    entite + (id != null ? " #" + id : ""), req.getMethod() + " " + path);
        } catch (Exception ignored) {
            // l'audit ne doit jamais casser une requête
        }
    }
}
