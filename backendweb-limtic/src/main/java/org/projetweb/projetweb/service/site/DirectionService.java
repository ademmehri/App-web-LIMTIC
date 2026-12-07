package org.projetweb.projetweb.service.site;

import org.projetweb.projetweb.dto.MembreDtos.ChercheurDetailDto;
import org.projetweb.projetweb.dto.SiteDtos.DirectionDtos.*;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.service.MembrePublicService;
import org.projetweb.projetweb.service.site.FichierSiteService.TypeFichier;
import org.projetweb.projetweb.service.site.JournalParametres.Action;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Page « Direction » (GET /api/laboratoire/directeur). Ne duplique pas la partie d'Iheb : le
 * directeur est la fiche Chercheur marquée {@code directeur}, son mot reste dans
 * {@code Chercheur.motDuDirecteur} et son téléphone dans {@code Chercheur.telephone}. Seuls les
 * compléments (fonction, titres, citation, signature, portrait, parcours) sont stockés à part,
 * avec l'identifiant de la fiche : s'il change de directeur, les compléments de l'ancien ne
 * s'affichent pas pour le nouveau.
 */
@Service
@Transactional(readOnly = true)
public class DirectionService {

    static final String FONCTION_DEFAUT = "Directeur du laboratoire";
    static final Pattern ID_SLUG = Pattern.compile("(?:^|-)(\\d{1,18})$");

    private final ChercheurRepository chercheurRepository;
    private final MembrePublicService membrePublicService;
    private final ParametreStore store;
    private final FichierSiteService fichiers;
    private final JournalParametres journal;

    public DirectionService(ChercheurRepository chercheurRepository, MembrePublicService membrePublicService,
                            ParametreStore store, FichierSiteService fichiers, JournalParametres journal) {
        this.chercheurRepository = chercheurRepository;
        this.membrePublicService = membrePublicService;
        this.store = store;
        this.fichiers = fichiers;
        this.journal = journal;
    }

    public Directeur lire() {
        return construire(membrePublicService.directeur()); // 404 si aucun directeur ou fiche non validée
    }

    /**
     * Écran de gestion : le directeur désigné, même si sa fiche n'est pas encore validée ;
     * vide si aucun directeur n'est désigné (la page propose alors d'en choisir un).
     */
    public java.util.Optional<Directeur> lireGestion() {
        return chercheurRepository.findFirstByDirecteurTrue().map(c -> construire(membrePublicService.ficheGestion(c)));
    }

    private Directeur construire(ChercheurDetailDto fiche) {
        Complements c = complements(fiche.id());
        return new Directeur(fiche, c.fonction() == null ? FONCTION_DEFAUT : c.fonction(), c.titreMot(),
                fiche.motDuDirecteur(), c.titreCitation(), c.citation(), c.signatureUrl(), c.portraitUrl(),
                fiche.telephone(), c.parcours() == null ? List.of() : c.parcours());
    }

