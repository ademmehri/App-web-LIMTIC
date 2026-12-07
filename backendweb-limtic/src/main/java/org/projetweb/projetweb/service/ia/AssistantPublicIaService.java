package org.projetweb.projetweb.service.ia;

import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.service.RechercheDocumentService;
import org.projetweb.projetweb.service.RechercheDocumentService.PassagePublic;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Point 6 : assistant public. Il répond seulement à partir du contenu public du laboratoire
 * (publications publiées et visibles, passages des documents en accès libre) et cite ses sources
 * numérotées. Si les sources ne contiennent pas la réponse, il le dit au lieu d'inventer.
 */
@Service
public class AssistantPublicIaService {

    /** Proximité minimale d'une publication (1 = identique) pour servir de source. */
    static final double SEUIL_PUBLICATION = 0.55;
    /** Distance cosinus maximale d'un passage de document (0 = identique). */
    static final double SEUIL_PASSAGE = 0.45;
    static final int MAX_SOURCES = 6;
    static final String INTROUVABLE = "Je n'ai pas trouvé cette information dans les publications et documents publics du laboratoire. "
            + "Essayez une autre formulation ou écrivez-nous depuis la page Contact.";
    private static final Pattern CITATION = Pattern.compile("\\[(\\d{1,2})]");

    public record Source(int numero, String type, Long id, String titre, Integer page) {}
    public record Reponse(String reponse, boolean trouve, List<Source> sources) {}

    /** Source envoyée à l'IA : sa référence publique et l'extrait qu'elle peut lire. */
    record Extrait(Source source, String texte) {}

    /** Sources retrouvées et consigne prête ; {@code prompt} null quand aucune source ne convient. */
    public record Preparation(List<Extrait> extraits, String prompt) {}

    /**
     * Un morceau de la réponse diffusée : du texte au fil de l'eau ({@code texte}), puis une dernière fois
     * la réponse vérifiée ({@code fin}), qui fait foi : citations invalides retirées, sources citées.
     */
    public record Morceau(String texte, Reponse fin, String erreur) {}

    /** Nombre de caractères retenus en fin de flux : de quoi repérer « INTROUVABLE » avant de l'afficher. */
    static final int RETENUE = 12;

    private final ModeleIa modele;
    private final ConnaissancesIaService connaissances;
    private final RechercheDocumentService documents;

    public AssistantPublicIaService(ModeleIa modele, ConnaissancesIaService connaissances, RechercheDocumentService documents) {
        this.modele = modele;
        this.connaissances = connaissances;
        this.documents = documents;
    }

    @Transactional(readOnly = true)
    public Reponse repondre(String question) {
        Preparation p = preparer(question);
        if (p.prompt() == null) return new Reponse(INTROUVABLE, false, List.of());
        return verifier(modele.demander(p.prompt()), p.extraits());
    }

    /**
     * Même réponse, diffusée au fil de l'eau. Le texte retenu en fin de flux évite d'afficher « INTROUVABLE » ;
     * le dernier morceau porte la réponse vérifiée, qui remplace le texte diffusé.
     */
    public Flux<Morceau> diffuser(Preparation p) {
        if (p.prompt() == null) return Flux.just(new Morceau(null, new Reponse(INTROUVABLE, false, List.of()), null));
        StringBuilder tout = new StringBuilder();
        int[] emis = {0};
        Set<Integer> numeros = new HashSet<>();
        p.extraits().forEach(e -> numeros.add(e.source().numero()));
        boolean[] cite = {false};
        Flux<Morceau> texte = modele.demanderFlux(p.prompt()).concatMap(jeton -> {
            tout.append(jeton);
            if (tout.toString().toUpperCase(Locale.ROOT).contains("INTROUV")) return Flux.empty();
            // Rien n'est montré avant la première citation valide : une réponse sans source serait remplacée
            // à la fin par « je n'ai pas trouvé », après avoir défilé à l'écran.
            if (!cite[0]) {
                Matcher m = CITATION.matcher(tout);
                while (m.find() && !cite[0]) cite[0] = numeros.contains(Integer.parseInt(m.group(1)));
                if (!cite[0]) return Flux.empty();
            }
            int jusque = Math.max(emis[0], tout.length() - RETENUE);
            if (jusque <= emis[0]) return Flux.empty();
            String bout = tout.substring(emis[0], jusque);
            emis[0] = jusque;
            return Flux.just(new Morceau(bout, null, null));
        });
        return texte
                .concatWith(Flux.defer(() -> Flux.just(new Morceau(null, verifier(tout.toString(), p.extraits()), null))))
                .onErrorResume(e -> Flux.just(new Morceau(null, null, e instanceof IaIndisponibleException && e.getMessage() != null
                        ? e.getMessage() : "L'assistant n'a pas pu répondre. Réessayez dans un instant.")));
    }

