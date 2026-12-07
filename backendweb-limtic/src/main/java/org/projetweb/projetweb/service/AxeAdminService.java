package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.MembreDtos.AxeDetailDto;
import org.projetweb.projetweb.dto.MembreDtos.AxeModificationRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.DomaineImage;
import org.projetweb.projetweb.model.DomaineSousTheme;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DomaineImageRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.DomaineSousThemeRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.service.site.FichierSiteService;
import org.projetweb.projetweb.service.site.FichierSiteService.TypeFichier;
import org.projetweb.projetweb.service.site.NettoyageHtml;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enregistrement de la page d'un axe par l'administration : nom, description, acronyme, présentation,
 * phrase forte, images, sous-thèmes, galerie, responsables et membres (PUT /api/admin/axes/{id}).
 */
@Service
public class AxeAdminService {

    static final Set<TypeFichier> IMAGES = Set.of(TypeFichier.JPEG, TypeFichier.PNG, TypeFichier.WEBP);
    static final long TAILLE_IMAGE = 5 * FichierSiteService.MO;
    static final int MAX_SOUS_THEMES = 12;
    static final int MAX_GALERIE = 24;
    static final int MAX_PRESENTATION = 20_000;
    private static final Pattern ID_SLUG = Pattern.compile("(\\d+)$");

    private final DomaineRepository domaines;
    private final DomaineSousThemeRepository sousThemes;
    private final DomaineImageRepository images;
    private final ChercheurRepository chercheurs;
    private final FichierSiteService fichiers;
    private final MembrePublicService publics;
    private final AuditService audit;

    public AxeAdminService(DomaineRepository domaines, DomaineSousThemeRepository sousThemes, DomaineImageRepository images,
                           ChercheurRepository chercheurs, FichierSiteService fichiers, MembrePublicService publics,
                           AuditService audit) {
        this.domaines = domaines;
        this.sousThemes = sousThemes;
        this.images = images;
        this.chercheurs = chercheurs;
        this.fichiers = fichiers;
        this.publics = publics;
        this.audit = audit;
    }

