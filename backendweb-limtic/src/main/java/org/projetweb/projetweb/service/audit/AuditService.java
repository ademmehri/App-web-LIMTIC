package org.projetweb.projetweb.service.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.AuditLog;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.audit.AuditLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Écriture du journal d'audit, appelée par les services métier.
 * <ul>
 *   <li>Dans une transaction, l'entrée est écrite <b>après le commit</b> (une action annulée n'est pas
 *       journalisée), dans sa propre transaction ;</li>
 *   <li>un échec du journal (base, sérialisation…) est seulement consigné dans les logs : il n'annule
 *       jamais l'action métier et ne remonte jamais d'exception ;</li>
 *   <li>utilisateur, IP et navigateur sont lus au moment de l'appel (requête HTTP en cours, ou contexte
 *       capturé avant un traitement en arrière-plan).</li>
 * </ul>
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    /** Contexte de la requête d'origine, transmis aux traitements asynchrones (import, génération). */
    public record Contexte(String ip, String navigateur, String systeme, OrigineAudit origine) {
        public Contexte origine(OrigineAudit o) {
            return new Contexte(ip, navigateur, systeme, o);
        }
    }

    private static final ThreadLocal<Contexte> CONTEXTE = new ThreadLocal<>();

    private final AuditLogRepository repository;
    private final ObjectMapper json;
    private final TransactionTemplate nouvelleTransaction;
    private final Clock horloge;

    public AuditService(AuditLogRepository repository, ObjectMapper json, PlatformTransactionManager transactions,
                        Optional<Clock> horloge) {
        this.repository = repository;
        this.json = json;
        this.nouvelleTransaction = new TransactionTemplate(transactions);
        this.nouvelleTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.horloge = horloge.orElse(Clock.systemUTC());
    }

    // ─── Écriture ──────────────────────────────────────────────────────────

    /** Journalise l'événement ; ne lève jamais d'exception. */
    public void enregistrer(EvenementAudit e) {
        try {
            AuditLog entree = construire(e);
            log.info("[AUDIT] action={} type={} element={} auteur={} origine={}", entree.getAction(), entree.getType(),
                    entree.getElementId(), entree.getEmail() == null ? "systeme" : entree.getEmail(), entree.getOrigine());
            if (TransactionSynchronizationManager.isSynchronizationActive()
                    && TransactionSynchronizationManager.isActualTransactionActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        ecrire(entree);
                    }
                });
            } else {
                ecrire(entree);
            }
        } catch (RuntimeException ex) {
            log.warn("Journal d'audit : entrée non enregistrée ({} {}) : {}", e == null ? null : e.action(),
                    e == null ? null : e.type(), ex.toString());
        }
    }

    private void ecrire(AuditLog entree) {
        try {
            nouvelleTransaction.executeWithoutResult(s -> {
                repository.save(entree);
                if (entree.getAction() == ActionAudit.SUPPRESSION && entree.getElementId() != null) {
                    repository.marquerSupprime(entree.getType(), entree.getElementId());
                }
            });
        } catch (RuntimeException ex) {
            log.warn("Journal d'audit : écriture impossible ({} {} {}) : {}", entree.getAction(), entree.getType(),
                    entree.getElementId(), ex.toString());
        }
    }

    AuditLog construire(EvenementAudit e) {
        Compte acteur = e.acteur() != null ? e.acteur() : compteConnecte();
        Contexte ctx = CONTEXTE.get() != null ? CONTEXTE.get() : contexteRequete();

        AuditLog a = new AuditLog();
        a.setUid(UUID.randomUUID().toString());
        a.setDate(Instant.now(horloge));
        a.setAction(e.action());
        a.setType(e.type());
        a.setElementId(e.elementId() == null ? null : DonneesAudit.ligne(String.valueOf(e.elementId()), 80));
        a.setLibelle(DonneesAudit.ligne(e.libelle(), 500));
        a.setMotif(DonneesAudit.ligne(e.motif(), 1000));
        a.setFichier(DonneesAudit.ligne(e.fichier(), 255));
        a.setLignes(e.lignes());
        if (acteur != null) {
            a.setCompteId(acteur.getId());
            a.setEmail(acteur.getEmail());
            a.setAuteurNom(nom(acteur));
            a.setRole(role(acteur));
        } else if (e.action() == ActionAudit.CONNEXION_ECHOUEE || (e.origine() != null && e.origine() != OrigineAudit.SYSTEME)) {
            a.setAuteurNom("Visiteur non identifié"); // connexion refusée, formulaire public
            a.setRole("VISITEUR");
        } else {
            a.setAuteurNom("Système");
            a.setRole("SYSTEME");
        }
        OrigineAudit origine = e.origine() != null ? e.origine()
                : ctx != null && ctx.origine() != null ? ctx.origine()
                : acteur == null && e.action() != ActionAudit.CONNEXION_ECHOUEE ? OrigineAudit.SYSTEME
                : OrigineAudit.BACK_OFFICE;
        a.setOrigine(origine);
        if (ctx != null) {
            a.setIp(ctx.ip());
            a.setNavigateur(ctx.navigateur());
            a.setSysteme(ctx.systeme());
        }
        a.setAvant(etat(e.avant()));
        a.setApres(etat(e.apres()));
        a.setRecherche(DonneesAudit.ligne(DonneesAudit.sansAccents(
                a.getAuteurNom() + " " + (a.getEmail() == null ? "" : a.getEmail()) + " "
                        + (a.getLibelle() == null ? "" : a.getLibelle())), 1000));
        return a;
    }

    private String etat(Object o) {
        try {
            return DonneesAudit.json(o, json);
        } catch (RuntimeException ex) {
            log.warn("Journal d'audit : état non sérialisable ({}) : {}", o.getClass().getSimpleName(), ex.toString());
            return null;
        }
    }

    // ─── Contexte ──────────────────────────────────────────────────────────

    /** Contexte de la requête en cours (ou celui déjà transmis), à passer à un traitement en arrière-plan. */
    public Contexte capturer() {
        Contexte c = CONTEXTE.get();
        return c != null ? c : contexteRequete();
    }

    /** Exécute {@code action} avec ce contexte (IP, navigateur, origine) : traitement asynchrone, import. */
    public <T> T avec(Contexte c, Supplier<T> action) {
        Contexte precedent = CONTEXTE.get();
        CONTEXTE.set(c);
        try {
            return action.get();
        } finally {
            if (precedent == null) CONTEXTE.remove();
            else CONTEXTE.set(precedent);
        }
    }

    public void avec(Contexte c, Runnable action) {
        avec(c, () -> {
            action.run();
            return null;
        });
    }

    private static Contexte contexteRequete() {
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (!(attrs instanceof ServletRequestAttributes s)) return null;
        HttpServletRequest r = s.getRequest();
        AgentUtilisateur.Resultat ua = AgentUtilisateur.analyser(r.getHeader(HttpHeaders.USER_AGENT));
        String ip = r.getRemoteAddr();
        return new Contexte(ip == null ? null : DonneesAudit.ligne(ip, 64), ua.navigateur(), ua.systeme(), null);
    }

    private static Compte compteConnecte() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof Compte c ? c : null;
    }

    // ─── Libellés ──────────────────────────────────────────────────────────

    /** Rôle affiché par le journal. */
    public static String role(Compte c) {
        if (c == null || c.getRole() == null) return "SYSTEME";
        return role(c.getRole());
    }

    public static String role(Role r) {
        return switch (r) {
            case ROLE_ADMIN -> "ADMIN";
            case ROLE_DIRECTEUR -> "DIRECTEUR";
            case ROLE_MODERATEUR -> "CHERCHEUR";
            case ROLE_UTILISATEUR -> "UTILISATEUR";
        };
    }

    /** « Prénom Nom », sinon l'e-mail. */
    public static String nom(Compte c) {
        if (c == null) return "Système";
        String n = ((c.getPrenom() == null ? "" : c.getPrenom()) + " " + (c.getNom() == null ? "" : c.getNom())).trim();
        return n.isEmpty() ? c.getEmail() : n;
    }
}
