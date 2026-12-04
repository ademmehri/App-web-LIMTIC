package org.projetweb.projetweb.service.site;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Fichiers du site (logos, favicon, image de partage, photos et vidéo du laboratoire, signature et
 * portrait du directeur). Le type est reconnu au contenu (signature des premiers octets), jamais au
 * nom ni au type annoncé par le navigateur ; le nom enregistré est aléatoire ; les SVG sont nettoyés.
 * Servis publiquement par GET /api/fichiers/{nom}.
 */
@Service
public class FichierSiteService {

    private static final Logger log = LoggerFactory.getLogger(FichierSiteService.class);

    public enum TypeFichier {
        PNG("png", "image/png", "PNG"),
        JPEG("jpg", "image/jpeg", "JPEG"),
        WEBP("webp", "image/webp", "WebP"),
        SVG("svg", "image/svg+xml", "SVG"),
        ICO("ico", "image/x-icon", "ICO"),
        MP4("mp4", "video/mp4", "MP4");

        public final String extension;
        public final String mime;
        public final String libelle;

        TypeFichier(String extension, String mime, String libelle) {
            this.extension = extension;
            this.mime = mime;
            this.libelle = libelle;
        }

        static Optional<TypeFichier> parExtension(String ext) {
            return Arrays.stream(values()).filter(t -> t.extension.equals(ext)).findFirst();
        }
    }

    public static final long KO = 1024;
    public static final long MO = 1024 * KO;

    private static final Pattern NOM = Pattern.compile("^[0-9a-f]{32}\\.(png|jpg|webp|svg|ico|mp4)$");
    private static final Pattern URL_EXTERNE = Pattern.compile("^https://[^\\s<>\"'`]{1,490}$");
    private static final Pattern ASSET_FRONT = Pattern.compile("^assets/[A-Za-z0-9_./-]{1,200}$");

    private final Path dossier;
    private final String prefixeUrl;

    public FichierSiteService(
            @Value("${application.upload.site-path:./uploads/site}") String dossier,
            @Value("${app.fichiers.url-base:http://localhost:8080}") String urlBase) {
        this.dossier = Paths.get(dossier).toAbsolutePath().normalize();
        this.prefixeUrl = urlBase.replaceAll("/+$", "") + "/api/fichiers/";
    }

    /**
     * Enregistre le fichier s'il est d'un des types autorisés et ne dépasse pas la taille maximale.
     * @return l'adresse publique du fichier
     */
    public String enregistrer(MultipartFile fichier, Set<TypeFichier> autorises, long tailleMax, String champ) {
        if (fichier == null || fichier.isEmpty()) {
            throw new IllegalArgumentException(champ + " : fichier vide.");
        }
        if (fichier.getSize() > tailleMax) {
            throw new IllegalArgumentException(champ + " : " + taille(tailleMax) + " au plus.");
        }
        try {
            byte[] entete;
            try (InputStream in = fichier.getInputStream()) {
                entete = in.readNBytes(512);
            }
            TypeFichier type = detecter(entete, autorises.contains(TypeFichier.SVG));
            if (type == null || !autorises.contains(type)) {
                throw new IllegalArgumentException(champ + " : format refusé (attendu : " + libelles(autorises) + ").");
            }
            Files.createDirectories(dossier);
            String nom = UUID.randomUUID().toString().replace("-", "") + "." + type.extension;
            Path destination = dossier.resolve(nom).normalize();
            if (type == TypeFichier.SVG) {
                String propre = NettoyageHtml.svg(new String(fichier.getBytes(), StandardCharsets.UTF_8));
                if (propre == null) {
                    throw new IllegalArgumentException(champ + " : SVG invalide.");
                }
                Files.writeString(destination, propre, StandardCharsets.UTF_8);
            } else {
                try (InputStream in = fichier.getInputStream()) {
                    Files.copy(in, destination);
                }
            }
            return prefixeUrl + nom;
        } catch (IOException e) {
            throw new IllegalStateException("Enregistrement du fichier impossible.", e);
        }
    }