    /** Recherche des sources et consigne (lecture en base, avant la diffusion). */
    @Transactional(readOnly = true)
    public Preparation preparer(String question) {
        String q = ConnaissancesIaService.question(question);
        List<Extrait> extraits = sources(q);
        if (extraits.isEmpty()) return new Preparation(extraits, null);

        StringBuilder bloc = new StringBuilder();
        for (Extrait e : extraits) {
            bloc.append('[').append(e.source().numero()).append("] ").append(e.source().titre());
            if (e.source().page() != null) bloc.append(" (page ").append(e.source().page()).append(')');
            bloc.append('\n').append(e.texte()).append("\n\n");
        }
        String prompt = ("""
                Tu es l'assistant du site web du laboratoire de recherche LIMTIC.
                Réponds à la question UNIQUEMENT à partir des sources numérotées ci-dessous.
                - Réponds dans la langue de la question, en 2 à 5 phrases, sans titre.
                - Après chaque information, cite sa source entre crochets, par exemple [1] ou [2].
                - N'utilise aucune connaissance extérieure aux sources ; n'invente ni nom, ni chiffre, ni date.
                - Si les sources ne permettent pas de répondre, réponds exactement : INTROUVABLE

                Sources :
                %s
                Question : %s""".formatted(bloc, q));
        return new Preparation(extraits, prompt);
    }

    /** Publications puis passages de documents, numérotés de 1 à {@link #MAX_SOURCES}. */
    private List<Extrait> sources(String q) {
        List<ConnaissancesIaService.Proche> pubs = connaissances.proches(q, 6);
        List<PassagePublic> passages;
        try {
            passages = documents.passagesPublics(q, 6);
        } catch (RuntimeException e) {
            throw new IaIndisponibleException(e);
        }
        List<Extrait> out = new ArrayList<>();
        for (ConnaissancesIaService.Proche pr : pubs) {
            if (pr.similarite() < SEUIL_PUBLICATION || out.size() >= 3) continue;
            Publication p = pr.publication();
            String texte = (p.getResume() == null || p.getResume().isBlank()) ? p.getTitre() : ModeleIa.limiter(p.getResume(), 900);
            out.add(new Extrait(new Source(out.size() + 1, "PUBLICATION", p.getId(), p.getTitre(), null),
                    (p.getAnneePublication() > 0 ? "Publication de " + p.getAnneePublication() + ". " : "") + texte));
        }
        Set<String> vus = new HashSet<>();
        for (PassagePublic pa : passages) {
            if (pa.distance() > SEUIL_PASSAGE || out.size() >= MAX_SOURCES) continue;
            if (!vus.add(pa.documentId() + ":" + pa.page())) continue;
            out.add(new Extrait(new Source(out.size() + 1, "DOCUMENT", pa.documentId(), pa.titre(), pa.page()),
                    ModeleIa.limiter(pa.contenu(), 1200)));
        }
        return out;
    }

    /**
     * Réponse « INTROUVABLE » → message fixe, sans source. Sinon, seules les sources réellement citées
     * sont renvoyées, et une citation vers un numéro inexistant est retirée du texte.
     */
    static Reponse verifier(String brut, List<Extrait> extraits) {
        String r = brut == null ? "" : brut.replaceAll("```[a-z]*", "").trim();
        if (r.isEmpty() || r.toUpperCase(Locale.ROOT).contains("INTROUVABLE")) return new Reponse(INTROUVABLE, false, List.of());
        Map<Integer, Source> parNumero = new LinkedHashMap<>();
        extraits.forEach(e -> parNumero.put(e.source().numero(), e.source()));
        Set<Integer> cites = new TreeSet<>();
        StringBuilder texte = new StringBuilder();
        Matcher m = CITATION.matcher(r);
        while (m.find()) {
            int n = Integer.parseInt(m.group(1));
            if (parNumero.containsKey(n)) {
                cites.add(n);
                m.appendReplacement(texte, Matcher.quoteReplacement(m.group()));
            } else {
                m.appendReplacement(texte, "");
            }
        }
        m.appendTail(texte);
        String propre = texte.toString().replaceAll("[ \\t]+([.,;:])", "$1").replaceAll("[ \\t]{2,}", " ").trim();
        if (cites.isEmpty()) {
            // Réponse sans aucune citation : rien ne permet de la rattacher aux sources, elle n'est pas montrée.
            return new Reponse(INTROUVABLE, false, List.of());
        }
        if (propre.length() > 2000) propre = propre.substring(0, 2000).trim() + "…";
        return new Reponse(propre, true, cites.stream().map(parNumero::get).toList());
    }
}
