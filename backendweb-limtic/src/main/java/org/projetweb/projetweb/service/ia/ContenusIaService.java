package org.projetweb.projetweb.service.ia;

import com.fasterxml.jackson.databind.JsonNode;
import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.ModeratorModel.ContactMessage;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.ModeratorRepository.ContactMessageRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.PublicationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Set;

/**
 * Point 5 : brouillon d'actualité à partir d'une publication ou d'un événement, et tri des messages
 * de contact avec une réponse type. Rien n'est publié ni envoyé : la personne relit, corrige et décide.
 */
@Service
public class ContenusIaService {

    static final Set<String> CATEGORIES = Set.of("PARTENARIAT", "CANDIDATURE", "PRESSE", "INFORMATION", "SPAM", "AUTRE");
    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.FRENCH);

    public record BrouillonActualite(String titre, String resume, String contenu) {}
    public record AnalyseMessage(String categorie, String resume, String reponse) {}

    private final ModeleIa modele;
    private final PublicationRepository publications;
    private final EventRepository evenements;
    private final ContactMessageRepository messages;

    public ContenusIaService(ModeleIa modele, PublicationRepository publications, EventRepository evenements,
                             ContactMessageRepository messages) {
        this.modele = modele;
        this.publications = publications;
        this.evenements = evenements;
        this.messages = messages;
    }

    // ── Brouillon d'actualité ─────────────────────────────────────────

    @Transactional(readOnly = true)
    public BrouillonActualite brouillonActualite(String source, Long id) {
        String faits = switch (source == null ? "" : source.trim().toUpperCase(Locale.ROOT)) {
            case "PUBLICATION" -> faitsPublication(id);
            case "EVENEMENT" -> faitsEvenement(id);
            default -> throw new IllegalArgumentException("Source : PUBLICATION ou EVENEMENT.");
        };
        JsonNode r = modele.demanderJson("""
                Rédige en français une courte actualité pour le site web du laboratoire de recherche LIMTIC,
                à partir des faits ci-dessous. N'ajoute AUCUN fait, chiffre, nom ou date absent des faits.
                Ton clair, accessible au grand public, sans superlatif.
                Réponds UNIQUEMENT avec ce JSON :
                {"titre": "titre de 60 à 90 caractères",
                 "resume": "chapeau de 1 à 2 phrases, 220 caractères au plus",
                 "paragraphes": ["paragraphe 1", "paragraphe 2", "paragraphe 3 facultatif"]}

                Faits :
                %s
                """.formatted(faits));
        String titre = ModeleIa.texte(r, "titre");
        String resume = ModeleIa.texte(r, "resume");
        StringBuilder html = new StringBuilder();
        JsonNode ps = r.get("paragraphes");
        if (ps != null && ps.isArray()) {
            for (JsonNode p : ps) {
                String t = p.asText("").trim();
                if (!t.isEmpty() && html.length() < 6000) html.append("<p>").append(echapper(t)).append("</p>");
            }
        }
        if (titre == null || html.isEmpty()) throw new IaIndisponibleException("Le brouillon proposé est incomplet. Réessayez.");
        return new BrouillonActualite(couper(titre, 150), resume == null ? "" : couper(resume, 260), html.toString());
    }

    private String faitsPublication(Long id) {
        Publication p = publications.findById(id).filter(x -> PublicationService.visible(x, null))
                .orElseThrow(() -> new ResourceNotFoundException("Publication publiée introuvable : " + id + "."));
        StringBuilder f = new StringBuilder("Publication scientifique du laboratoire.\n");
        f.append("Titre : ").append(p.getTitre()).append('\n');
        if (p.getAnneePublication() > 0) f.append("Année : ").append(p.getAnneePublication()).append('\n');
        if (p.getAuteurs() != null && !p.getAuteurs().isEmpty()) {
            f.append("Auteurs : ");
            p.getAuteurs().forEach(a -> f.append((a.getPrenom() == null ? "" : a.getPrenom() + " ") + a.getNom()).append(a.isInterne() ? " (LIMTIC)" : "").append(", "));
            f.setLength(f.length() - 2);
            f.append('\n');
        }
        String support = p.getRevue() != null ? "Revue : " + p.getRevue() : p.getConference() != null ? "Conférence : " + p.getConference() : null;
        if (support != null) f.append(support).append('\n');
        if (p.getResume() != null) f.append("Résumé : ").append(ModeleIa.limiter(p.getResume(), 2000)).append('\n');
        return f.toString();
    }

    private String faitsEvenement(Long id) {
        Event e = evenements.findById(id).orElseThrow(() -> new ResourceNotFoundException("Événement introuvable : " + id + "."));
        StringBuilder f = new StringBuilder("Événement organisé par le laboratoire.\n");
        f.append("Titre : ").append(e.getTitle()).append('\n');
        if (e.getType() != null) f.append("Type : ").append(e.getType().name().replace('_', ' ').toLowerCase(Locale.ROOT)).append('\n');
        if (e.getStartDate() != null) f.append("Date : ").append(e.getStartDate().format(JOUR)).append('\n');
        if (e.getLocation() != null) f.append("Lieu : ").append(e.getLocation()).append('\n');
        if (e.getSpeakers() != null) f.append("Intervenants : ").append(e.getSpeakers()).append('\n');
        if (e.getDescription() != null) f.append("Description : ").append(ModeleIa.limiter(e.getDescription(), 2000)).append('\n');
        return f.toString();
    }

    // ── Tri des messages de contact ───────────────────────────────────

    @Transactional(readOnly = true)
    public AnalyseMessage analyserMessage(Long id) {
        ContactMessage m = messages.findById(id).orElseThrow(() -> new ResourceNotFoundException("Message introuvable : " + id + "."));
        JsonNode r = modele.demanderJson("""
                Tu aides l'administration du laboratoire LIMTIC à traiter un message reçu par le formulaire de contact.
                1. Classe-le dans UNE catégorie : PARTENARIAT, CANDIDATURE, PRESSE, INFORMATION, SPAM, AUTRE.
                2. Résume-le en une phrase.
                3. Propose une réponse courte et polie en français, signée « L'équipe du LIMTIC », sans promettre
                   de décision, de date ni de rendez-vous. Pour un SPAM, la réponse est vide.
                Réponds UNIQUEMENT avec ce JSON : {"categorie": "...", "resume": "...", "reponse": "..."}

                Expéditeur : %s
                Sujet : %s
                Message : %s
                """.formatted(ModeleIa.limiter(m.getNom(), 100), ModeleIa.limiter(m.getSujet(), 200), ModeleIa.limiter(m.getMessage(), 3000)));
        String cat = ModeleIa.texte(r, "categorie");
        cat = cat != null && CATEGORIES.contains(cat.trim().toUpperCase(Locale.ROOT)) ? cat.trim().toUpperCase(Locale.ROOT) : "AUTRE";
        String reponse = "SPAM".equals(cat) ? "" : ModeleIa.texte(r, "reponse");
        return new AnalyseMessage(cat, couper(ModeleIa.texte(r, "resume") == null ? "" : ModeleIa.texte(r, "resume"), 300),
                reponse == null ? "" : couper(reponse, 2000));
    }

    static String echapper(String t) {
        return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static String couper(String s, int max) {
        return s.length() > max ? s.substring(0, max).trim() : s;
    }
}
