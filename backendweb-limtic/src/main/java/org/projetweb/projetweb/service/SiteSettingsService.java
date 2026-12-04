package org.projetweb.projetweb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.SiteSettings;
import org.projetweb.projetweb.repository.SiteSettingsRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class SiteSettingsService {

    private final SiteSettingsRepository repo;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    // Répertoire de stockage des fichiers publics
    private static final String UPLOAD_DIR = System.getProperty("user.dir") + "/uploads/parametres/";
    private static final long MAX_LOGO_BYTES = 2 * 1024 * 1024;      // 2 Mo
    private static final long MAX_FAVICON_BYTES = 512 * 1024;        // 512 Ko
    private static final long MAX_PARTAGE_BYTES = 2 * 1024 * 1024;   // 2 Mo

    // ── Chargement paresseux ──────────────────────────────────────────────────

    @Transactional
    public SiteSettings getOrCreate() {
        return repo.findAll().stream().findFirst()
                .orElseGet(() -> repo.save(new SiteSettings()));
    }

    // ── Lecture publique ──────────────────────────────────────────────────────

    /**
     * Retourne la représentation JSON complète pour GET /api/parametres
     */
    public Map<String, Object> getPublicSettings() {
        SiteSettings s = getOrCreate();
        Map<String, Object> result = new LinkedHashMap<>();

        // identite
        Map<String, Object> identite = new LinkedHashMap<>();
        identite.put("nom", s.getNom());
        identite.put("acronyme", s.getAcronyme());
        identite.put("etablissement", s.getEtablissement());
        identite.put("universite", s.getUniversite());
        identite.put("codeStructure", s.getCodeStructure());
        identite.put("presentation", s.getPresentation());
        result.put("identite", identite);

        // logos
        Map<String, Object> logos = new LinkedHashMap<>();
        logos.put("clair", s.getLogoClair());
        logos.put("sombre", s.getLogoSombre());
        logos.put("favicon", s.getFavicon());
        result.put("logos", logos);

        // contact
        result.put("contact", buildContactMap(s));

        // seo
        Map<String, Object> seo = new LinkedHashMap<>();
        seo.put("titre", s.getSeoTitre());
        seo.put("description", s.getSeoDescription());
        seo.put("motsCles", parseJsonList(s.getSeoMotsClesJson()));
        seo.put("image", s.getSeoImage());
        result.put("seo", seo);

        result.put("conservationMessagesMois", s.getConservationMessagesMois());
        return result;
    }

    /**
     * Retourne les informations de contact pour GET /api/parametres/contact
     */
    public Map<String, Object> getContactSettings() {
        SiteSettings s = getOrCreate();
        return buildContactMap(s);
    }

    private Map<String, Object> buildContactMap(SiteSettings s) {
        Map<String, Object> contact = new LinkedHashMap<>();
        contact.put("adresse", s.getAdresse());
        contact.put("codePostal", s.getCodePostal());
        contact.put("ville", s.getVille());
        contact.put("pays", s.getPays());
        contact.put("telephone", s.getTelephone());
        contact.put("fax", s.getFax());
        contact.put("email", s.getEmail());
        contact.put("horaires", s.getHoraires());

        // réseaux sociaux
        Map<String, Object> reseaux = new LinkedHashMap<>();
        reseaux.put("linkedin", s.getReseauLinkedin());
        reseaux.put("twitter", s.getReseauTwitter());
        reseaux.put("youtube", s.getReseauYoutube());
        reseaux.put("github", s.getReseauGithub());
        reseaux.put("scholar", s.getReseauScholar());
        reseaux.put("researchgate", s.getReseauResearchgate());
        contact.put("reseaux", reseaux);
        contact.put("reseauxMasques", parseJsonList(s.getReseauxMasquesJson()));
        return contact;
    }

    // ── Mises à jour admin ────────────────────────────────────────────────────

    @Transactional
    public Map<String, Object> mettreAJourIdentite(Map<String, Object> body, Compte auteur) {
        SiteSettings s = getOrCreate();
        s.setNom((String) body.get("nom"));
        s.setAcronyme((String) body.get("acronyme"));
        s.setEtablissement((String) body.get("etablissement"));
        s.setUniversite((String) body.get("universite"));
        if (body.containsKey("codeStructure")) s.setCodeStructure((String) body.get("codeStructure"));
        if (body.containsKey("presentation"))  s.setPresentation((String) body.get("presentation"));
        repo.save(s);
        auditService.enregistrer(auteur, "MODIFICATION", "PARAMETRES", null,
                "Identité du site", "groupe:identite");
        return getPublicSettings();
    }

    @Transactional
    public Map<String, Object> mettreAJourSeo(Map<String, Object> body, Compte auteur) {
        SiteSettings s = getOrCreate();
        s.setSeoTitre((String) body.get("titre"));
        s.setSeoDescription((String) body.get("description"));
        s.setSeoMotsClesJson(toJson(body.get("motsCles")));
        if (body.containsKey("image")) s.setSeoImage((String) body.get("image"));
        repo.save(s);
        auditService.enregistrer(auteur, "MODIFICATION", "PARAMETRES", null,
                "SEO du site", "groupe:seo");
        return getPublicSettings();
    }

    @SuppressWarnings("unchecked")
    @Transactional
    public Map<String, Object> mettreAJourContact(Map<String, Object> body, Compte auteur) {
        SiteSettings s = getOrCreate();
        if (body.containsKey("adresse"))   s.setAdresse((String) body.get("adresse"));
        if (body.containsKey("codePostal")) s.setCodePostal((String) body.get("codePostal"));
        if (body.containsKey("ville"))     s.setVille((String) body.get("ville"));
        if (body.containsKey("pays"))      s.setPays((String) body.get("pays"));
        if (body.containsKey("telephone")) s.setTelephone((String) body.get("telephone"));
        if (body.containsKey("fax"))       s.setFax((String) body.get("fax"));
        if (body.containsKey("email"))     s.setEmail((String) body.get("email"));
        if (body.containsKey("horaires"))  s.setHoraires((String) body.get("horaires"));
        if (body.containsKey("conservationMessagesMois")) {
            Object v = body.get("conservationMessagesMois");
            if (v instanceof Number n) s.setConservationMessagesMois(n.intValue());
        }
        // réseaux sociaux
        if (body.get("reseaux") instanceof Map<?,?> reseaux) {
            Map<String, Object> r = (Map<String, Object>) reseaux;
            if (r.containsKey("linkedin"))     s.setReseauLinkedin((String) r.get("linkedin"));
            if (r.containsKey("twitter"))      s.setReseauTwitter((String) r.get("twitter"));
            if (r.containsKey("youtube"))      s.setReseauYoutube((String) r.get("youtube"));
            if (r.containsKey("github"))       s.setReseauGithub((String) r.get("github"));
            if (r.containsKey("scholar"))      s.setReseauScholar((String) r.get("scholar"));
            if (r.containsKey("researchgate")) s.setReseauResearchgate((String) r.get("researchgate"));
        }
        if (body.containsKey("reseauxMasques")) {
            s.setReseauxMasquesJson(toJson(body.get("reseauxMasques")));
        }
        repo.save(s);
        auditService.enregistrer(auteur, "MODIFICATION", "PARAMETRES", null,
                "Coordonnées du site", "groupe:contact");
        return getContactSettings();
    }

    // ── Gestion des fichiers ──────────────────────────────────────────────────

    @Transactional
    public Map<String, String> enregistrerFichier(String nom, MultipartFile fichier, Compte auteur)
            throws IOException {
        validerFichier(nom, fichier);
        Path dir = Paths.get(UPLOAD_DIR);
        Files.createDirectories(dir);

        // Nettoyer l'ancien fichier si présent
        SiteSettings s = getOrCreate();
        String ancienChemin = getCheminActuel(s, nom);
        if (ancienChemin != null) {
            try { new File(System.getProperty("user.dir") + ancienChemin).delete(); } catch (Exception ignored) {}
        }

        String extension = getExtension(Objects.requireNonNull(fichier.getOriginalFilename()));
        String nomFichier = nom + "." + extension;
        Path cible = dir.resolve(nomFichier);

        // Nettoyage SVG basique (suppression de balises script et attributs on*)
        byte[] contenu = fichier.getBytes();
        if ("svg".equalsIgnoreCase(extension)) {
            String svg = new String(contenu, java.nio.charset.StandardCharsets.UTF_8);
            if (svg.matches("(?is).*(<script|<foreignObject|\\son\\w+\\s*=|javascript:|<!ENTITY).*")) {
                throw new IllegalArgumentException("SVG refusé : scripts ou attributs d'événement interdits.");
            }
        }

        Files.write(cible, contenu);
        String url = "/fichiers/parametres/" + nomFichier;

        // Mettre à jour le champ correspondant
        switch (nom) {
            case "logo-clair"  -> s.setLogoClair(url);
            case "logo-sombre" -> s.setLogoSombre(url);
            case "favicon"     -> s.setFavicon(url);
            case "partage"     -> s.setSeoImage(url);
        }
        repo.save(s);
        auditService.enregistrer(auteur, "MODIFICATION", "PARAMETRES", null,
                "Fichier " + nom, "groupe:fichiers");
        return Map.of("url", url);
    }

    @Transactional
    public void supprimerFichier(String nom, Compte auteur) {
        SiteSettings s = getOrCreate();
        String chemin = getCheminActuel(s, nom);
        if (chemin != null) {
            try { new File(System.getProperty("user.dir") + chemin).delete(); } catch (Exception ignored) {}
        }
        switch (nom) {
            case "logo-clair"  -> s.setLogoClair(null);
            case "logo-sombre" -> s.setLogoSombre(null);
            case "favicon"     -> s.setFavicon(null);
            case "partage"     -> s.setSeoImage(null);
        }
        repo.save(s);
        auditService.enregistrer(auteur, "SUPPRESSION", "PARAMETRES", null,
                "Fichier " + nom, "groupe:fichiers");
    }

    // ── Utilitaires ───────────────────────────────────────────────────────────

    private void validerFichier(String nom, MultipartFile fichier) {
        long taille = fichier.getSize();
        String ext = getExtension(Objects.requireNonNull(fichier.getOriginalFilename())).toLowerCase();
        switch (nom) {
            case "logo-clair", "logo-sombre" -> {
                if (!Set.of("svg", "png").contains(ext))
                    throw new IllegalArgumentException("Logos : SVG ou PNG uniquement.");
                if (taille > MAX_LOGO_BYTES)
                    throw new IllegalArgumentException("Logos : 2 Mo maximum.");
            }
            case "favicon" -> {
                if (!Set.of("png", "ico").contains(ext))
                    throw new IllegalArgumentException("Favicon : PNG ou ICO uniquement.");
                if (taille > MAX_FAVICON_BYTES)
                    throw new IllegalArgumentException("Favicon : 512 Ko maximum.");
            }
            case "partage" -> {
                if (!Set.of("jpg", "jpeg", "png").contains(ext))
                    throw new IllegalArgumentException("Image de partage : JPEG ou PNG uniquement.");
                if (taille > MAX_PARTAGE_BYTES)
                    throw new IllegalArgumentException("Image de partage : 2 Mo maximum.");
            }
        }
    }

    private String getCheminActuel(SiteSettings s, String nom) {
        return switch (nom) {
            case "logo-clair"  -> s.getLogoClair();
            case "logo-sombre" -> s.getLogoSombre();
            case "favicon"     -> s.getFavicon();
            case "partage"     -> s.getSeoImage();
            default            -> null;
        };
    }

    private String getExtension(String nom) {
        int idx = nom.lastIndexOf('.');
        return idx >= 0 ? nom.substring(idx + 1) : "";
    }

    private List<?> parseJsonList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try { return objectMapper.readValue(json, new TypeReference<List<?>>() {}); }
        catch (Exception e) { return List.of(); }
    }

    private String toJson(Object obj) {
        if (obj == null) return null;
        try { return objectMapper.writeValueAsString(obj); }
        catch (Exception e) { return "[]"; }
    }
}
