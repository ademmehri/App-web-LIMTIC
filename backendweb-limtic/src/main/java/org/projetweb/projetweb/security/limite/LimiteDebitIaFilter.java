package org.projetweb.projetweb.security.limite;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Limite le débit des appels à l'IA locale (Ollama) : /api/ia/** et /api/chat/**.
 * Clé : le compte connecté, sinon l'adresse IP. Au-delà de la limite : 429 + Retry-After.
 * Instancié par SecurityConfig (pas un @Component, pour ne pas être enregistré deux fois).
 */
public class LimiteDebitIaFilter extends OncePerRequestFilter {

    private final FenetreGlissante fenetre;
    private final ObjectMapper json = new ObjectMapper();

    public LimiteDebitIaFilter(int requetes, Duration duree, Clock horloge) {
        this.fenetre = new FenetreGlissante(requetes, duree, horloge);
    }

    @Override
    protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
        String chemin = request.getServletPath();
        if (chemin == null || chemin.isEmpty()) chemin = request.getRequestURI();
        // GET /api/ia/statut ne sollicite pas le modèle (réponse en cache 30 s) : le compter grisait les boutons
        // d'IA dès que la limite était atteinte, alors que l'IA répondait.
        return "OPTIONS".equalsIgnoreCase(request.getMethod())
                || ("GET".equalsIgnoreCase(request.getMethod()) && chemin.equals("/api/ia/statut"))
                || !(chemin.startsWith("/api/ia/") || chemin.startsWith("/api/chat/"));
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        long attente = fenetre.tenter(cle(request));
        if (attente == 0) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(429);
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(attente));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("statut", 429);
        body.put("erreur", "Trop de requêtes");
        body.put("code", "TROP_DE_REQUETES");
        body.put("message", "Trop de demandes à l'assistant. Réessayez dans quelques instants.");
        body.put("chemin", request.getServletPath());
        body.put("timestamp", LocalDateTime.now().toString());
        json.writeValue(response.getOutputStream(), body);
    }

    private static String cle(HttpServletRequest request) {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a != null && a.isAuthenticated() && !(a instanceof AnonymousAuthenticationToken)) {
            return "compte:" + a.getName();
        }
        return "ip:" + request.getRemoteAddr();
    }
}
