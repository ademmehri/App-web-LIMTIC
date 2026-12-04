package org.projetweb.projetweb.service;

import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.PersonneRapport;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.repository.CadreEquivalentRepository;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.MasterienRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.service.site.FichierSiteService;
import org.projetweb.projetweb.service.site.FichierSiteService.TypeFichier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;
import java.util.Set;

/**
 * Photo d'un membre envoyée par l'administration (BUG-15) : chercheur, doctorant, mastérien ou cadre. Le fichier
 * est contrôlé et enregistré comme les images du site (type reconnu au contenu, nom aléatoire, 2 Mo au plus) et
 * servi publiquement par GET /api/fichiers/{nom} ; l'ancienne photo enregistrée sur le serveur est supprimée.
 */
@Service
public class PhotoMembreService {

    public static final Set<TypeFichier> TYPES = Set.of(TypeFichier.JPEG, TypeFichier.PNG, TypeFichier.WEBP);
    public static final long TAILLE_MAX = 2 * FichierSiteService.MO;

    private final ChercheurRepository chercheurs;
    private final DoctorantRepository doctorants;
    private final MasterienRepository masteriens;
    private final CadreEquivalentRepository cadres;
    private final FichierSiteService fichiers;
    private final AuditService audit;

    public PhotoMembreService(ChercheurRepository chercheurs, DoctorantRepository doctorants, MasterienRepository masteriens,
                              CadreEquivalentRepository cadres, FichierSiteService fichiers, AuditService audit) {
        this.chercheurs = chercheurs;
        this.doctorants = doctorants;
        this.masteriens = masteriens;
        this.cadres = cadres;
        this.fichiers = fichiers;
        this.audit = audit;
    }

    /** @return {@code {"photoUrl": adresse publique}} */
    @Transactional
    public Map<String, String> enregistrer(String type, Long id, MultipartFile photo, Compte acteur) {
        return switch (type) {
            case "chercheurs" -> {
                Chercheur c = chercheurs.findById(id).orElseThrow(() -> introuvable(id));
                String ancienne = c.getPhotoUrl();
                String url = envoyer(photo);
                c.setPhotoUrl(url);
                chercheurs.save(c);
                String nom = c.getCompte() == null ? "Chercheur " + id : (c.getCompte().getPrenom() + " " + c.getCompte().getNom()).trim();
                yield terminer(TypeAudit.CHERCHEUR, id, nom, ancienne, url, acteur);
            }
            case "doctorants" -> personne(TypeAudit.DOCTORANT, doctorants.findById(id).orElseThrow(() -> introuvable(id)), photo, acteur, doctorants::save);
            case "masteriens" -> personne(TypeAudit.MASTERIEN, masteriens.findById(id).orElseThrow(() -> introuvable(id)), photo, acteur, masteriens::save);
            case "cadres" -> personne(TypeAudit.CADRE, cadres.findById(id).orElseThrow(() -> introuvable(id)), photo, acteur, cadres::save);
            default -> throw new IllegalArgumentException("Type de membre inconnu : " + type + ".");
        };
    }

    private <T extends PersonneRapport> Map<String, String> personne(TypeAudit typeAudit, T p, MultipartFile photo, Compte acteur,
                                                                     java.util.function.Function<T, T> save) {
        String ancienne = p.getPhotoUrl();
        String url = envoyer(photo);
        p.setPhotoUrl(url);
        save.apply(p);
        return terminer(typeAudit, p.getId(), (nz(p.getPrenom()) + " " + nz(p.getNom())).trim(), ancienne, url, acteur);
    }

    private String envoyer(MultipartFile photo) {
        String url = fichiers.enregistrer(photo, TYPES, TAILLE_MAX, "Photo");
        fichiers.supprimerSiAnnulation(url);
        return url;
    }

    private Map<String, String> terminer(TypeAudit type, Long id, String libelle, String ancienne, String url, Compte acteur) {
        if (ancienne != null && !ancienne.equals(url)) fichiers.supprimerApresValidation(ancienne);
        audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, type, id, libelle).par(acteur).motif("Photo modifiée")
                .avant(java.util.Collections.singletonMap("photoUrl", ancienne)).apres(Map.of("photoUrl", url)));
        return Map.of("photoUrl", url);
    }

    private static ResourceNotFoundException introuvable(Long id) {
        return new ResourceNotFoundException("Fiche introuvable : " + id + ".");
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
