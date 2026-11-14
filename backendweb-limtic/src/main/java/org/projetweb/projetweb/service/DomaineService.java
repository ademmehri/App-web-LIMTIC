package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.DomaineDtos.CreationDomaineRequest;
import org.projetweb.projetweb.dto.DomaineDtos.ModificationDomaineRequest;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class DomaineService {

    private final DomaineRepository DomaineRepository;

    /**
     * Créer un nouveau domaine
     */
    public Domaine creerDomaine(CreationDomaineRequest request) {
        if (DomaineRepository.existsByNom(request.getNom())) {
            throw new IllegalArgumentException("Un domaine avec ce nom existe déjà.");
        }

        Domaine domaine = Domaine.builder()
                .nom(request.getNom())
                .description(request.getDescription())
                .build();

        return DomaineRepository.save(domaine);
    }

    /**
     * Récupérer un domaine par son ID
     */
    public Optional<Domaine> obtenirDomaine(Long id) {
        return DomaineRepository.findById(id);
    }

    /**
     * Lister tous les domaines
     */
    public List<Domaine> listerDomaines() {
        return DomaineRepository.findAll();
    }

    /**
     * Modifier un domaine existant
     */
    public Domaine modifierDomaine(Long id, ModificationDomaineRequest request) {
        return DomaineRepository.findById(id).map(domaine -> {
            if (request.getNom() != null && !request.getNom().isBlank()) {
                if (!request.getNom().equals(domaine.getNom()) &&
                        DomaineRepository.existsByNom(request.getNom())) {
                    throw new IllegalArgumentException("Ce nom de domaine est déjà utilisé.");
                }
                domaine.setNom(request.getNom());
            }
            if (request.getDescription() != null && !request.getDescription().isBlank()) {
                domaine.setDescription(request.getDescription());
            }
            return DomaineRepository.save(domaine);
        }).orElseThrow(() -> new IllegalArgumentException("Domaine non trouvé avec l'ID : " + id));
    }

    /**
     * Supprimer un domaine
     */
    public void supprimerDomaine(Long id) {
        if (!DomaineRepository.existsById(id)) {
            throw new IllegalArgumentException("Domaine non trouvé avec l'ID : " + id);
        }
        DomaineRepository.deleteById(id);
    }

    /**
     * Obtenir domaines par IDs
     */
    public List<Domaine> obtenirDomainesParIds(List<Long> ids) {
        return DomaineRepository.findAllById(ids);
    }

    // ===== NOUVELLE MÉTHODE DE RECHERCHE =====

    /**
     * Rechercher les domaines par nom (case-insensitive, partial match)
     */
    public List<Domaine> search(String searchTerm) {
        if (searchTerm == null || searchTerm.isBlank()) {
            throw new IllegalArgumentException("Le terme de recherche ne peut pas être vide.");
        }
        return DomaineRepository.findByNomContainingIgnoreCase(searchTerm);
    }
}