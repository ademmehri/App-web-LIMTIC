package org.projetweb.projetweb.security.jwt;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/** Réponse JSON 403 pour les routes refusées par SecurityConfig (même format que JwtAuthEntryPoint). */
@Component
public class JwtAccessDeniedHandler implements AccessDeniedHandler {

    private final ObjectMapper json = new ObjectMapper();

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException ex) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("statut", 403);
        body.put("erreur", "Accès refusé");
        body.put("code", "ACCES_REFUSE");
        body.put("message", "Accès refusé : droits insuffisants.");
        body.put("chemin", request.getServletPath());
        body.put("timestamp", LocalDateTime.now().toString());
        json.writeValue(response.getOutputStream(), body);
    }
}
