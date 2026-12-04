package org.projetweb.projetweb.service.site;

import org.projetweb.projetweb.dto.SiteDtos.LaboratoireDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.site.FichierSiteService.TypeFichier;
import org.projetweb.projetweb.service.site.JournalParametres.Action;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Présentation du laboratoire (Y-15) : textes, dates clés, vidéo, blocs « fonctionnement » et
 * témoignages. Un témoignage sans accord de la personne n'est jamais renvoyé par l'API publique.
 */
@Service
@Transactional(readOnly = true)
public class LaboratoireService {

    static final Set<String> ICONES = Set.of("layers", "cap", "users", "award", "globe", "book", "flask", "chart");
    static final List<String> SECTIONS = List.of("mission", "vision", "histoire");
    static final Pattern CLE_FICHIER = Pattern.compile(
            "^(photo_(mission|vision|histoire)_[01]|couverture|video|photoFonctionnement|temoignage_\\d{1,2})$");
    static final Pattern YOUTUBE = Pattern.compile(
            "^https://(www\\.|m\\.)?(youtube\\.com/(watch\\?v=|embed/|shorts/)|youtu\\.be/)[A-Za-z0-9_-]{6,20}([?&][^\\s<>\"']*)?$");

    static final Set<TypeFichier> IMAGES = Set.of(TypeFichier.JPEG, TypeFichier.PNG, TypeFichier.WEBP);
    static final long TAILLE_IMAGE = 5 * FichierSiteService.MO;
    static final long TAILLE_VIDEO = 80 * FichierSiteService.MO;

    private final ParametreStore store;
    private final FichierSiteService fichiers;
    private final JournalParametres journal;

    public LaboratoireService(ParametreStore store, FichierSiteService fichiers, JournalParametres journal) {
        this.store = store;
        this.fichiers = fichiers;
        this.journal = journal;
    }

    /** GET /api/laboratoire/presentation : seuls les témoignages avec accord. */
    public Presentation publique() {
        Presentation p = admin();
        return new Presentation(p.introduction(), p.sections(), p.dates(), p.sousTitreFonctionnement(), p.video(),
                p.photoFonctionnement(), p.fonctionnement(),
                p.temoignages().stream().filter(t -> Boolean.TRUE.equals(t.accord())).toList());
    }

    /** GET /api/admin/laboratoire/presentation : tous les témoignages. */
    public Presentation admin() {
        Presentation p = store.lire(ParametreStore.LABORATOIRE, Presentation.class, Presentation::vide);
        Presentation v = Presentation.vide();
        Sections s = p.sections() == null ? v.sections() : new Sections(
                p.sections().mission() == null ? Section.vide() : p.sections().mission(),
                p.sections().vision() == null ? Section.vide() : p.sections().vision(),
                p.sections().histoire() == null ? Section.vide() : p.sections().histoire());
        return new Presentation(
                p.introduction() == null ? "" : p.introduction(), s,
                p.dates() == null ? List.of() : p.dates(),
                p.sousTitreFonctionnement() == null ? "" : p.sousTitreFonctionnement(),
                p.video(), p.photoFonctionnement(),
                p.fonctionnement() == null ? List.of() : p.fonctionnement(),
                p.temoignages() == null ? List.of() : p.temoignages());
    }

    /**
     * PUT /api/admin/laboratoire/presentation. Les fichiers joints remplacent l'adresse du même
     * emplacement ; les fichiers qui ne sont plus utilisés sont supprimés après l'enregistrement.
     */
    @Transactional
    public Presentation enregistrer(Presentation d, Map<String, MultipartFile> joints, Compte auteur) {
        if (d == null) throw new IllegalArgumentException("Partie « donnees » manquante.");
        Map<String, MultipartFile> pieces = joints == null ? Map.of() : joints;
        for (String cle : pieces.keySet()) {
            if (!CLE_FICHIER.matcher(cle).matches()) {
                throw new IllegalArgumentException("Fichier inattendu : « " + cle + " ».");
            }
        }
        Presentation ancienne = admin();
        Map<String, String> envoyes = new HashMap<>();
        for (Map.Entry<String, MultipartFile> e : pieces.entrySet()) {
            boolean video = "video".equals(e.getKey());
            String url = fichiers.enregistrer(e.getValue(), video ? Set.of(TypeFichier.MP4) : IMAGES,
                    video ? TAILLE_VIDEO : TAILLE_IMAGE, libelle(e.getKey()));
            fichiers.supprimerSiAnnulation(url);
            envoyes.put(e.getKey(), url);
        }

        Presentation propre = normaliser(d, envoyes);
        store.ecrire(ParametreStore.LABORATOIRE, propre, auteur);

        Set<String> conservees = adresses(propre);
        adresses(ancienne).stream().filter(u -> !conservees.contains(u)).forEach(fichiers::supprimerApresValidation);
        journal.enregistrer(Action.MODIFICATION, "laboratoire", auteur, null);
        return propre;
    }