    /** Reconnaît le type au contenu. Le SVG n'est envisagé que s'il est autorisé (texte XML). */
    static TypeFichier detecter(byte[] b, boolean svgPossible) {
        if (commence(b, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) return TypeFichier.PNG;
        if (commence(b, 0xFF, 0xD8, 0xFF)) return TypeFichier.JPEG;
        if (commence(b, 'R', 'I', 'F', 'F') && b.length >= 12
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return TypeFichier.WEBP;
        if (commence(b, 0x00, 0x00, 0x01, 0x00)) return TypeFichier.ICO;
        if (b.length >= 12 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p') return TypeFichier.MP4;
        if (svgPossible) {
            String debut = new String(b, StandardCharsets.UTF_8).replace("﻿", "").trim().toLowerCase(Locale.ROOT);
            if ((debut.startsWith("<?xml") || debut.startsWith("<svg") || debut.startsWith("<!--")
                    || debut.startsWith("<!doctype svg")) && !debut.contains("\u0000")) {
                return TypeFichier.SVG;
            }
        }
        return null;
    }

    private static boolean commence(byte[] b, int... signature) {
        if (b.length < signature.length) return false;
        for (int i = 0; i < signature.length; i++) {
            if ((b[i] & 0xFF) != signature[i]) return false;
        }
        return true;
    }

    /** Fichier enregistré par ce service (et non une adresse externe). */
    public boolean estLocal(String url) {
        return url != null && url.startsWith(prefixeUrl) && NOM.matcher(url.substring(prefixeUrl.length())).matches();
    }

    /** Supprime le fichier s'il est local ; une adresse externe est ignorée. */
    public void supprimer(String url) {
        if (!estLocal(url)) return;
        try {
            Files.deleteIfExists(dossier.resolve(url.substring(prefixeUrl.length())));
        } catch (IOException e) {
            log.warn("Fichier {} non supprimé : {}", url, e.getMessage());
        }
    }

    /** Supprime l'ancien fichier une fois la transaction validée (rien si elle est annulée). */
    public void supprimerApresValidation(String url) {
        if (!estLocal(url)) return;
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            supprimer(url);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                supprimer(url);
            }
        });
    }

    /** Supprime un fichier tout juste enregistré si la transaction est annulée (erreur de validation…). */
    public void supprimerSiAnnulation(String url) {
        if (!estLocal(url) || !TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int statut) {
                if (statut != STATUS_COMMITTED) supprimer(url);
            }
        });
    }

    /**
     * Adresse acceptée pour une image déjà en place : fichier local, image du front (assets/…) ou
     * adresse https. Toute autre valeur (javascript:, data:, http…) est refusée.
     */
    public String verifierUrl(String url, String champ) {
        if (url == null || url.isBlank()) return null;
        String u = url.trim();
        if (estLocal(u) || URL_EXTERNE.matcher(u).matches() || ASSET_FRONT.matcher(u).matches() && !u.contains("..")) {
            return u;
        }
        throw new IllegalArgumentException(champ + " : adresse refusée.");
    }

    public Optional<Fichier> lire(String nom) {
        if (nom == null || !NOM.matcher(nom).matches()) return Optional.empty();
        Path p = dossier.resolve(nom).normalize();
        if (!p.startsWith(dossier) || !Files.isRegularFile(p)) return Optional.empty();
        String ext = nom.substring(nom.lastIndexOf('.') + 1);
        return TypeFichier.parExtension(ext).map(t -> new Fichier(new FileSystemResource(p), t));
    }

    public record Fichier(Resource ressource, TypeFichier type) {}

    private static String libelles(Set<TypeFichier> types) {
        return String.join(", ", types.stream().map(t -> t.libelle).sorted().toList());
    }

    private static String taille(long octets) {
        return octets >= MO ? (octets / MO) + " Mo" : (octets / KO) + " Ko";
    }
}
