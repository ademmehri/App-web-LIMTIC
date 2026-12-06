package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.Axe;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.Demande;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.DepotDemande;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DemandeRoleChercheur;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutDemandeRole;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DemandeRoleChercheurRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Demande de rôle chercheur : un compte « Utilisateur » se déclare membre du LIMTIC ; l'administration
 * l'accepte (rôle Chercheur et fiche chercheur en brouillon, à compléter et valider) ou la refuse avec un motif.
 * Le rôle n'est jamais attribué sans décision humaine.
 */
@Service
public class DemandeRoleChercheurService {

    /** Grades d'enseignant-chercheur (codes du formulaire chercheur et du rapport F3). */
    public static final Map<String, String> GRADES = Map.of(
            "PR", "Professeur", "MC", "Maître de conférences", "MT", "Maître technologue",
            "MA", "Maître assistant", "TE", "Technologue", "AS", "Assistant");
    private static final Pattern TELEPHONE = Pattern.compile("^\\+?[0-9 .-]{8,20}$");
    static final int MAX_AXES = 5;

    private final DemandeRoleChercheurRepository demandes;
    private final CompteRepository comptes;
    private final ChercheurRepository chercheurs;
    private final DomaineRepository domaines;
    private final RefreshTokenService refreshTokens;
    private final AuditService audit;

    public DemandeRoleChercheurService(DemandeRoleChercheurRepository demandes, CompteRepository comptes,
                                       ChercheurRepository chercheurs, DomaineRepository domaines,
                                       RefreshTokenService refreshTokens, AuditService audit) {
        this.demandes = demandes;
        this.comptes = comptes;
        this.chercheurs = chercheurs;
        this.domaines = domaines;
        this.refreshTokens = refreshTokens;
        this.audit = audit;
    }

    // ── Côté demandeur ───────────────────────────────────────────────

    @Transactional
    public Demande deposer(Compte compte, DepotDemande r) {
        if (compte.getRole() != Role.ROLE_UTILISATEUR) {
            throw new IllegalArgumentException("Votre compte a déjà accès à l'espace des membres du laboratoire.");
        }
        if (demandes.existsByCompteIdAndStatut(compte.getId(), StatutDemandeRole.EN_ATTENTE)) {
            throw new IllegalArgumentException("Une demande est déjà en cours d'examen par l'administration.");
        }
        String grade = r.grade() == null ? "" : r.grade().trim().toUpperCase(Locale.ROOT);
        if (!GRADES.containsKey(grade)) throw new IllegalArgumentException("Grade inconnu.");
        String telephone = r.telephone().trim();
        if (!TELEPHONE.matcher(telephone).matches()) {
            throw new IllegalArgumentException("Téléphone invalide : 8 à 20 chiffres, espaces, points ou tirets.");
        }
        if (chercheurs.existsByTelephone(telephone)) {
            throw new IllegalArgumentException("Ce téléphone est déjà utilisé par une fiche chercheur. Contactez l'administration.");
        }
        List<Long> ids = r.domaineIds().stream().filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty() || ids.size() > MAX_AXES) {
            throw new IllegalArgumentException("Choisissez entre 1 et " + MAX_AXES + " axes de recherche.");
        }
        if (domaines.findAllById(ids).size() != ids.size()) throw new IllegalArgumentException("Axe de recherche inconnu.");

