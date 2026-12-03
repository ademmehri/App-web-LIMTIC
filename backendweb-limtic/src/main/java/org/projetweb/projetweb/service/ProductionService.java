package org.projetweb.projetweb.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ProductionDtos.ChercheurRefDto;
import org.projetweb.projetweb.dto.ProductionDtos.ProductionRequest;
import org.projetweb.projetweb.dto.ProductionDtos.ProductionResponse;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutBrevet;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.*;
import java.util.stream.Collectors;

/**
 * F8 (ouvrages), F10 (brevets) et F11 (obtentions végétales) : CRUD sous /api/forms/{categorie}.
 * La soumission / validation / rejet passent par WorkflowService (mêmes URL que les autres formulaires).
 * Propriétaire : Ahmed.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ProductionService {

    private static final Map<String, Class<? extends ProductionScientifique>> CATEGORIES = Map.of(
            "ouvrages", Ouvrage.class,
            "brevets", Brevet.class,
            "obtentions-vegetales", ObtentionVegetale.class);

    @PersistenceContext
    private EntityManager em;

    private final ChercheurRepository chercheurRepository;
    private final WorkflowService workflowService;

    // ─── Lecture ─────────────────────────────────────────────────────────────

    /** Administrateur : tout ; autre utilisateur : ses fiches et celles où il figure parmi les auteurs. */
    @Transactional(readOnly = true)
    public List<ProductionResponse> lister(String categorie, Compte acteur) {
        Class<? extends ProductionScientifique> cls = classe(categorie);
        List<? extends ProductionScientifique> tous = em.createQuery(
                "select p from " + cls.getSimpleName() + " p order by p.annee desc, p.id desc", cls)
                .getResultList();
        return tous.stream()
                .filter(p -> peutAgir(p, acteur))
                .map(this::versResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public ProductionResponse trouver(String categorie, Long id, Compte acteur) {
        ProductionScientifique p = charger(categorie, id);
        verifierDroit(p, acteur, "consulter");
        return versResponse(p);
    }

    // ─── Écriture ────────────────────────────────────────────────────────────

    public ProductionResponse creer(String categorie, ProductionRequest r, Compte acteur) {
        ProductionScientifique p = instancier(categorie);
        appliquer(p, r);
        p.setAnneeReference(r.getAnneeReference() != null ? r.getAnneeReference() : r.getAnnee());
        // Le créateur est tracé par FormulaireBase.initialiserSuivi (e-mail du compte connecté).
        // L'enregistrement naît en BROUILLON : il se soumet via POST /api/forms/{categorie}/{id}/soumettre.
        em.persist(p);
        return versResponse(p);
    }

    public ProductionResponse modifier(String categorie, Long id, ProductionRequest r, Compte acteur) {
        ProductionScientifique p = charger(categorie, id);
        verifierDroit(p, acteur, "modifier");
        workflowService.preparerModification(p); // refuse un verrouillé ; remet soumis/validé en brouillon
        appliquer(p, r);
        if (r.getAnneeReference() != null) {
            p.setAnneeReference(r.getAnneeReference());
        }
        return versResponse(p);
    }

    public void supprimer(String categorie, Long id, Compte acteur) {
        ProductionScientifique p = charger(categorie, id);
        verifierDroit(p, acteur, "supprimer");
        if (p.getStatutValidation() == StatutValidation.VERROUILLE) {
            throw new IllegalArgumentException(
                    "Enregistrement verrouillé : la campagne doit être rouverte pour le supprimer.");
        }
        em.remove(p);
    }

    // ─── Application d'une requête ───────────────────────────────────────────

    private void appliquer(ProductionScientifique p, ProductionRequest r) {
        p.setTitre(r.getTitre().trim());
        p.setAnnee(r.getAnnee());

        if (r.getChercheurIds() != null) {
            List<Long> ids = r.getChercheurIds().stream().filter(Objects::nonNull).distinct()
                    .collect(Collectors.toList());
            List<Chercheur> trouves = chercheurRepository.findAllById(ids);
            if (trouves.size() != ids.size()) {
                Set<Long> connus = trouves.stream().map(Chercheur::getId).collect(Collectors.toSet());
                List<Long> manquants = ids.stream().filter(i -> !connus.contains(i)).collect(Collectors.toList());
                throw new ResourceNotFoundException("Chercheur", manquants);
            }
            p.getChercheurs().clear();
            p.getChercheurs().addAll(trouves);
        }
        if (r.getAuteursExternes() != null) {
            p.getAuteursExternes().clear();
            r.getAuteursExternes().stream()
                    .filter(StringUtils::hasText)
                    .map(String::trim)
                    .distinct()
                    .forEach(p.getAuteursExternes()::add);
        }

        if (p instanceof Ouvrage o) {
            o.setEditeur(r.getEditeur());
            o.setEdition(r.getEdition());
            o.setIsbn(r.getIsbn());
            o.setNombrePages(r.getNombrePages());
        } else if (p instanceof Brevet b) {
            b.setNumeroBrevet(r.getNumero());
            b.setOfficeDepot(r.getOrganisme());
            b.setPays(r.getPays());
            b.setDateDepot(r.getDate());
            b.setStatutBrevet(r.getStatutBrevet() != null ? r.getStatutBrevet() : StatutBrevet.DEPOSE);
        } else if (p instanceof ObtentionVegetale v) {
            v.setEspece(r.getEspece());
            v.setNumeroCertificat(r.getNumero());
            v.setOrganisme(r.getOrganisme());
            v.setPays(r.getPays());
            v.setDateObtention(r.getDate());
        }
    }

    // ─── Droits ──────────────────────────────────────────────────────────────

    private boolean peutAgir(ProductionScientifique p, Compte acteur) {
        if (acteur.getRole() == Role.ROLE_ADMIN) return true;
        if (acteur.getEmail() != null && acteur.getEmail().equalsIgnoreCase(p.getCreePar())) return true;
        return chercheurRepository.findByCompteId(acteur.getId())
                .map(p::estProprietaireFormulaire)
                .orElse(false);
    }

    private void verifierDroit(ProductionScientifique p, Compte acteur, String action) {
        if (!peutAgir(p, acteur)) {
            throw new AccessDeniedException("Vous n'êtes pas autorisé à " + action + " cet enregistrement.");
        }
    }

    // ─── Utilitaires ─────────────────────────────────────────────────────────

    private Class<? extends ProductionScientifique> classe(String categorie) {
        Class<? extends ProductionScientifique> cls = CATEGORIES.get(categorie);
        if (cls == null) {
            throw new IllegalArgumentException("Catégorie inconnue : " + categorie
                    + " (attendues : " + String.join(", ", new TreeSet<>(CATEGORIES.keySet())) + ").");
        }
        return cls;
    }

    private ProductionScientifique charger(String categorie, Long id) {
        ProductionScientifique p = em.find(classe(categorie), id);
        if (p == null) {
            throw new ResourceNotFoundException(categorie, id);
        }
        return p;
    }

    private ProductionScientifique instancier(String categorie) {
        classe(categorie); // valide la catégorie
        return switch (categorie) {
            case "ouvrages" -> new Ouvrage();
            case "brevets" -> new Brevet();
            default -> new ObtentionVegetale();
        };
    }

    private ProductionResponse versResponse(ProductionScientifique p) {
        ProductionResponse.ProductionResponseBuilder b = ProductionResponse.builder()
                .categorie(p.categorie())
                .id(p.getId())
                .titre(p.getTitre())
                .annee(p.getAnnee())
                .chercheurs(p.getChercheurs().stream()
                        .map(c -> new ChercheurRefDto(c.getId(), nomComplet(c)))
                        .collect(Collectors.toList()))
                .auteursExternes(new ArrayList<>(p.getAuteursExternes()))
                .statutValidation(p.getStatutValidation())
                .motifRejet(p.getMotifRejet())
                .anneeReference(p.getAnneeReference())
                .creePar(p.getCreePar())
                .validePar(p.getValidePar())
                .valideLe(p.getValideLe())
                .dateCreation(p.getDateCreation())
                .dateDerniereModification(p.getDateDerniereModification());

        if (p instanceof Ouvrage o) {
            b.editeur(o.getEditeur()).edition(o.getEdition()).isbn(o.getIsbn()).nombrePages(o.getNombrePages());
        } else if (p instanceof Brevet br) {
            b.numero(br.getNumeroBrevet()).organisme(br.getOfficeDepot()).pays(br.getPays())
                    .date(br.getDateDepot()).statutBrevet(br.getStatutBrevet());
        } else if (p instanceof ObtentionVegetale v) {
            b.espece(v.getEspece()).numero(v.getNumeroCertificat()).organisme(v.getOrganisme())
                    .pays(v.getPays()).date(v.getDateObtention());
        }
        return b.build();
    }

    private static String nomComplet(Chercheur c) {
        return c.getCompte() == null ? "" : PublicationMapper.joindre(c.getCompte().getPrenom(), c.getCompte().getNom());
    }
}