    Presentation normaliser(Presentation d, Map<String, String> envoyes) {
        Sections in = d.sections();
        Section mission = section("mission", in == null ? null : in.mission(), envoyes);
        Section vision = section("vision", in == null ? null : in.vision(), envoyes);
        Section histoire = section("histoire", in == null ? null : in.histoire(), envoyes);

        List<DateCle> dates = Textes.liste(d.dates(), 40, "Dates clés").stream()
                .filter(Objects::nonNull)
                .filter(x -> x.libelle() != null && !x.libelle().isBlank())
                .map(x -> {
                    if (x.annee() == null || x.annee() < 1900 || x.annee() > 2100) {
                        throw new IllegalArgumentException("Dates clés : année invalide.");
                    }
                    return new DateCle(x.annee(), Textes.ouVide(x.libelle(), 300, "Date clé"));
                })
                .sorted(Comparator.comparing(DateCle::annee))
                .toList();

        List<ElementFonctionnement> fonctionnement = Textes.liste(d.fonctionnement(), 8, "Fonctionnement").stream()
                .filter(Objects::nonNull)
                .filter(x -> x.titre() != null && !x.titre().isBlank())
                .map(x -> {
                    if (x.icone() == null || !ICONES.contains(x.icone())) {
                        throw new IllegalArgumentException("Fonctionnement : pictogramme inconnu « " + x.icone() + " ».");
                    }
                    return new ElementFonctionnement(x.icone(), Textes.ouVide(x.titre(), 120, "Fonctionnement (titre)"),
                            Textes.ouVide(x.texte(), 600, "Fonctionnement (texte)"));
                })
                .toList();

        return new Presentation(
                Textes.ouVide(d.introduction(), 3000, "Introduction"),
                new Sections(mission, vision, histoire),
                dates,
                Textes.ouVide(d.sousTitreFonctionnement(), 300, "Sous-titre du fonctionnement"),
                video(d.video(), envoyes),
                photo(d.photoFonctionnement(), envoyes.get("photoFonctionnement"), "Photo du fonctionnement"),
                fonctionnement,
                temoignages(d.temoignages(), envoyes));
    }

