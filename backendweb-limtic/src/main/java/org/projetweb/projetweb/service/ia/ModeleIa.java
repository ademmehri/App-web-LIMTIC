package org.projetweb.projetweb.service.ia;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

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
    private final long delaiSecondes;
    private final ObjectMapper json = new ObjectMapper();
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
        }, delaiSecondes, urlOllama);
    }

    /** Pour les tests : modèle simulé. */
    public ModeleIa(Function<String, String> modele, long delaiSecondes, String urlOllama) {
        this.modele = modele;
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

    /** Réponse JSON (objet ou tableau), débarrassée du texte et des balises markdown autour. */
    public JsonNode demanderJson(String prompt) {
        String brut = demander(prompt);
        try {
            return json.readTree(extraireJson(brut));
        } catch (Exception e) {
            log.warn("IA : réponse JSON illisible : {}", brut.length() > 300 ? brut.substring(0, 300) + "…" : brut);
            throw new IaIndisponibleException("La réponse de l'IA est inexploitable. Réessayez.");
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
