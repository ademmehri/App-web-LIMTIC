package org.projetweb.projetweb.controller;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AccesDocumentService;
import org.projetweb.projetweb.service.ia.BilanIaService;
import org.projetweb.projetweb.service.ia.ConnaissancesIaService;
import org.projetweb.projetweb.service.ia.AssistantPublicIaService;
import org.projetweb.projetweb.service.ia.ContenusIaService;
import org.projetweb.projetweb.service.ia.PublicationsIaService;
import org.projetweb.projetweb.service.ia.DocumentsIaService;
import org.projetweb.projetweb.service.ia.RedactionIaService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Aides de l'IA locale (Ollama). Sous /api/ia : débit limité par LimiteDebitIaFilter ; IA arrêtée → 503.
 * L'IA propose, une personne vérifie : aucune de ces routes ne publie quoi que ce soit.
 */
@RestController
@RequestMapping("/api/ia")
public class AssistantIaController {

    private final DocumentsIaService documentsIa;
    private final AccesDocumentService accesDocuments;
    private final RedactionIaService redaction;
    private final ConnaissancesIaService connaissances;
    private final BilanIaService bilan;
    private final PublicationsIaService publicationsIa;
    private final ContenusIaService contenus;
    private final AssistantPublicIaService assistantPublic;

    public AssistantIaController(DocumentsIaService documentsIa, AccesDocumentService accesDocuments,
                                 RedactionIaService redaction, ConnaissancesIaService connaissances,
                                 BilanIaService bilan, PublicationsIaService publicationsIa, ContenusIaService contenus,
                                 AssistantPublicIaService assistantPublic) {
        this.assistantPublic = assistantPublic;
        this.publicationsIa = publicationsIa;
        this.contenus = contenus;
        this.documentsIa = documentsIa;
        this.accesDocuments = accesDocuments;
        this.redaction = redaction;
        this.connaissances = connaissances;
        this.bilan = bilan;
    }

    // ── 1. Métadonnées d'un document ─────────────────────────────────

    /** Proposition pour le formulaire de vérification ; rien n'est enregistré. */
    @PostMapping("/documents/{id}/metadonnees")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public DocumentsIaService.Proposition metadonneesDocument(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {
        accesDocuments.verifier(id, acteur); // déposant ou administration, sinon 404
        return documentsIa.proposer(id);
    }

    // ── 2. Traduction des résumés ────────────────────────────────────

    public record DemandeTraduction(String texte, String langue) {}

    @PostMapping("/traduire")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public Map<String, String> traduire(@RequestBody DemandeTraduction d) {
        return Map.of("texte", redaction.traduire(d.texte(), d.langue()));
    }

    // ── 3. Trouver un expert (site public) ───────────────────────────

    @GetMapping("/experts")
    public List<ConnaissancesIaService.Expert> experts(@RequestParam String q) {
        return connaissances.experts(q);
    }

    // ── 4. Premier jet du bilan du rapport ───────────────────────────

    /** Chiffres du récapitulatif uniquement ; le texte n'est pas enregistré. */
    @PostMapping("/rapport/{annee}/bilan")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public BilanIaService.Bilan bilan(@PathVariable int annee) {
        return bilan.proposer(annee);
    }

    // ── 5. Formulaires : publication, actualité, messages ─────────────

    public record DemandeReference(String texte) {}
    public record DemandePublication(String titre, String resume, Long exclure) {}
    public record DemandeActualite(String source, Long id) {}

    @PostMapping("/publications/reference")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public PublicationsIaService.Reference reference(@RequestBody DemandeReference d) {
        return publicationsIa.decomposer(d.texte());
    }

    @PostMapping("/publications/axes")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public Map<String, List<PublicationsIaService.AxePropose>> axes(@RequestBody DemandePublication d) {
        return Map.of("axes", publicationsIa.axes(d.titre(), d.resume()));
    }

    @PostMapping("/publications/proches")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public List<PublicationsIaService.PublicationProche> proches(@RequestBody DemandePublication d) {
        return publicationsIa.proches(d.titre(), d.resume(), d.exclure());
    }

    @PostMapping("/actualites/brouillon")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public ContenusIaService.BrouillonActualite brouillonActualite(@RequestBody DemandeActualite d) {
        if (d.id() == null) throw new IllegalArgumentException("Choisissez la publication ou l'événement.");
        return contenus.brouillonActualite(d.source(), d.id());
    }

    /** Messages de contact : administration et direction, comme la messagerie. */
    @PostMapping("/contact/{id}/analyse")
    @PreAuthorize("hasRole('ADMIN')")
    public ContenusIaService.AnalyseMessage analyseMessage(@PathVariable Long id) {
        return contenus.analyserMessage(id);
    }

    // ── 6. Assistant public, avec sources ─────────────────────────────

    public record Question(String question) {}

    /** Ouvert aux visiteurs : ne lit que le contenu public ; débit limité par LimiteDebitIaFilter. */
    @PostMapping("/assistant")
    public AssistantPublicIaService.Reponse assistant(@RequestBody Question q) {
        return assistantPublic.repondre(q.question());
    }

    /**
     * Même réponse, diffusée au fil de l'eau (text/event-stream) : des événements {"t": "..."} puis un dernier
     * {"fin": {reponse, trouve, sources}} qui fait foi, ou {"erreur": "..."}.
     */
    @PostMapping(value = "/assistant/flux", produces = org.springframework.http.MediaType.TEXT_EVENT_STREAM_VALUE)
    public reactor.core.publisher.Flux<org.springframework.http.codec.ServerSentEvent<Map<String, Object>>> assistantFlux(
            @RequestBody Question q) {
        var preparation = assistantPublic.preparer(q.question());
        return assistantPublic.diffuser(preparation).map(m -> org.springframework.http.codec.ServerSentEvent.<Map<String, Object>>builder(
                m.texte() != null ? Map.of("t", m.texte()) : m.fin() != null ? Map.of("fin", m.fin()) : Map.of("erreur", m.erreur()))
                .build());
    }
}
