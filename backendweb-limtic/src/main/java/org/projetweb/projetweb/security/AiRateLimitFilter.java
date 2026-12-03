package org.projetweb.projetweb.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Protects /api/ia/** and /api/chat/** against abuse / Ollama overload.
 */
@Component
@RequiredArgsConstructor
public class AiRateLimitFilter extends OncePerRequestFilter {

    private static final int MAX_REQUESTS_PER_MINUTE = 30;
    private static final long WINDOW_SECONDS = 60L;

    private final RateLimitService rateLimitService;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !(path.startsWith("/api/ia/") || path.startsWith("/api/chat/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String ip = request.getRemoteAddr();
        long retry = rateLimitService.checkAndRecord("ai:" + ip, MAX_REQUESTS_PER_MINUTE, WINDOW_SECONDS);
        if (retry > 0) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retry));
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"code\":\"TROP_DE_REQUETES\",\"message\":\"Trop de requêtes IA. Réessayez plus tard.\"}");
            return;
        }
        filterChain.doFilter(request, response);
    }
}
