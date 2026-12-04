package org.projetweb.projetweb.service.rapport.controles;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Function;

/**
 * Extraction par Ollama des nombres cités dans le bilan F2 (« 12 publications », « 3 thèses ») : prompt court,
 * réponse JSON, délai maximal {@code rapport.controles.ollama.delai-secondes} (10 s). Ollama absent, trop lent ou
 * réponse illisible : {@link Optional#empty()} (le contrôle BILAN_CHIFFRES est alors sans objet, jamais bloquant).
 * Résultats mis en cache par texte (un échec pendant 5 minutes) ; {@link #oublier()} vide le cache (« Relancer »).
 */
@Component
public class ExtracteurChiffresBilan {

    private static final Logger log = LoggerFactory.getLogger(ExtracteurChiffresBilan.class);

    /** Indicateurs que l'on peut citer dans le bilan (clés du récapitulatif). */
    public static final List<String> INDICATEURS = List.of("doctorants", "masteriens", "cadres", "publications",
            "ouvrages", "chapitres", "brevets", "obtentions", "habilitations", "theses", "masteres", "seminaires",
            "conventions", "projets");

    private static final Duration ECHEC_VALABLE = Duration.ofMinutes(5);

    /** Nombre cité et indicateur reconnu ; {@code citation} : extrait du texte (« 12 publications »). */
    public record Chiffre(long nombre, String indicateur, String citation) {}

    private record EnCache(Optional<List<Chiffre>> resultat, Instant le) {}

    private final Function<String, String> modele;
    private final boolean actif;
    private final long delaiSecondes;
    private final ObjectMapper json = new ObjectMapper();
    private final Map<String, EnCache> cache = new ConcurrentHashMap<>();
    private final ExecutorService executeur = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "ollama-bilan");
        t.setDaemon(true);
        return t;
    });
    private final Clock horloge;

    @org.springframework.beans.factory.annotation.Autowired
    public ExtracteurChiffresBilan(ObjectProvider<ChatClient> chatClient,
                                   @Value("${rapport.controles.ollama.actif:true}") boolean actif,
                                   @Value("${rapport.controles.ollama.delai-secondes:10}") long delaiSecondes) {
        this(prompt -> {
            ChatClient c = chatClient.getIfAvailable();
            if (c == null) throw new IllegalStateException("Ollama non configuré");
            return c.prompt().user(prompt).call().content();
        }, actif, delaiSecondes, Clock.systemUTC());
    }

    /** Pour les tests : modèle simulé. */
    public ExtracteurChiffresBilan(Function<String, String> modele, boolean actif, long delaiSecondes, Clock horloge) {
        this.modele = modele;
        this.actif = actif;
        this.delaiSecondes = delaiSecondes;
        this.horloge = horloge;
    }

    public Optional<List<Chiffre>> extraire(String bilan) {
        if (!actif || bilan == null || bilan.isBlank()) return Optional.empty();
        String cle = bilan.trim();
        EnCache c = cache.get(cle);
        if (c != null && (c.resultat().isPresent() || c.le().plus(ECHEC_VALABLE).isAfter(horloge.instant()))) {
            return c.resultat();
        }
        Optional<List<Chiffre>> r = interroger(cle);
        cache.put(cle, new EnCache(r, horloge.instant()));
        return r;
    }

    public void oublier() {
        cache.clear();
    }

    private Optional<List<Chiffre>> interroger(String bilan) {
        Future<String> f = executeur.submit(() -> modele.apply(prompt(bilan)));
        try {
            // Le modèle recopie parfois l'exemple du prompt (« 12 publications ») : seuls les nombres
            // réellement présents dans le bilan sont gardés.
            return Optional.of(lire(f.get(delaiSecondes, TimeUnit.SECONDS)).stream()
                    .filter(c -> java.util.regex.Pattern.compile("(?<!\\d)" + c.nombre() + "(?!\\d)").matcher(bilan).find())
                    .toList());
        } catch (TimeoutException e) {
            f.cancel(true);
            log.info("Contrôle BILAN_CHIFFRES ignoré : Ollama n'a pas répondu en {} s.", delaiSecondes);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.info("Contrôle BILAN_CHIFFRES ignoré : {}", e.getCause() != null ? e.getCause().getMessage() : e.getMessage());
        }
        return Optional.empty();
    }

    static String prompt(String bilan) {
        return "Extrais du texte ci-dessous chaque nombre suivi d'un indicateur d'activité. "
                + "Indicateurs autorisés : " + String.join(", ", INDICATEURS) + ". "
                + "Ignore les années, les dates et les nombres sans indicateur. "
                + "Réponds uniquement par un tableau JSON, sans commentaire : "
                + "[{\"nombre\": 12, \"indicateur\": \"publications\", \"citation\": \"12 publications\"}]. "
                + "Tableau vide s'il n'y a rien.\nTexte : \"\"\"" + bilan.replace("\"\"\"", "\"") + "\"\"\"";
    }

    /** Tableau JSON de la réponse (texte autour toléré) ; indicateurs inconnus écartés. */
    List<Chiffre> lire(String reponse) throws Exception {
        if (reponse == null) throw new IllegalStateException("réponse vide");
        int a = reponse.indexOf('['), b = reponse.lastIndexOf(']');
        if (a < 0 || b < a) throw new IllegalStateException("réponse sans tableau JSON");
        JsonNode n = json.readTree(reponse.substring(a, b + 1));
        List<Chiffre> out = new ArrayList<>();
        for (JsonNode x : n) {
            String ind = x.path("indicateur").asText("").trim().toLowerCase(Locale.ROOT);
            if (!INDICATEURS.contains(ind) || !x.path("nombre").canConvertToLong()) continue;
            long nombre = x.path("nombre").asLong();
            String citation = x.path("citation").asText(nombre + " " + ind);
            out.add(new Chiffre(nombre, ind, citation));
        }
        return out;
    }

    @PreDestroy
    void arreter() {
        executeur.shutdownNow();
    }
}
