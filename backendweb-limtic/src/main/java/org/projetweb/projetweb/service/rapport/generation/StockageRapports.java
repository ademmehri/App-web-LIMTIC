package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.model.rapport.RapportVersion;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;

/**
 * Fichiers du rapport sur le disque ({@code application.upload.rapports-path}/{année}/) : écriture unique (un
 * fichier existant n'est jamais remplacé), empreinte SHA-256 et ligne {@link RapportGenere}.
 */
@Component
public class StockageRapports {

    private final Path racine;
    private final RapportGenereRepository fichiers;

    public StockageRapports(@Value("${application.upload.rapports-path:./uploads/rapports}") String racine,
                            RapportGenereRepository fichiers) {
        this.racine = Path.of(racine).toAbsolutePath().normalize();
        this.fichiers = fichiers;
    }

    public RapportGenere enregistrer(RapportVersion v, RapportGenere.Format format, String nom, byte[] contenu,
                                     boolean signe, String moteur) {
        Path dossier = racine.resolve(String.valueOf(v.getAnnee()));
        Path cible = dossier.resolve(nom).normalize();
        if (!cible.startsWith(racine)) throw new IllegalArgumentException("Nom de fichier invalide.");
        try {
            Files.createDirectories(dossier);
            Files.write(cible, contenu, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw new UncheckedIOException("Écriture impossible : " + cible.getFileName(), e);
        }
        RapportGenere f = new RapportGenere();
        f.setVersion(v);
        f.setAnnee(v.getAnnee());
        f.setNumero(v.getNumero());
        f.setNature(v.getNature());
        f.setFormat(format);
        f.setNom(nom);
        f.setTaille(contenu.length);
        f.setSha256(sha256(contenu));
        f.setAvecCin(v.isAvecCin());
        f.setSigne(signe);
        f.setAuteur(v.getAuteur());
        f.setDate(LocalDateTime.now());
        f.setChemin(cible.toString());
        f.setMoteur(moteur);
        return fichiers.save(f);
    }

    public Path chemin(RapportGenere f) {
        return Path.of(f.getChemin());
    }

    public void supprimer(RapportGenere f) {
        try {
            Files.deleteIfExists(Path.of(f.getChemin()));
        } catch (IOException ignored) {
            // fichier déjà absent : la ligne est supprimée quand même
        }
        fichiers.delete(f);
    }

    public static String sha256(byte[] contenu) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(contenu));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
