package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.model.rapport.RapportGenere.Format;
import org.projetweb.projetweb.model.rapport.RapportVersion;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.projetweb.projetweb.repository.rapport.RapportVersionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Production des fichiers d'une tâche, en arrière-plan ({@code @Async}, activé par l'{@code AsyncConfig} de
 * Brahim, exécuteur de Spring Boot). Ordre : Word, Excel, PDF (converti depuis le Word si LibreOffice est
 * présent), ZIP (les autres fichiers de la tâche, ou les trois formats si le ZIP est demandé seul).
 * Annulation : arrêt entre deux fichiers, fichiers déjà produits et version supprimés.
 */
@Component
public class GenerationAsynchrone {

    private static final Logger log = LoggerFactory.getLogger(GenerationAsynchrone.class);

    private final GenerateurWord word;
    private final GenerateurExcel excel;
    private final GenerateurPdf pdf;
    private final StockageRapports stockage;
    private final RapportVersionRepository versions;
    private final RapportGenereRepository fichiers;

    public GenerationAsynchrone(GenerateurWord word, GenerateurExcel excel, GenerateurPdf pdf, StockageRapports stockage,
                                RapportVersionRepository versions, RapportGenereRepository fichiers) {
        this.word = word;
        this.excel = excel;
        this.pdf = pdf;
        this.stockage = stockage;
        this.versions = versions;
        this.fichiers = fichiers;
    }

    @Async
    public void executer(TacheGeneration t, List<Format> formats) {
        executerMaintenant(t, formats);
    }

    /** Exécution synchrone (tests, relance). */
    public void executerMaintenant(TacheGeneration t, List<Format> formats) {
        RapportVersion v = versions.findById(t.versionId).orElse(null);
        if (v == null) {
            t.etat = "ANNULEE";
            return;
        }
        for (Format f : formats) {
            if (t.annulee) break;
            TacheGeneration.Fichier etat = t.fichiers.get(f);
            etat.etat = "EN_COURS";
            etat.progression = 10;
            etat.erreur = null;
            try {
                byte[] contenu = produire(t, f, etat);
                etat.progression = 80;
                if (t.annulee) break;
                RapportGenere g = stockage.enregistrer(v, f, etat.nom, contenu, false, etat.moteur);
                etat.taille = g.getTaille();
                etat.fichierId = g.getId();
                etat.progression = 100;
                etat.etat = "PRET";
            } catch (RuntimeException e) {
                log.warn("Génération {} {} : échec ({})", t.id, f, e.getMessage(), e);
                etat.etat = "ECHEC";
                etat.erreur = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            }
        }
        if (t.annulee) annuler(t, v);
        else if (t.termineeSansEnCours()) t.etat = "TERMINEE";
        if (!t.etat.equals("EN_COURS")) t.contenus.clear();
    }

    private byte[] produire(TacheGeneration t, Format f, TacheGeneration.Fichier etat) {
        return switch (f) {
            case DOCX -> docx(t);
            case XLSX -> xlsx(t);
            case PDF -> pdf(t, etat);
            case ZIP -> zip(t);
        };
    }

    private byte[] docx(TacheGeneration t) {
        byte[] b = t.contenus.get(Format.DOCX);
        if (b == null) {
            b = word.generer(t.donnees);
            t.contenus.put(Format.DOCX, b);
        }
        return b;
    }

    private byte[] xlsx(TacheGeneration t) {
        byte[] b = t.contenus.get(Format.XLSX);
        if (b == null) {
            b = excel.generer(t.donnees);
            t.contenus.put(Format.XLSX, b);
        }
        return b;
    }

    /** {@code etat} : fichier de la tâche qui reçoit le moteur utilisé (peut être nul pour le ZIP). */
    private byte[] pdf(TacheGeneration t, TacheGeneration.Fichier etat) {
        byte[] b = t.contenus.get(Format.PDF);
        if (b == null) {
            GenerateurPdf.Resultat r = pdf.generer(t.donnees, pdf.moteur().equals(GenerateurPdf.LIBREOFFICE) ? docx(t) : null);
            if (etat != null) etat.moteur = r.moteur();
            b = r.contenu();
            t.contenus.put(Format.PDF, b);
        }
        return b;
    }

    /** Archive des autres fichiers de la tâche ; si le ZIP est demandé seul, les trois formats. */
    private byte[] zip(TacheGeneration t) {
        List<Format> contenu = t.fichiers.keySet().stream().filter(f -> f != Format.ZIP).toList();
        if (contenu.isEmpty()) contenu = List.of(Format.DOCX, Format.XLSX, Format.PDF);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(out)) {
            for (Format f : contenu) {
                byte[] b = switch (f) {
                    case DOCX -> docx(t);
                    case XLSX -> xlsx(t);
                    case PDF -> pdf(t, t.fichiers.get(Format.PDF));
                    default -> null;
                };
                if (b == null) continue;
                z.putNextEntry(new ZipEntry(t.base + "." + f.name().toLowerCase(Locale.ROOT)));
                z.write(b);
                z.closeEntry();
            }
        } catch (IOException e) {
            throw new IllegalStateException("Archive ZIP impossible : " + e.getMessage(), e);
        }
        return out.toByteArray();
    }

    private void annuler(TacheGeneration t, RapportVersion v) {
        for (RapportGenere g : fichiers.findByVersionIdOrderByIdAsc(v.getId())) stockage.supprimer(g);
        versions.delete(v);
        t.fichiers.values().forEach(f -> {
            if (!f.etat.equals("ECHEC")) {
                f.etat = "ANNULE";
                f.fichierId = null;
            }
        });
        t.etat = "ANNULEE";
    }
}