    @Transactional
    public AxeDetailDto modifier(Long id, AxeModificationRequest r, MultipartFile imagePrincipale,
                                 MultipartFile imageSecondaire, List<MultipartFile> nouvellesPhotos) {
        if (r == null) throw new IllegalArgumentException("Données de l'axe manquantes.");
        Domaine d = domaines.findById(id).orElseThrow(() -> new ResourceNotFoundException("Axe", id));
        List<MultipartFile> photos = nouvellesPhotos == null ? List.of()
                : nouvellesPhotos.stream().filter(f -> f != null && !f.isEmpty()).toList();

        // ── Textes ──
        String nom = obligatoire(r.nom(), "Le nom", 100);
        domaines.findByNom(nom).filter(autre -> !autre.getId().equals(id)).ifPresent(autre -> {
            throw new IllegalArgumentException("Un autre axe porte déjà le nom « " + nom + " ».");
        });
        d.setNom(nom);
        d.setDescription(facultatif(r.description(), "La description", 500));
        d.setAcronyme(facultatif(r.acronyme(), "L'acronyme", 30));
        String presentation = NettoyageHtml.presentationAxe(r.presentation());
        if (presentation.length() > MAX_PRESENTATION) {
            throw new IllegalArgumentException("La présentation dépasse " + MAX_PRESENTATION + " caractères.");
        }
        d.setPresentation(presentation.isEmpty() ? null : presentation);
        enregistrerPhrase(d, r.phraseForte());

        // ── Images d'en-tête ──
        d.setImagePrincipaleUrl(image(d.getImagePrincipaleUrl(), imagePrincipale, r.supprimerImagePrincipale(), "Image principale"));
        d.setImageSecondaireUrl(image(d.getImageSecondaireUrl(), imageSecondaire, r.supprimerImageSecondaire(), "Image secondaire"));

        enregistrerSousThemes(d, r.sousThemes());
        enregistrerGalerie(d, r.galerie(), photos);

        // ── Responsables et membres ──
        d.setResponsables(new ArrayList<>(chercheurs.findAllById(ids(r.responsables()))));
        enregistrerMembres(d, ids(r.membres()));

        domaines.save(d);
        audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, TypeAudit.AXE, d.getId(), d.getNom()));
        return publics.axe(d.getId());
    }

    private void enregistrerPhrase(Domaine d, AxeDetailDto.PhraseForte phrase) {
        String texte = phrase == null ? null : facultatif(phrase.texte(), "La phrase forte", 500);
        if (texte == null) {
            d.setPhraseForte(null);
            d.setMotsEnValeur(null);
            return;
        }
        // Un mot mis en valeur doit figurer tel quel dans la phrase, sinon il ne peut pas être surligné.
        List<String> mots = phrase.motsEnValeur() == null ? List.of() : phrase.motsEnValeur().stream()
                .filter(Objects::nonNull).map(String::trim).filter(m -> !m.isEmpty() && texte.contains(m))
                .distinct().toList();
        d.setPhraseForte(texte);
        d.setMotsEnValeur(mots.isEmpty() ? null : couper(String.join("\n", mots), 500));
    }

    /** Nouvelle image, suppression demandée, ou image inchangée. L'ancien fichier part après validation. */
    private String image(String actuelle, MultipartFile fichier, boolean supprimer, String champ) {
        if (fichier != null && !fichier.isEmpty()) {
            String url = fichiers.enregistrer(fichier, IMAGES, TAILLE_IMAGE, champ);
            fichiers.supprimerSiAnnulation(url);
            fichiers.supprimerApresValidation(actuelle);
            return url;
        }
        if (supprimer) {
            fichiers.supprimerApresValidation(actuelle);
            return null;
        }
        return actuelle;
    }

    private void enregistrerSousThemes(Domaine d, List<AxeModificationRequest.SousTheme> demandes) {
        List<AxeModificationRequest.SousTheme> liste = demandes == null ? List.of()
                : demandes.stream().filter(Objects::nonNull).toList();
        if (liste.size() > MAX_SOUS_THEMES) {
            throw new IllegalArgumentException(MAX_SOUS_THEMES + " sous-thèmes au plus.");
        }
        sousThemes.deleteAll(sousThemes.findByDomaineIdOrderByOrdreAsc(d.getId()));
        sousThemes.flush();
        Set<String> slugs = new HashSet<>();
        int ordre = 0;
        for (AxeModificationRequest.SousTheme t : liste) {
            String intitule = obligatoire(t.intitule(), "L'intitulé d'un sous-thème", 150);
            DomaineSousTheme e = new DomaineSousTheme();
            e.setDomaine(d);
            e.setIntitule(intitule);
            e.setDescription(facultatif(t.description(), "La description d'un sous-thème", 1000));
            String slug = slugifier(t.slug() == null || t.slug().isBlank() ? intitule : t.slug());
            String unique = slug;
            for (int n = 2; !slugs.add(unique); n++) unique = slug + "-" + n;
            e.setSlug(couper(unique, 160));
            List<String> mots = t.motsCles() == null ? List.of() : t.motsCles().stream()
                    .filter(Objects::nonNull).map(String::trim).filter(m -> !m.isEmpty()).distinct().toList();
            e.setMotsCles(mots.isEmpty() ? null : couper(String.join("\n", mots), 500));
            e.setOrdre(++ordre);
            sousThemes.save(e);
        }
    }

    /**
     * Photos gardées (avec {@code id}) mises à jour et réordonnées ; photos nouvelles (sans {@code id})
     * associées dans l'ordre aux fichiers reçus ; photos retirées supprimées, fichier compris.
     */
    private void enregistrerGalerie(Domaine d, List<AxeModificationRequest.Image> demandes, List<MultipartFile> photos) {
        List<AxeModificationRequest.Image> liste = demandes == null ? List.of()
                : demandes.stream().filter(Objects::nonNull).toList();
        if (liste.size() > MAX_GALERIE) throw new IllegalArgumentException(MAX_GALERIE + " photos au plus dans la galerie.");
        long nouvelles = liste.stream().filter(i -> i.id() == null).count();
        if (nouvelles != photos.size()) {
            throw new IllegalArgumentException("Galerie : " + nouvelles + " nouvelle(s) photo(s) décrite(s) pour "
                    + photos.size() + " fichier(s) reçu(s).");
        }
        Map<Long, DomaineImage> existantes = new LinkedHashMap<>();
        images.findByDomaineIdOrderByOrdreAsc(d.getId()).forEach(i -> existantes.put(i.getId(), i));
        Set<Long> gardees = new HashSet<>();
        Iterator<MultipartFile> fichiersRecus = photos.iterator();
        int ordre = 0;
        for (AxeModificationRequest.Image demande : liste) {
            DomaineImage e;
            if (demande.id() == null) {
                e = new DomaineImage();
                e.setDomaine(d);
                String url = fichiers.enregistrer(fichiersRecus.next(), IMAGES, TAILLE_IMAGE, "Photo de la galerie");
                fichiers.supprimerSiAnnulation(url);
                e.setUrl(url);
            } else {
                e = existantes.get(demande.id());
                if (e == null) throw new IllegalArgumentException("Galerie : photo " + demande.id() + " introuvable pour cet axe.");
                if (!gardees.add(e.getId())) throw new IllegalArgumentException("Galerie : photo " + demande.id() + " en double.");
            }
            e.setAlt(obligatoire(demande.alt(), "Le texte alternatif d'une photo", 200));
            e.setTitre(facultatif(demande.titre(), "Le titre d'une photo", 150));
            e.setLegende(facultatif(demande.legende(), "La légende d'une photo", 500));
            if (demande.annee() != null && (demande.annee() < 1900 || demande.annee() > 2100)) {
                throw new IllegalArgumentException("Galerie : année " + demande.annee() + " invalide.");
            }
            e.setAnnee(demande.annee());
            e.setOrdre(++ordre);
            images.save(e);
        }
        for (DomaineImage ancienne : existantes.values()) {
            if (gardees.contains(ancienne.getId())) continue;
            images.delete(ancienne);
            fichiers.supprimerApresValidation(ancienne.getUrl());
        }
    }

    /**
     * Les chercheurs choisis rejoignent l'axe ; les autres le quittent, sauf si c'est leur seul axe
     * (un chercheur reste toujours rattaché à au moins un axe).
     */
    private void enregistrerMembres(Domaine d, List<Long> voulus) {
        Set<Long> cible = new HashSet<>(voulus);
        for (Chercheur c : chercheurs.findByDomainesContaining(d)) {
            if (cible.remove(c.getId())) continue;
            if (c.getDomaines().size() > 1) {
                c.getDomaines().removeIf(x -> x.getId().equals(d.getId()));
                chercheurs.save(c);
            }
        }
        for (Chercheur c : chercheurs.findAllById(cible)) {
            c.getDomaines().add(d);
            chercheurs.save(c);
        }
    }

    /** Identifiants tirés des slugs « prenom-nom-12 » (ou d'un identifiant seul). */
    static List<Long> ids(List<String> slugs) {
        if (slugs == null) return List.of();
        List<Long> out = new ArrayList<>();
        for (String s : slugs) {
            if (s == null) continue;
            Matcher m = ID_SLUG.matcher(s.trim());
            if (m.find()) {
                long id = Long.parseLong(m.group(1));
                if (!out.contains(id)) out.add(id);
            }
        }
        return out;
    }

    static String slugifier(String texte) {
        String s = Normalizer.normalize(texte, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        return s.isEmpty() ? "theme" : s;
    }

    private static String obligatoire(String valeur, String champ, int max) {
        String v = facultatif(valeur, champ, max);
        if (v == null) throw new IllegalArgumentException(champ + " est obligatoire.");
        return v;
    }

    private static String facultatif(String valeur, String champ, int max) {
        if (valeur == null || valeur.isBlank()) return null;
        String v = valeur.trim();
        if (v.length() > max) throw new IllegalArgumentException(champ + " : " + max + " caractères au plus.");
        return v;
    }

    private static String couper(String v, int max) {
        return v.length() <= max ? v : v.substring(0, max);
    }
}
