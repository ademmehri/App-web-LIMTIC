package org.projetweb.projetweb.service.site;

import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos.*;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.site.FichierSiteService.TypeFichier;
import org.projetweb.projetweb.service.site.JournalParametres.Action;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import org.projetweb.projetweb.service.audit.DonneesAudit;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Paramètres généraux du site (Y-14). Sans saisie, des valeurs par défaut sûres s'appliquent :
 * le nom et l'acronyme actuels du laboratoire, aucune coordonnée ni aucun logo inventés.
 */
@Service
@Transactional(readOnly = true)
public class ParametresService {

    static final Identite IDENTITE_DEFAUT = new Identite(
            "Laboratoire de recherche en Informatique, Modélisation et Traitement de l’Information et de la Connaissance",
            "LIMTIC", "Institut Supérieur d’Informatique (ISI)", "Université de Tunis El Manar", "", null);

    static final Seo SEO_DEFAUT = new Seo(
            "LIMTIC — Laboratoire de recherche en Informatique",
            "LIMTIC : Laboratoire de recherche en Informatique, Modélisation et Traitement de l’Information "
                    + "et de la Connaissance — ISI, Université de Tunis El Manar.",
            List.of(), null);

    static final int CONSERVATION_DEFAUT = 12;

    static final Set<String> RESEAUX = Set.of("linkedin", "facebook", "x", "youtube", "researchgate", "scholar", "github");

    /** Fichier → (formats acceptés, taille maximale) ; mêmes limites que le front. */
    record RegleFichier(Set<TypeFichier> types, long tailleMax) {}

    static final Map<String, RegleFichier> FICHIERS = Map.of(
            "logo-clair", new RegleFichier(Set.of(TypeFichier.SVG, TypeFichier.PNG), 2 * FichierSiteService.MO),
            "logo-sombre", new RegleFichier(Set.of(TypeFichier.SVG, TypeFichier.PNG), 2 * FichierSiteService.MO),
            "favicon", new RegleFichier(Set.of(TypeFichier.PNG, TypeFichier.ICO), 512 * FichierSiteService.KO),
            "partage", new RegleFichier(Set.of(TypeFichier.JPEG, TypeFichier.PNG), 2 * FichierSiteService.MO));

    private final ParametreStore store;
    private final FichierSiteService fichiers;
    private final JournalParametres journal;

    public ParametresService(ParametreStore store, FichierSiteService fichiers, JournalParametres journal) {
        this.store = store;
        this.fichiers = fichiers;
        this.journal = journal;
    }

    // ── Lecture (public) ─────────────────────────────────────────────

    public SiteParametres tout() {
        return new SiteParametres(identite(), logos(), contact(), seo(), conservation());
    }

    public Identite identite() {
        Identite i = store.lire(ParametreStore.IDENTITE, Identite.class, () -> IDENTITE_DEFAUT);
        Identite d = IDENTITE_DEFAUT;
        return new Identite(
                ouDefaut(i.nom(), d.nom()), ouDefaut(i.acronyme(), d.acronyme()),
                ouDefaut(i.etablissement(), d.etablissement()), ouDefaut(i.universite(), d.universite()),
                i.presentation() == null ? "" : i.presentation(), i.code());
    }

    public Logos logos() {
        return store.lire(ParametreStore.LOGOS, Logos.class, () -> new Logos(null, null, null));
    }

    public Seo seo() {
        Seo s = store.lire(ParametreStore.SEO, Seo.class, () -> SEO_DEFAUT);
        return new Seo(ouDefaut(s.titre(), SEO_DEFAUT.titre()), ouDefaut(s.description(), SEO_DEFAUT.description()),
                s.motsCles() == null ? List.of() : s.motsCles(), s.image());
    }

    public Contact contact() {
        Contact c = store.lire(ParametreStore.CONTACT, Contact.class, Contact::vide);
        return new Contact(c.email(), c.telephone(), c.fax(), c.adresse(), c.codePostal(), c.ville(), c.pays(),
                c.horaires(), c.coordonnees(), c.reseaux() == null ? Reseaux.vides() : c.reseaux(),
                c.reseauxMasques() == null ? List.of() : c.reseauxMasques());
    }

    public int conservation() {
        return store.lire(ParametreStore.CONSERVATION, Integer.class, () -> CONSERVATION_DEFAUT);
    }

    // ── Modification (administrateur, directeur) ─────────────────────

    @Transactional
    public Identite modifierIdentite(Identite i, Compte auteur) {
        Identite avant = identite();
        Identite propre = new Identite(
                Textes.ouNull(i.nom(), 250, "Nom"), Textes.ouNull(i.acronyme(), 30, "Acronyme"),
                Textes.ouNull(i.etablissement(), 200, "Établissement"), Textes.ouNull(i.universite(), 200, "Université"),
                Textes.ouVide(i.presentation(), 2000, "Présentation"),
                // Le formulaire du site n'envoie pas encore le code : une valeur absente conserve l'actuelle.
                i.code() == null ? identite().code() : Textes.ouNull(i.code(), 30, "Code de la structure"));
        store.ecrire(ParametreStore.IDENTITE, propre, auteur);
        Identite apres = identite();
        journal.enregistrer(Action.MODIFICATION, "identite", auteur, null, avant, apres);
        return apres;
    }

    /** L'image de partage ne change que par l'envoi de fichier : la valeur reçue est ignorée. */
    @Transactional
    public Seo modifierSeo(Seo s, Compte auteur) {
        Seo avant = seo();
        List<String> motsCles = s.motsCles() == null ? List.of() : s.motsCles().stream()
                .map(m -> Textes.ouNull(m, 60, "Mot-clé"))
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Seo propre = new Seo(Textes.ouNull(s.titre(), 120, "Titre"), Textes.ouNull(s.description(), 320, "Description"),
                motsCles, seo().image());
        store.ecrire(ParametreStore.SEO, propre, auteur);
        Seo apres = seo();
        journal.enregistrer(Action.MODIFICATION, "seo", auteur, null, avant, apres);
        return apres;
    }