        DemandeRoleChercheur d = new DemandeRoleChercheur();
        d.setCompte(compte);
        d.setGrade(grade);
        d.setTelephone(telephone);
        d.setInstitution(r.institution().trim());
        d.setDomaineIds(joindre(ids));
        d.setMessage(r.message() == null || r.message().isBlank() ? null : r.message().trim());
        DemandeRoleChercheur cree = demandes.save(d);
        audit.enregistrer(EvenementAudit.de(ActionAudit.CREATION, TypeAudit.COMPTE, compte.getId(), compte.getEmail())
                .motif("Demande de rôle chercheur déposée"));
        return dto(cree);
    }

    /** Dernière demande du compte, quelle que soit son issue. */
    @Transactional(readOnly = true)
    public Optional<Demande> derniere(Compte compte) {
        return demandes.findFirstByCompteIdOrderByDateDemandeDescIdDesc(compte.getId()).map(this::dto);
    }

    @Transactional
    public Demande annuler(Compte compte) {
        DemandeRoleChercheur d = demandes.findFirstByCompteIdOrderByDateDemandeDescIdDesc(compte.getId())
                .filter(x -> x.getStatut() == StatutDemandeRole.EN_ATTENTE)
                .orElseThrow(() -> new ResourceNotFoundException("Aucune demande en attente."));
        d.setStatut(StatutDemandeRole.ANNULEE);
        d.setDateTraitement(LocalDateTime.now());
        d.setTraitePar(compte.getEmail());
        return dto(d);
    }

    // ── Côté administration ──────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Demande> lister(StatutDemandeRole statut) {
        List<DemandeRoleChercheur> l = statut == null
                ? demandes.findAllByOrderByDateDemandeDesc()
                : demandes.findByStatutOrderByDateDemandeAsc(statut);
        return l.stream().map(this::dto).toList();
    }

    @Transactional(readOnly = true)
    public long enAttente() {
        return demandes.countByStatut(StatutDemandeRole.EN_ATTENTE);
    }

    /**
     * Rôle Chercheur et fiche chercheur en brouillon (grade, téléphone, établissement, axes) ; une fiche déjà
     * reliée au compte est conservée. Les sessions ouvertes sont fermées pour que le nouveau rôle s'applique.
     */
    @Transactional
    public Demande accepter(Long id, Compte acteur) {
        DemandeRoleChercheur d = enAttente(id);
        Compte compte = d.getCompte();
        if (compte.getId().equals(acteur.getId())) throw new IllegalArgumentException("Vous ne pouvez pas traiter votre propre demande.");

        Chercheur fiche = chercheurs.findByCompteId(compte.getId()).orElse(null);
        if (fiche == null) {
            if (chercheurs.existsByTelephone(d.getTelephone())) {
                throw new IllegalArgumentException("Le téléphone de la demande est déjà utilisé par une autre fiche chercheur.");
            }
            List<Domaine> axes = domaines.findAllById(ids(d.getDomaineIds()));
            if (axes.isEmpty()) throw new IllegalArgumentException("Les axes demandés n'existent plus : refusez la demande ou demandez-en une nouvelle.");
            fiche = Chercheur.builder()
                    .compte(compte)
                    .telephone(d.getTelephone())
                    .institution(d.getInstitution())
                    .grade(d.getGrade())
                    .domaines(new ArrayList<>(axes))
                    .build();
            fiche = chercheurs.save(fiche);
            audit.enregistrer(EvenementAudit.de(ActionAudit.CREATION, TypeAudit.CHERCHEUR, fiche.getId(),
                            (compte.getPrenom() + " " + compte.getNom()).trim())
                    .apres(ChercheurService.etat(fiche)).motif("Demande de rôle chercheur acceptée"));
        }
        Role avant = compte.getRole();
        if (avant == Role.ROLE_UTILISATEUR) {
            compte.setRole(Role.ROLE_MODERATEUR);
            comptes.save(compte);
            refreshTokens.supprimerParCompte(compte);
            audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, TypeAudit.COMPTE, compte.getId(), compte.getEmail())
                    .avant(Map.of("role", avant.name())).apres(Map.of("role", Role.ROLE_MODERATEUR.name()))
                    .motif("Rôle : ROLE_MODERATEUR (demande de rôle chercheur acceptée)"));
        }
        d.setStatut(StatutDemandeRole.ACCEPTEE);
        d.setDateTraitement(LocalDateTime.now());
        d.setTraitePar(acteur.getEmail());
        d.setChercheurId(fiche.getId());
        return dto(d);
    }

    @Transactional
    public Demande refuser(Long id, String motif, Compte acteur) {
        DemandeRoleChercheur d = enAttente(id);
        if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Indiquez le motif du refus.");
        d.setStatut(StatutDemandeRole.REFUSEE);
        d.setMotifRefus(motif.trim().length() > 500 ? motif.trim().substring(0, 500) : motif.trim());
        d.setDateTraitement(LocalDateTime.now());
        d.setTraitePar(acteur.getEmail());
        audit.enregistrer(EvenementAudit.de(ActionAudit.REJET, TypeAudit.COMPTE, d.getCompte().getId(), d.getCompte().getEmail())
                .motif("Demande de rôle chercheur refusée : " + d.getMotifRefus()));
        return dto(d);
    }

    private DemandeRoleChercheur enAttente(Long id) {
        DemandeRoleChercheur d = demandes.findById(id).orElseThrow(() -> new ResourceNotFoundException("Demande", id));
        if (d.getStatut() != StatutDemandeRole.EN_ATTENTE) {
            throw new IllegalArgumentException("Cette demande a déjà été traitée.");
        }
        return d;
    }

    // ── Conversion ───────────────────────────────────────────────────

    private Demande dto(DemandeRoleChercheur d) {
        Compte c = d.getCompte();
        Map<Long, String> noms = new HashMap<>();
        domaines.findAllById(ids(d.getDomaineIds())).forEach(x -> noms.put(x.getId(), x.getNom()));
        List<Axe> axes = ids(d.getDomaineIds()).stream().filter(noms::containsKey).map(i -> new Axe(i, noms.get(i))).toList();
        return new Demande(d.getId(), c.getId(), c.getPrenom(), c.getNom(), c.getEmail(), c.getRole().name(),
                d.getGrade(), d.getTelephone(), d.getInstitution(), axes, d.getMessage(), d.getStatut(),
                d.getMotifRefus(), d.getDateDemande(), d.getDateTraitement(), d.getTraitePar(), d.getChercheurId());
    }

    static String joindre(List<Long> ids) {
        StringJoiner j = new StringJoiner(",");
        ids.forEach(i -> j.add(String.valueOf(i)));
        return j.toString();
    }

    static List<Long> ids(String s) {
        if (s == null || s.isBlank()) return List.of();
        List<Long> out = new ArrayList<>();
        for (String p : s.split(",")) {
            try { out.add(Long.valueOf(p.trim())); } catch (NumberFormatException ignore) { /* valeur corrompue ignorée */ }
        }
        return out;
    }
}
