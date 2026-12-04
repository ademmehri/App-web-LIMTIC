package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.FichierTache;
import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.Tache;
import org.projetweb.projetweb.model.rapport.RapportGenere.Format;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Tâche de génération (en mémoire) : un état par fichier ; le contenu figé sert aux relances. */
public final class TacheGeneration {

    public static final class Fichier {
        final Format format;
        final String nom;
        volatile int progression;
        volatile String etat = "EN_ATTENTE";
        volatile Long taille;
        volatile String erreur;
        volatile Long fichierId;
        volatile String moteur;

        Fichier(Format format, String nom) {
            this.format = format;
            this.nom = nom;
        }

        FichierTache dto() {
            return new FichierTache(format.name(), nom, progression, etat, taille, erreur, fichierId, moteur);
        }
    }

    final String id = "t" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    final int annee;
    final long versionId;
    final String auteurEmail;
    final DonneesDocument donnees;
    final String base;
    final Map<Format, Fichier> fichiers = new LinkedHashMap<>();
    /** Contenus produits (pour le ZIP et la conversion PDF), libérés à la fin. */
    final Map<Format, byte[]> contenus = new ConcurrentHashMap<>();
    final Instant creeLe = Instant.now();
    volatile String etat = "EN_COURS";
    volatile boolean annulee;

    TacheGeneration(int annee, long versionId, String auteurEmail, DonneesDocument donnees, String base, List<Format> formats) {
        this.annee = annee;
        this.versionId = versionId;
        this.auteurEmail = auteurEmail;
        this.donnees = donnees;
        this.base = base;
        for (Format f : formats) fichiers.put(f, new Fichier(f, base + "." + f.name().toLowerCase(Locale.ROOT)));
    }

    public String id() {
        return id;
    }

    public Tache dto() {
        return new Tache(id, annee, etat, versionId, fichiers.values().stream().map(Fichier::dto).toList());
    }

    boolean termineeSansEnCours() {
        return fichiers.values().stream().noneMatch(f -> f.etat.equals("EN_ATTENTE") || f.etat.equals("EN_COURS"));
    }
}