    @Transactional
    public Contact modifierContact(ContactRequest r, Compte auteur) {
        Contact actuel = contact();
        Reseaux reseaux = r.reseaux() == null ? actuel.reseaux() : reseaux(r.reseaux());
        List<String> masques = r.reseauxMasques() == null ? actuel.reseauxMasques() : masques(r.reseauxMasques());
        Contact propre = new Contact(
                Textes.ouNull(r.email(), 150, "E-mail"), Textes.ouNull(r.telephone(), 30, "Téléphone"),
                Textes.ouNull(r.fax(), 30, "Fax"), Textes.ouNull(r.adresse(), 300, "Adresse"),
                Textes.ouNull(r.codePostal(), 15, "Code postal"), Textes.ouNull(r.ville(), 100, "Ville"),
                Textes.ouNull(r.pays(), 100, "Pays"), Textes.ouNull(r.horaires(), 300, "Horaires"),
                r.coordonnees(), reseaux, masques);
        store.ecrire(ParametreStore.CONTACT, propre, auteur);
        if (r.conservationMessagesMois() != null) {
            store.ecrire(ParametreStore.CONSERVATION, r.conservationMessagesMois(), auteur);
        }
        Contact apres = contact();
        journal.enregistrer(Action.MODIFICATION, "contact", auteur, null, actuel, apres);
        return apres;
    }

    @Transactional
    public Contact modifierReseaux(ReseauxRequest r, Compte auteur) {
        Contact a = contact();
        Contact propre = new Contact(a.email(), a.telephone(), a.fax(), a.adresse(), a.codePostal(), a.ville(),
                a.pays(), a.horaires(), a.coordonnees(),
                r.reseaux() == null ? Reseaux.vides() : reseaux(r.reseaux()),
                r.reseauxMasques() == null ? List.of() : masques(r.reseauxMasques()));
        store.ecrire(ParametreStore.CONTACT, propre, auteur);
        Contact apres = contact();
        journal.enregistrer(Action.MODIFICATION, "reseaux", auteur, null, DonneesAudit.etat("reseaux", a.reseaux(), "reseauxMasques", a.reseauxMasques()),
                DonneesAudit.etat("reseaux", apres.reseaux(), "reseauxMasques", apres.reseauxMasques()));
        return apres;
    }

    // ── Fichiers ─────────────────────────────────────────────────────

    @Transactional
    public String envoyerFichier(String type, MultipartFile fichier, Compte auteur) {
        RegleFichier regle = regle(type);
        String url = fichiers.enregistrer(fichier, regle.types(), regle.tailleMax(), libelle(type));
        fichiers.supprimerSiAnnulation(url);
        fichiers.supprimerApresValidation(remplacer(type, url, auteur));
        journal.enregistrer(Action.MODIFICATION, "fichiers", auteur, type);
        return url;
    }

    @Transactional
    public void supprimerFichier(String type, Compte auteur) {
        regle(type);
        fichiers.supprimerApresValidation(remplacer(type, null, auteur));
        journal.enregistrer(Action.SUPPRESSION, "fichiers", auteur, type);
    }

    /** Enregistre la nouvelle adresse et renvoie l'ancienne. */
    private String remplacer(String type, String url, Compte auteur) {
        if ("partage".equals(type)) {
            Seo s = seo();
            store.ecrire(ParametreStore.SEO, new Seo(s.titre(), s.description(), s.motsCles(), url), auteur);
            return s.image();
        }
        Logos l = logos();
        Logos nouveaux = switch (type) {
            case "logo-clair" -> new Logos(url, l.sombre(), l.favicon());
            case "logo-sombre" -> new Logos(l.clair(), url, l.favicon());
            default -> new Logos(l.clair(), l.sombre(), url);
        };
        store.ecrire(ParametreStore.LOGOS, nouveaux, auteur);
        return switch (type) {
            case "logo-clair" -> l.clair();
            case "logo-sombre" -> l.sombre();
            default -> l.favicon();
        };
    }

    private static RegleFichier regle(String type) {
        RegleFichier r = FICHIERS.get(type);
        if (r == null) {
            throw new ResourceNotFoundException("Fichier de paramètres inconnu : " + type
                    + " (attendu : logo-clair, logo-sombre, favicon, partage).");
        }
        return r;
    }

    private static String libelle(String type) {
        return switch (type) {
            case "logo-clair" -> "Logo (fond clair)";
            case "logo-sombre" -> "Logo (fond sombre)";
            case "favicon" -> "Favicon";
            default -> "Image de partage";
        };
    }

    // ── Utilitaires ──────────────────────────────────────────────────

    private static Reseaux reseaux(Reseaux r) {
        return new Reseaux(url(r.linkedin()), url(r.facebook()), url(r.x()), url(r.youtube()),
                url(r.researchgate()), url(r.scholar()), url(r.github()));
    }

    private static String url(String u) {
        return Textes.ouNull(u, 500, "Réseau");
    }

    private static List<String> masques(List<String> cles) {
        Set<String> propres = new LinkedHashSet<>();
        for (String c : cles) {
            if (c != null && RESEAUX.contains(c)) propres.add(c);
        }
        return List.copyOf(propres);
    }

    private static String ouDefaut(String valeur, String defaut) {
        return valeur == null || valeur.isBlank() ? defaut : valeur;
    }
}
