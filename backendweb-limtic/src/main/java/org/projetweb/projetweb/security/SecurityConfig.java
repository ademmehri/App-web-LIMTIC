package org.projetweb.projetweb.security;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.projetweb.projetweb.security.jwt.JwtAuthenticationFilter;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    //// injection de userdetaile qui gere le compte
    private final UserDetailsService userDetailsService;
    private final JwtAuthEntryPoint jwtAuthEntryPoint;

    // pour encodage de password

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(userDetailsService); // ← utilise l'injection
        provider.setPasswordEncoder(passwordEncoder());
        return provider;
    }

    @Bean
    public AuthenticationManager authenticationManager(
            AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of("http://localhost:3000", "http://localhost:4200"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(jwtAuthEntryPoint))
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Publications : lecture publique. {id:\\d+} empêche "mes-publications" d'être
                        // pris pour un identifiant (il restait public et provoquait une NPE).
                        // Le service ne renvoie que les publications PUBLIEE aux anonymes.
                        .requestMatchers(HttpMethod.GET,
                                "/api/publications",
                                "/api/publications/search",
                                "/api/publications/recherche",
                                "/api/publications/recherche/annee",
                                "/api/publications/export/bibtex",
                                "/api/publications/export/csv",
                                "/api/publications/{id:\\d+}",
                                "/api/publications/{id:\\d+}/pdf"
                        ).permitAll()
                        .requestMatchers("/api/auth/**", "/api/public/**","/error" ).permitAll()
                        .requestMatchers("/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/accueil/**").permitAll()
                        // Tout autre GET /api/publications/** (mes-publications, referentiels...) :
                        // utilisateur authentifié (règle MODERATEUR/ADMIN supprimée : elle était
                        // contradictoire avec les endpoints publics et bloquait ROLE_UTILISATEUR).
                        .requestMatchers(HttpMethod.GET, "/api/publications/**").authenticated()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/domaines").permitAll()
                        .requestMatchers("/api/moderateur/home/content/**").hasAnyRole("MODERATEUR", "ADMIN")
                        .requestMatchers("/api/moderateur/home/contents/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/news").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/projects").permitAll()
                        .requestMatchers("/api/ia/**").permitAll()
                        .requestMatchers("/api/chat/**").permitAll()
                        .requestMatchers("/api/compte/**").authenticated()
                        .requestMatchers("/api/recherche/**").authenticated()
                        .anyRequest().authenticated()
                )
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}