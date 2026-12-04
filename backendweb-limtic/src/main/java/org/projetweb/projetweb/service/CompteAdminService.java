package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.AuthDtoss.CompteDto;
import org.projetweb.projetweb.dto.AuthDtoss.CreationCompteAdminRequest;
import org.projetweb.projetweb.dto.AuthDtoss.ModificationCompteRequest;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

/**
 * Gestion des comptes par l'administration (/api/admin/comptes) et règles d'attribution des rôles.
 * <ul>
 *   <li>{@code ROLE_DIRECTEUR} ne s'obtient que par promotion du compte lié à la fiche chercheur
 *       marquée « directeur » (même règle que la détection du front, {@code AdminAccess.isDirector()}),
 *       par le directeur en place, ou par un administrateur tant qu'aucun directeur actif n'existe ;</li>
 *   <li>le compte du directeur n'est modifiable que par un directeur ;</li>
 *   <li>personne ne change son propre rôle, ne désactive ni ne supprime son propre compte.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class CompteAdminService {

    private final CompteRepository compteRepository;
    private final ChercheurRepository chercheurRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokenService;
    private final AuditService audit;

    @Transactional(readOnly = true)
    public List<CompteDto> lister() {
        return compteRepository.findAll().stream().map(CompteDto::de).toList();
    }

    @Transactional(readOnly = true)
    public CompteDto obtenir(Long id) {
        return CompteDto.de(charger(id));
    }

    public CompteDto creer(CreationCompteAdminRequest r) {
        Role role = r.getRole() == null ? Role.ROLE_UTILISATEUR : r.getRole();
        if (role == Role.ROLE_DIRECTEUR) {
            throw new IllegalArgumentException("Le rôle directeur ne s'attribue pas à la création : "
                    + "promouvez le compte lié à la fiche du directeur.");
        }
        if (compteRepository.existsByEmail(r.getEmail())) {
            throw new CompteDejaExistantException("Cet e-mail est déjà utilisé.");
        }
        Compte compte = Compte.builder()
                .nom(r.getNom().trim())
                .prenom(r.getPrenom().trim())
                .email(r.getEmail().trim())
                .motDePasse(passwordEncoder.encode(r.getMotDePasse()))
                .motDePasseProvisoire(Boolean.TRUE.equals(r.getMotDePasseProvisoire()))
                .role(role)
                .actif(true)
                .build();
        CompteDto cree = CompteDto.de(compteRepository.save(compte));
        journal(ActionAudit.CREATION, cree, null, cree, null);
        return cree;
    }

    private void journal(ActionAudit action, CompteDto cible, CompteDto avant, CompteDto apres, String motif) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.COMPTE, cible.id(), cible.email())
                .avant(avant).apres(apres).motif(motif));
    }

    public CompteDto modifier(Long id, ModificationCompteRequest r, Compte acteur) {
        Compte cible = charger(id);
        protegerDirecteur(cible, acteur);
        CompteDto avant = CompteDto.de(cible);
        appliquerIdentite(cible, r);
        CompteDto apres = CompteDto.de(compteRepository.save(cible));
        journal(ActionAudit.MODIFICATION, apres, avant, apres, null);
        return apres;
    }

    /** PUT /api/compte/moi : le compte connecté modifie son identité (journalisé). */
    public Compte modifierMoi(Compte compte, ModificationCompteRequest r) {
        CompteDto avant = CompteDto.de(compte);
        appliquerIdentite(compte, r);
        Compte enregistre = compteRepository.save(compte);
        CompteDto apres = CompteDto.de(enregistre);
        journal(ActionAudit.MODIFICATION, apres, avant, apres, "Profil modifié par son titulaire");
        return enregistre;
    }

    /** Applique nom, prénom et e-mail ; un changement d'e-mail invalide les sessions du compte. */
    public Compte appliquerIdentite(Compte cible, ModificationCompteRequest r) {
        String email = r.email().trim();
        boolean emailChange = !email.equalsIgnoreCase(cible.getEmail());
        if (emailChange && compteRepository.existsByEmail(email)) {
            throw new CompteDejaExistantException("Cet e-mail est déjà utilisé.");
        }
        cible.setNom(r.nom().trim());
        cible.setPrenom(r.prenom().trim());
        cible.setEmail(email);
        if (emailChange && cible.getId() != null) refreshTokenService.supprimerParCompte(cible);
        return cible;
    }

    public CompteDto changerRole(Long id, String valeur, Compte acteur) {
        Role nouveau = lireRole(valeur);
        Compte cible = charger(id);
        refuserSoiMeme(cible, acteur, "modifier votre propre rôle");
        protegerDirecteur(cible, acteur);
        if (nouveau == Role.ROLE_DIRECTEUR) verifierPromotionDirecteur(cible, acteur);
        CompteDto avant = CompteDto.de(cible);
        cible.setRole(nouveau);
        refreshTokenService.supprimerParCompte(cible);
        log.info("Rôle du compte [id={}] changé en {} par le compte [id={}]", id, nouveau, acteur.getId());
        CompteDto apres = CompteDto.de(compteRepository.save(cible));
        journal(ActionAudit.MODIFICATION, apres, avant, apres, "Rôle : " + nouveau);
        return apres;
    }

    public CompteDto changerActif(Long id, boolean actif, Compte acteur) {
        Compte cible = charger(id);
        if (!actif) refuserSoiMeme(cible, acteur, "désactiver votre propre compte");
        protegerDirecteur(cible, acteur);
        CompteDto avant = CompteDto.de(cible);
        cible.setActif(actif);
        if (!actif) refreshTokenService.supprimerParCompte(cible);
        CompteDto apres = CompteDto.de(compteRepository.save(cible));
        journal(ActionAudit.MODIFICATION, apres, avant, apres, actif ? "Compte activé" : "Compte désactivé");
        return apres;
    }

    public void supprimer(Long id, Compte acteur) {
        Compte cible = charger(id);
        refuserSoiMeme(cible, acteur, "supprimer votre propre compte");
        protegerDirecteur(cible, acteur);
        refreshTokenService.supprimerParCompte(cible);
        CompteDto avant = CompteDto.de(cible);
        compteRepository.delete(cible);
        journal(ActionAudit.SUPPRESSION, avant, avant, null, null);
    }

    // ─── Règles ──────────────────────────────────────────────────────────

    private void verifierPromotionDirecteur(Compte cible, Compte acteur) {
        if (acteur.getRole() != Role.ROLE_DIRECTEUR
                && compteRepository.existsByRoleAndActifTrue(Role.ROLE_DIRECTEUR)) {
            throw new AccessDeniedException("Seul le directeur peut attribuer le rôle directeur.");
        }
        Chercheur fiche = chercheurRepository.findFirstByDirecteurTrue().orElseThrow(() ->
                new IllegalArgumentException("Aucune fiche chercheur n'est marquée « directeur » : "
                        + "désignez d'abord le directeur dans sa fiche."));
        if (fiche.getCompte() == null || !Objects.equals(fiche.getCompte().getId(), cible.getId())) {
            throw new IllegalArgumentException(
                    "Le rôle directeur est réservé au compte lié à la fiche du directeur du laboratoire.");
        }
        if (!cible.isActif()) {
            throw new IllegalArgumentException("Le compte doit être actif pour recevoir le rôle directeur.");
        }
    }

    private void protegerDirecteur(Compte cible, Compte acteur) {
        if (cible.getRole() == Role.ROLE_DIRECTEUR && acteur.getRole() != Role.ROLE_DIRECTEUR) {
            throw new AccessDeniedException("Seul le directeur peut modifier le compte du directeur.");
        }
    }

    private void refuserSoiMeme(Compte cible, Compte acteur, String action) {
        if (Objects.equals(cible.getId(), acteur.getId())) {
            throw new IllegalArgumentException("Vous ne pouvez pas " + action + ".");
        }
    }

    private Role lireRole(String valeur) {
        if (valeur == null || valeur.isBlank()) throw new IllegalArgumentException("Le rôle est obligatoire.");
        try {
            return Role.valueOf(valeur.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Rôle inconnu : " + valeur + ".");
        }
    }

    private Compte charger(Long id) {
        return compteRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Compte", id));
    }
}
