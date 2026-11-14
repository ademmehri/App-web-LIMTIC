package org.projetweb.projetweb.service;

import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ChercheurDtos.CreationChercheurRequest;
import org.projetweb.projetweb.dto.ChercheurDtos.ModificationChercheurRequest;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.exception.DomaineIntrouvableException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class ChercheurService {

    private final ChercheurRepository chercheurRepository;
    private final DomaineRepository domaineRepository;
    private final CompteRepository compteRepository;
    private final PasswordEncoder passwordEncoder;

    // ─── Créer chercheur + compte ──────────────────────────────────────────

    @Transactional
    public Chercheur creerChercheur(CreationChercheurRequest request) {

        // ── Vérifications unicité ──────────────────────────────────────────
        if (chercheurRepository.existsByTelephone(request.getTelephone())) {
            throw new IllegalArgumentException("Le téléphone " +
                    request.getTelephone() + " est déjà utilisé.");
        }
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException("Email déjà utilisé : " + request.getEmail());
        }

        // ── Vérification domaines avec message précis ──────────────────────
        List<Domaine> domaines = domaineRepository.findAllById(request.getDomaineIds());

        if (domaines.size() != request.getDomaineIds().size()) {
            // Trouver exactement quels IDs sont invalides
            List<Long> idsValides = domaines.stream()
                    .map(Domaine::getId)
                    .toList();

            List<Long> idsInvalides = request.getDomaineIds().stream()
                    .filter(id -> !idsValides.contains(id))
                    .toList();

            throw new DomaineIntrouvableException(idsInvalides);
        }

        if (domaines.isEmpty()) {
            throw new DomaineIntrouvableException(request.getDomaineIds());
        }

        // ── Créer Compte ───────────────────────────────────────────────────
        Compte compte = Compte.builder()
                .nom(request.getNom())
                .prenom(request.getPrenom())
                .email(request.getEmail())
                .motDePasse(passwordEncoder.encode(request.getMotDePasse()))
                .role(Role.ROLE_MODERATEUR)
                .actif(true)
                .build();
        compteRepository.save(compte);

        // ── Créer Chercheur ────────────────────────────────────────────────
        Chercheur chercheur = Chercheur.builder()
                .telephone(request.getTelephone())
                .institution(request.getInstitution())
                .domaines(domaines)
                .compte(compte)
                .build();

        return chercheurRepository.save(chercheur);
    }

    @Transactional
    public Chercheur modifierChercheur(Long id, ModificationChercheurRequest request) {
        Chercheur chercheur = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));

        Compte compte = chercheur.getCompte();

        if (request.getNom() != null && !request.getNom().isBlank()) {
            compte.setNom(request.getNom());
        }
        if (request.getPrenom() != null && !request.getPrenom().isBlank()) {
            compte.setPrenom(request.getPrenom());
        }
        compteRepository.save(compte);

        if (request.getTelephone() != null && !request.getTelephone().isBlank()) {
            if (!request.getTelephone().equals(chercheur.getTelephone()) &&
                    chercheurRepository.existsByTelephone(request.getTelephone())) {
                throw new IllegalArgumentException("Le téléphone " +
                        request.getTelephone() + " est déjà utilisé.");
            }
            chercheur.setTelephone(request.getTelephone());
        }

        if (request.getInstitution() != null && !request.getInstitution().isBlank()) {
            chercheur.setInstitution(request.getInstitution());
        }

        if (request.getDomaineIds() != null && !request.getDomaineIds().isEmpty()) {
            List<Domaine> domaines = domaineRepository.findAllById(request.getDomaineIds());

            if (domaines.size() != request.getDomaineIds().size()) {
                List<Long> idsValides = domaines.stream().map(Domaine::getId).toList();
                List<Long> idsInvalides = request.getDomaineIds().stream()
                        .filter(domaineId -> !idsValides.contains(domaineId))
                        .toList();
                throw new DomaineIntrouvableException(idsInvalides);
            }

            chercheur.setDomaines(domaines);
        }

        return chercheurRepository.save(chercheur);
    }

    @Transactional
    public void supprimerChercheur(Long id) {
        Chercheur chercheur = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));

        Compte compte = chercheur.getCompte();
        chercheurRepository.delete(chercheur);
        if (compte != null) {
            compteRepository.delete(compte);
        }
    }

    // ─── Lister tous ───────────────────────────────────────────────────────

    public List<Chercheur> listerChercheurs() {
        return chercheurRepository.findAll();
    }

    // ─── Obtenir par ID ────────────────────────────────────────────────────

    public Optional<Chercheur> obtenirChercheur(Long id) {
        return chercheurRepository.findById(id);
    }



    // ─── Recherche ─────────────────────────────────────────────────────────

    public List<Chercheur> search(String searchTerm) {
        if (searchTerm == null || searchTerm.isBlank()) {
            throw new IllegalArgumentException("Terme de recherche vide.");
        }
        return chercheurRepository.search(searchTerm);
    }
}