    /**
     * PUT /api/admin/laboratoire/directeur (administration et direction). La fiche choisie devient celle du
     * directeur : un seul directeur à la fois, l'ancien perd ce statut. La fiche n'est pas renvoyée en
     * validation : seul son statut de directeur, son mot et son téléphone changent.
     */
    @Transactional
    public Directeur enregistrer(MiseAJour m, MultipartFile signature, MultipartFile portrait, Compte auteur) {
        Long id = idDuSlug(m.chercheurSlug());
        Chercheur directeur = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));
        if (!Boolean.TRUE.equals(directeur.getDirecteur())) {
            chercheurRepository.findAll().stream()
                    .filter(x -> Boolean.TRUE.equals(x.getDirecteur()) && !Objects.equals(x.getId(), id))
                    .forEach(x -> {
                        x.setDirecteur(false);
                        chercheurRepository.save(x);
                    });
            directeur.setDirecteur(true);
        }

        // Fiche chercheur (partie Iheb) : mot du directeur et téléphone
        String mot = NettoyageHtml.motDirecteur(m.motHtml());
        directeur.setMotDuDirecteur(mot.isBlank() ? null : mot);
        String tel = Textes.ouNull(m.telephone(), 20, "Téléphone");
        if (tel != null && !tel.equals(directeur.getTelephone())) {
            chercheurRepository.findByTelephone(tel)
                    .filter(autre -> !Objects.equals(autre.getId(), directeur.getId()))
                    .ifPresent(autre -> {
                        throw new IllegalArgumentException("Ce numéro de téléphone est déjà celui d'une autre fiche.");
                    });
            directeur.setTelephone(tel);
        }
        chercheurRepository.save(directeur);

        // Compléments
        Complements avant = complements(directeur.getId());
        String signatureUrl = fichier(signature, avant.signatureUrl(), m.supprimerSignature(),
                Set.of(TypeFichier.PNG, TypeFichier.JPEG, TypeFichier.SVG), 2 * FichierSiteService.MO, "Signature");
        String portraitUrl = fichier(portrait, avant.portraitUrl(), m.supprimerPortrait(),
                Set.of(TypeFichier.PNG, TypeFichier.JPEG, TypeFichier.WEBP), 3 * FichierSiteService.MO, "Portrait");

        Complements apres = new Complements(directeur.getId(),
                Textes.ouNull(m.fonction(), 100, "Fonction"),
                Textes.ouNull(m.titreMot(), 150, "Titre du mot"),
                Textes.ouNull(m.titreCitation(), 150, "Titre de la citation"),
                Textes.ouNull(m.citation(), 300, "Citation"),
                signatureUrl, portraitUrl, parcours(m.parcours()));
        store.ecrire(ParametreStore.DIRECTEUR, apres, auteur);
        journal.enregistrer(Action.MODIFICATION, "directeur", auteur, null);
        return construire(membrePublicService.ficheGestion(directeur));
    }

    /** Nouveau fichier, suppression demandée, ou fichier actuel conservé. */
    private String fichier(MultipartFile envoi, String actuel, boolean supprimer, Set<TypeFichier> types,
                           long tailleMax, String champ) {
        if (envoi != null && !envoi.isEmpty()) {
            String url = fichiers.enregistrer(envoi, types, tailleMax, champ);
            fichiers.supprimerSiAnnulation(url);
            fichiers.supprimerApresValidation(actuel);
            return url;
        }
        if (supprimer) {
            fichiers.supprimerApresValidation(actuel);
            return null;
        }
        return actuel;
    }

    private static List<EtapeParcours> parcours(List<EtapeParcours> etapes) {
        List<EtapeParcours> propres = new ArrayList<>();
        long id = 0;
        for (EtapeParcours e : Textes.liste(etapes, 30, "Parcours")) {
            if (e == null) continue;
            String debut = e.dateDebut().trim();
            String fin = e.dateFin() == null || e.dateFin().isBlank() ? null : e.dateFin().trim();
            if (fin != null && fin.compareTo(debut.substring(0, Math.min(debut.length(), fin.length()))) < 0) {
                throw new IllegalArgumentException("Parcours : la date de fin précède la date de début ("
                        + e.intitule() + ").");
            }
            List<Chiffre> chiffres = e.chiffres() == null ? List.of() : e.chiffres().stream()
                    .map(c -> new Chiffre(c.valeur().trim(), c.libelle().trim())).toList();
            propres.add(new EtapeParcours(++id, Textes.ouVide(e.intitule(), 200, "Intitulé"),
                    Textes.ouVide(e.etablissement(), 200, "Établissement"), debut, fin,
                    Textes.ouNull(e.description(), 1000, "Description"), chiffres));
        }
        return propres;
    }

    private Complements complements(Long chercheurId) {
        return store.lire(ParametreStore.DIRECTEUR, Complements.class)
                .filter(c -> Objects.equals(c.chercheurId(), chercheurId))
                .orElseGet(() -> new Complements(chercheurId, null, null, null, null, null, null, List.of()));
    }

    /** « ben-salah-karim-12 » ou « 12 » → 12. */
    static Long idDuSlug(String slug) {
        Matcher mt = ID_SLUG.matcher(slug == null ? "" : slug.trim());
        if (!mt.find()) throw new IllegalArgumentException("Fiche du directeur : identifiant introuvable dans « " + slug + " ».");
        return Long.valueOf(mt.group(1));
    }
}