    private Section section(String cle, Section s, Map<String, String> envoyes) {
        Section src = s == null ? Section.vide() : s;
        List<String> points = Textes.liste(src.points(), 4, "Points clés (" + cle + ")").stream()
                .map(p -> Textes.ouNull(p, 250, "Point clé"))
                .filter(Objects::nonNull)
                .toList();
        List<Photo> recues = Textes.liste(src.photos(), 2, "Photos (" + cle + ")");
        List<Photo> photos = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            Photo p = i < recues.size() ? recues.get(i) : null;
            Photo propre = photo(p, envoyes.get("photo_" + cle + "_" + i), "Photo (" + cle + ")");
            if (propre != null) photos.add(propre);
        }
        return new Section(Textes.ouVide(src.titre(), 120, "Titre (" + cle + ")"),
                Textes.ouVide(src.texte(), 4000, "Texte (" + cle + ")"), points, photos);
    }

    private Photo photo(Photo p, String envoye, String champ) {
        String url = envoye != null ? envoye : fichiers.verifierUrl(p == null ? null : p.url(), champ);
        if (url == null) return null;
        return new Photo(url, Textes.ouVide(p == null ? null : p.alt(), 250, champ + " (texte alternatif)"));
    }

    private Video video(Video v, Map<String, String> envoyes) {
        String fichierVideo = envoyes.get("video");
        if (v == null && fichierVideo == null) return null;
        String type = fichierVideo != null ? "FICHIER" : v.type();
        String couverture = envoyes.containsKey("couverture") ? envoyes.get("couverture")
                : fichiers.verifierUrl(v == null ? null : v.couverture(), "Couverture de la vidéo");
        if ("YOUTUBE".equals(type)) {
            String url = v.url() == null ? "" : v.url().trim();
            if (url.isEmpty()) return null;
            if (!YOUTUBE.matcher(url).matches()) {
                throw new IllegalArgumentException("Vidéo : adresse YouTube attendue (https://www.youtube.com/watch?v=…).");
            }
            return new Video("YOUTUBE", url, couverture);
        }
        if (!"FICHIER".equals(type)) {
            throw new IllegalArgumentException("Vidéo : type attendu YOUTUBE ou FICHIER.");
        }
        String url = fichierVideo;
        if (url == null) {
            url = v.url() == null || v.url().isBlank() ? null : v.url().trim();
            if (url != null && !fichiers.estLocal(url)) {
                throw new IllegalArgumentException("Vidéo : fichier MP4 à envoyer avec la présentation.");
            }
        }
        return url == null ? null : new Video("FICHIER", url, couverture);
    }

    private List<Temoignage> temoignages(List<Temoignage> recus, Map<String, String> envoyes) {
        List<Temoignage> liste = Textes.liste(recus, 30, "Témoignages");
        Set<Long> pris = new HashSet<>();
        long max = liste.stream().filter(Objects::nonNull).map(Temoignage::id)
                .filter(id -> id != null && id > 0).max(Long::compare).orElse(0L);
        List<Temoignage> propres = new ArrayList<>();
        for (int i = 0; i < liste.size(); i++) {
            Temoignage t = liste.get(i);
            if (t == null) continue;
            String nom = Textes.ouNull(t.nom(), 100, "Témoignage (nom)");
            String citation = Textes.ouNull(t.citation(), 800, "Témoignage (citation)");
            if (nom == null || citation == null) {
                throw new IllegalArgumentException("Témoignage " + (i + 1) + " : nom et citation obligatoires.");
            }
            Long id = t.id() != null && t.id() > 0 && pris.add(t.id()) ? t.id() : ++max;
            pris.add(id);
            String photo = envoyes.containsKey("temoignage_" + i) ? envoyes.get("temoignage_" + i)
                    : fichiers.verifierUrl(t.photoUrl(), "Témoignage (photo)");
            propres.add(new Temoignage(id, nom, Textes.ouVide(t.fonction(), 150, "Témoignage (fonction)"),
                    photo, citation, Boolean.TRUE.equals(t.accord())));
        }
        return propres;
    }

    /** Adresses de fichiers locaux utilisées par la présentation. */
    Set<String> adresses(Presentation p) {
        Stream<String> photos = Stream.of(p.sections().mission(), p.sections().vision(), p.sections().histoire())
                .flatMap(s -> s.photos() == null ? Stream.empty() : s.photos().stream())
                .map(Photo::url);
        Stream<String> autres = Stream.of(
                p.video() == null ? null : p.video().url(),
                p.video() == null ? null : p.video().couverture(),
                p.photoFonctionnement() == null ? null : p.photoFonctionnement().url());
        Stream<String> temoins = p.temoignages().stream().map(Temoignage::photoUrl);
        Set<String> urls = new HashSet<>();
        Stream.of(photos, autres, temoins).flatMap(x -> x).filter(fichiers::estLocal).forEach(urls::add);
        return urls;
    }

    private static String libelle(String cle) {
        if (cle.startsWith("photo_")) return "Photo (" + cle.split("_")[1] + ")";
        if (cle.startsWith("temoignage_")) return "Photo du témoignage";
        return switch (cle) {
            case "couverture" -> "Couverture de la vidéo";
            case "video" -> "Vidéo";
            default -> "Photo du fonctionnement";
        };
    }
}
