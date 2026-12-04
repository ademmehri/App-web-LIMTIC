package org.projetweb.projetweb.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.projetweb.projetweb.model.Compte;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Changement forcé d'un mot de passe provisoire (BUG-13). Tant que le compte connecté a un mot de passe provisoire
 * (premier administrateur, comptes créés ou importés), sa session ne vaut que pour changer ce mot de passe, lire son
 * compte et se déconnecter : pour toute autre requête il est traité comme un visiteur. Les pages publiques restent
 * lisibles ; un endpoint protégé répond 403 {@code MOT_DE_PASSE_PROVISOIRE} (voir {@code JwtAuthEntryPoint}).
 */
public class MotDePasseProvisoireFilter extends OncePerRequestFilter {

    /** Attribut de requête lu par le point d'entrée 401 pour répondre 403 avec le code dédié. */
    public static final String ATTRIBUT = "limtic.motDePasseProvisoire";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Compte c && Boolean.TRUE.equals(c.getMotDePasseProvisoire())
                && !autorise(request)) {
            SecurityContextHolder.clearContext();
            request.setAttribute(ATTRIBUT, Boolean.TRUE);
        }
        chain.doFilter(request, response);
    }

    static boolean autorise(HttpServletRequest r) {
        String chemin = r.getRequestURI().substring(r.getContextPath().length());
        String methode = r.getMethod();
        return chemin.startsWith("/api/auth/")
                || ("PUT".equals(methode) && "/api/compte/moi/mot-de-passe".equals(chemin))
                || ("GET".equals(methode) && "/api/compte/moi".equals(chemin));
    }
}
