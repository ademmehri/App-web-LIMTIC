package org.projetweb.projetweb.security.jwt;


//Retourne une réponse JSON 401 propre et structuré
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@Component
@Slf4j
public class JwtAuthEntryPoint implements AuthenticationEntryPoint {

    @Override
    public void commence(HttpServletRequest request,
                         HttpServletResponse response,
                         AuthenticationException authException) throws IOException {
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        if (Boolean.TRUE.equals(request.getAttribute(org.projetweb.projetweb.security.MotDePasseProvisoireFilter.ATTRIBUT))) {
            // Compte connecté avec un mot de passe provisoire : 403 et code dédié, le front ouvre le changement forcé
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            Map<String, Object> body = new HashMap<>();
            body.put("statut", 403);
            body.put("code", "MOT_DE_PASSE_PROVISOIRE");
            body.put("erreur", "Mot de passe provisoire");
            body.put("message", "Changez votre mot de passe provisoire avant de continuer.");
            body.put("chemin", request.getServletPath());
            body.put("timestamp", LocalDateTime.now().toString());
            new ObjectMapper().writeValue(response.getOutputStream(), body);
            return;
        }
        log.error("Accès non autorisé: {}", authException.getMessage());

        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);

        Map<String, Object> body = new HashMap<>();
        body.put("statut", 401);
        body.put("erreur", "Non autorisé");
        body.put("message", "Authentification erronée. Veuillez vous connecter.");
        body.put("chemin", request.getServletPath());
        body.put("timestamp", LocalDateTime.now().toString());

        new ObjectMapper().writeValue(response.getOutputStream(), body);
    }
}
