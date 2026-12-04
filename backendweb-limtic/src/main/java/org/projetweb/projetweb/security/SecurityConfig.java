package org.projetweb.projetweb.security;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.expression.method.DefaultMethodSecurityExpressionHandler;
import org.springframework.security.access.expression.method.MethodSecurityExpressionHandler;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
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
import org.projetweb.projetweb.security.jwt.JwtAccessDeniedHandler;
import org.projetweb.projetweb.security.jwt.JwtAuthenticationFilter;
import org.projetweb.projetweb.security.jwt.JwtAuthEntryPoint;
import org.projetweb.projetweb.security.limite.LimiteDebitIaFilter;

import java.time.Clock;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    /**
     * Le directeur (super-administrateur) a tous les droits de l'administrateur et du chercheur.
     * Les règles « hasRole('ADMIN') » existantes s'appliquent donc aussi au directeur ; les actions
     * réservées au directeur utilisent « hasRole('DIRECTEUR') ».
     */
    static final String HIERARCHIE_ROLES = """
            ROLE_DIRECTEUR > ROLE_ADMIN
            ROLE_DIRECTEUR > ROLE_MODERATEUR
            """;

    private final JwtAuthenticationFilter jwtAuthFilter;
    //// injection de userdetaile qui gere le compte
    private final UserDetailsService userDetailsService;
    private final JwtAuthEntryPoint jwtAuthEntryPoint;
    private final JwtAccessDeniedHandler jwtAccessDeniedHandler;

    /** Origines autorisées (CORS_ORIGINS, séparées par des virgules). */
    @Value("${app.cors.origines}")
    private String originesCors;

    @Value("${app.limite.ia.requetes:20}")
    private int iaRequetes;

    @Value("${app.limite.ia.fenetre-secondes:60}")
    private int iaFenetreSecondes;

    @Bean
    static RoleHierarchy roleHierarchy() {
        return RoleHierarchyImpl.fromHierarchy(HIERARCHIE_ROLES);
    }

    /** Applique la hiérarchie des rôles aux @PreAuthorize. */
    @Bean
    static MethodSecurityExpressionHandler methodSecurityExpressionHandler(RoleHierarchy roleHierarchy) {
        DefaultMethodSecurityExpressionHandler handler = new DefaultMethodSecurityExpressionHandler();
        handler.setRoleHierarchy(roleHierarchy);
        return handler;
    }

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
        config.setAllowedOrigins(origines());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Retry-After", "Content-Disposition"));
        config.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    List<String> origines() {
        return Arrays.stream(originesCors.split(","))
                .map(String::trim)
                .filter(o -> !o.isEmpty())
                .toList();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        LimiteDebitIaFilter limiteIa = new LimiteDebitIaFilter(
                iaRequetes, Duration.ofSeconds(iaFenetreSecondes), Clock.systemUTC());
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(jwtAuthEntryPoint)
                        .accessDeniedHandler(jwtAccessDeniedHandler))
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Avant le bloc public : « /api/publications/{id} » capterait aussi « mes-publications »
                        .requestMatchers(HttpMethod.GET, "/api/publications/mes-publications").authenticated()
                        .requestMatchers(HttpMethod.GET,
                                "/api/publications",
                                "/api/publications/{id}",
                                "/api/publications/{id}/pdf",
                                "/api/publications/recherche",
                                "/api/publications/recherche/annee"
                        ).permitAll()
                        // Création de comptes privilégiés : directeur seulement (doublé par @PreAuthorize)
                        .requestMatchers("/api/auth/inscriptionAdmin").hasRole("DIRECTEUR")
                        .requestMatchers("/api/auth/**", "/api/public/**","/error" ).permitAll()
                        .requestMatchers("/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/accueil/**").permitAll()
                        // Phase 2 : contenus publics du site, en lecture seule (écritures sous /api/admin/**)
                        .requestMatchers(HttpMethod.GET,
                                "/api/parametres",
                                "/api/parametres/contact",
                                "/api/laboratoire/presentation",
                                "/api/laboratoire/directeur",
                                "/api/pages-legales/*",
                                "/api/fichiers/*"
                        ).permitAll()
                        // Phase 5 : fichier du rapport par lien signé (HMAC, 10 min, vérifié par le contrôleur)
                        .requestMatchers(HttpMethod.GET, "/api/report/files/*/contenu").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/publications/**").hasAnyRole("MODERATEUR", "ADMIN")
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/domaines").permitAll()
                        // Page d'accueil : administrateur et directeur (Y-2)
                        .requestMatchers("/api/moderateur/home/content/**").hasRole("ADMIN")
                        .requestMatchers("/api/moderateur/home/contents/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/news").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/projects", "/api/moderateur/projects/featured").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/events/**").permitAll() // new line added to allow public access to events
                        .requestMatchers(HttpMethod.GET, "/api/captcha/challenge").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/contact/messages").permitAll()//new line added to allow public access to contact messages
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/gallery/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/documents/*/download").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/moderateur/conventions/**").permitAll()
                        .requestMatchers(HttpMethod.POST,"/api/moderateur/conventions/**").hasAnyRole("MODERATEUR", "ADMIN")
                        .requestMatchers(HttpMethod.PUT,"/api/moderateur/conventions/**").hasAnyRole("MODERATEUR", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE,"/api/moderateur/conventions/**").hasAnyRole("MODERATEUR", "ADMIN")
                        .requestMatchers("/api/search/**", "/api/search", "/api/themes").permitAll()
                        .requestMatchers("/api/ia/**").permitAll()
                        .requestMatchers("/api/chat/**").permitAll()
                        .requestMatchers("/api/compte/**").authenticated()
                        .requestMatchers("/api/recherche/**").authenticated()
                        .anyRequest().authenticated()
                )
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
                // Après le filtre JWT : la limite s'applique par compte connecté, sinon par adresse IP.
                .addFilterAfter(limiteIa, JwtAuthenticationFilter.class)
                // Mot de passe provisoire : la session ne sert qu'à le changer (BUG-13)
                .addFilterAfter(new MotDePasseProvisoireFilter(), JwtAuthenticationFilter.class);

        return http.build();
    }
}
