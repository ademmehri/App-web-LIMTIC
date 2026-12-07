package org.projetweb.projetweb.service.ia;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.core.json.JsonReadFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;

/**
 * Accès commun au modèle de langage local (Ollama, llama3.2) pour les fonctions d'aide de l'IA :
 * délai maximal, réponse JSON extraite et vérifiée, erreur unique {@link IaIndisponibleException} (503).
 * L'IA propose seulement : rien de ce qu'elle renvoie n'est publié sans validation humaine.
 */
@Component
public class ModeleIa {

    private static final Logger log = LoggerFactory.getLogger(ModeleIa.class);

    private final Function<String, String> modele;
    /** Réponse du modèle jeton par jeton (assistant public diffusé au fil de l'eau). */
    private final Function<String, Flux<String>> flux;
    private final long delaiSecondes;
    /**
     * Lecture tolérante : un petit modèle local laisse souvent un retour à la ligne brut dans une chaîne
     * (résumé recopié), une virgule finale ou des guillemets simples ; ce n'est pas une raison d'échouer.
     */
    private final ObjectMapper json = JsonMapper.builder()
            .enable(JsonReadFeature.ALLOW_UNESCAPED_CONTROL_CHARS, JsonReadFeature.ALLOW_TRAILING_COMMA,
                    JsonReadFeature.ALLOW_JAVA_COMMENTS, JsonReadFeature.ALLOW_SINGLE_QUOTES,
                    JsonReadFeature.ALLOW_BACKSLASH_ESCAPING_ANY_CHARACTER)
            .build();
    private final ExecutorService executeur = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "ia-modele");
        t.setDaemon(true);
        return t;
    });
    private final String urlOllama;
    private volatile Instant verifieLe = Instant.EPOCH;
    private volatile boolean disponible;

    @Autowired
    public ModeleIa(ObjectProvider<ChatClient.Builder> builder,
                    @Value("${app.ia.delai-secondes:90}") long delaiSecondes,
                    @Value("${spring.ai.ollama.base-url:http://localhost:11434}") String urlOllama) {
        this(prompt -> {
            ChatClient.Builder b = builder.getIfAvailable();
            if (b == null) throw new IllegalStateException("Ollama non configuré");
            return b.build().prompt().user(prompt).call().content();
        }, prompt -> {
            ChatClient.Builder b = builder.getIfAvailable();
            if (b == null) return Flux.error(new IllegalStateException("Ollama non configuré"));
            return b.build().prompt().user(prompt).stream().content();
        }, delaiSecondes, urlOllama);
    }

    /** Pour les tests : modèle simulé (la diffusion renvoie la réponse entière en un seul morceau). */
    public ModeleIa(Function<String, String> modele, long delaiSecondes, String urlOllama) {
        this(modele, null, delaiSecondes, urlOllama);
    }

    public ModeleIa(Function<String, String> modele, Function<String, Flux<String>> flux, long delaiSecondes, String urlOllama) {
        this.modele = modele;
        this.flux = flux != null ? flux
                : prompt -> Mono.fromCallable(() -> modele.apply(prompt)).subscribeOn(Schedulers.boundedElastic()).flux();
        this.delaiSecondes = delaiSecondes;
        this.urlOllama = urlOllama;
    }

    /** Texte brut renvoyé par le modèle. */
    public String demander(String prompt) {
        Future<String> f = executeur.submit(() -> modele.apply(prompt));
        try {
            String r = f.get(delaiSecondes, TimeUnit.SECONDS);
            if (r == null || r.isBlank()) throw new IaIndisponibleException("L'IA n'a renvoyé aucune réponse.");
            return r.trim();
        } catch (TimeoutException e) {
            f.cancel(true);
            log.warn("IA : délai de {} s dépassé.", delaiSecondes);
            throw new IaIndisponibleException("L'IA a mis trop de temps à répondre. Réessayez dans quelques instants.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IaIndisponibleException(e);
        } catch (IaIndisponibleException e) {
            throw e;
        } catch (Exception e) {
            log.warn("IA indisponible : {}", e.getMessage());
            throw new IaIndisponibleException(e);
        }
    }

    /**
     * Réponse diffusée jeton par jeton. Même délai maximal que {@link #demander}, compté entre deux jetons ;
     * toute panne devient {@link IaIndisponibleException}.
     */
    public Flux<String> demanderFlux(String prompt) {
        return Flux.defer(() -> flux.apply(prompt))
                .filter(j -> j != null && !j.isEmpty())
                .timeout(Duration.ofSeconds(delaiSecondes))
                .onErrorMap(e -> !(e instanceof IaIndisponibleException), e -> {
                    log.warn("IA indisponible (diffusion) : {}", e.toString());
                    return e instanceof java.util.concurrent.TimeoutException
                            ? new IaIndisponibleException("L'IA a mis trop de temps à répondre. Réessayez dans quelques instants.")
                            : new IaIndisponibleException(e);
                });
    }

    /**
     * Réponse JSON (objet ou tableau), débarrassée du texte et des balises markdown autour. Une réponse
     * illisible est redemandée une fois (le modèle varie d'un appel à l'autre) avant d'abandonner.
     */
    public JsonNode demanderJson(String prompt) {
        String brut = demander(prompt);
        JsonNode r = lire(brut);
        if (r != null) return r;
        log.warn("IA : réponse JSON illisible, nouvel essai : {}", brut.length() > 300 ? brut.substring(0, 300) + "…" : brut);
        brut = demander(prompt + "\n\nRéponds uniquement par un JSON valide, sans aucun texte autour.");
        r = lire(brut);
        if (r != null) return r;
        log.warn("IA : réponse JSON illisible : {}", brut.length() > 300 ? brut.substring(0, 300) + "…" : brut);
        throw new IaIndisponibleException("La réponse de l'IA est inexploitable. Réessayez.");
    }

    private JsonNode lire(String brut) {
        try {
            JsonNode n = json.readTree(extraireJson(brut));
            return n != null && (n.isObject() || n.isArray()) ? n : null;
        } catch (Exception e) {
            return null;
        }
    }

    static String extraireJson(String brut) {
        String s = brut.replaceAll("```(?:json)?", "").trim();
        int o = s.indexOf('{');
        int a = s.indexOf('[');
        int debut = o < 0 ? a : (a < 0 ? o : Math.min(o, a));
        if (debut < 0) return s;
        char ouvrant = s.charAt(debut);
        int fin = s.lastIndexOf(ouvrant == '{' ? '}' : ']');
        return fin > debut ? s.substring(debut, fin + 1) : s.substring(debut);
    }

    /**
     * Ollama répond-il ? Vérifié au plus toutes les 30 secondes (GET /api/tags, 2 secondes au plus),
     * pour que l'interface affiche « IA indisponible » sans attendre l'échec d'une demande.
     */
    public boolean disponible() {
        if (Duration.between(verifieLe, Instant.now()).getSeconds() < 30) return disponible;
        boolean ok;
        try {
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
            HttpResponse<Void> r = client.send(HttpRequest.newBuilder(URI.create(urlOllama + "/api/tags"))
                    .timeout(Duration.ofSeconds(2)).GET().build(), HttpResponse.BodyHandlers.discarding());
            ok = r.statusCode() == 200;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            ok = false;
        } catch (Exception e) {
            ok = false;
        }
        disponible = ok;
        verifieLe = Instant.now();
        return ok;
    }

    /** Texte limité à {@code max} caractères (les prompts restent courts pour un petit modèle local). */
    public static String limiter(String texte, int max) {
        if (texte == null) return "";
        String t = texte.replaceAll("\\s+", " ").trim();
        return t.length() <= max ? t : t.substring(0, max) + "…";
    }

    /** Champ texte d'une réponse JSON, ou null s'il est absent ou vide. */
    public static String texte(JsonNode n, String champ) {
        JsonNode v = n == null ? null : n.get(champ);
        if (v == null || v.isNull()) return null;
        String s = v.asText("").trim();
        return s.isEmpty() || s.equalsIgnoreCase("null") ? null : s;
    }
}
