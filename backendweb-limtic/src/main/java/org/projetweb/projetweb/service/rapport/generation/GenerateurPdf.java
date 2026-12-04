package org.projetweb.projetweb.service.rapport.generation;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

/**
 * PDF du rapport. Solution retenue au démarrage :
 * <ol>
 *   <li><b>LibreOffice</b> en ligne de commande ({@code soffice --headless --convert-to pdf}) si l'exécutable est
 *       trouvé ({@code rapport.pdf.libreoffice}, sinon le PATH, sinon les dossiers d'installation usuels) : le PDF
 *       est alors la conversion exacte du Word ;</li>
 *   <li>sinon <b>OpenPDF</b> ({@link GenerateurPdfOpenPdf}) : même contenu, mise en page propre au PDF.</li>
 * </ol>
 * Si la conversion LibreOffice échoue pour un fichier, OpenPDF prend le relais pour ce fichier.
 */
@Component
public class GenerateurPdf {

    private static final Logger log = LoggerFactory.getLogger(GenerateurPdf.class);

    public static final String LIBREOFFICE = "LibreOffice";
    public static final String OPENPDF = "OpenPDF";

    public record Resultat(byte[] contenu, String moteur) {}

    private final GenerateurPdfOpenPdf openPdf;
    private final Optional<Path> soffice;

    public GenerateurPdf(GenerateurPdfOpenPdf openPdf, @Value("${rapport.pdf.libreoffice:}") String chemin) {
        this.openPdf = openPdf;
        this.soffice = trouver(chemin);
        log.info("Rapport d'activité : PDF produit par {}", soffice.map(p -> LIBREOFFICE + " (" + p + ")")
                .orElse(OPENPDF + " (LibreOffice introuvable)"));
    }

    /** Moteur utilisé pour les prochains PDF. */
    public String moteur() {
        return soffice.isPresent() ? LIBREOFFICE : OPENPDF;
    }

    /** {@code docx} : Word déjà produit pour ces données (converti par LibreOffice), ou {@code null}. */
    public Resultat generer(DonneesDocument d, byte[] docx) {
        if (soffice.isPresent() && docx != null) {
            try {
                return new Resultat(convertir(soffice.get(), docx), LIBREOFFICE);
            } catch (Exception e) {
                log.warn("Conversion LibreOffice impossible ({}) : PDF produit par OpenPDF.", e.getMessage());
            }
        }
        return new Resultat(openPdf.generer(d), OPENPDF);
    }

    static byte[] convertir(Path soffice, byte[] docx) throws IOException, InterruptedException {
        Path dossier = Files.createTempDirectory("rapport-pdf");
        try {
            Path entree = dossier.resolve("rapport.docx");
            Files.write(entree, docx);
            // Profil LibreOffice propre à la conversion : évite les conflits avec une instance ouverte.
            String profil = "-env:UserInstallation=" + dossier.resolve("profil").toUri();
            Process p = new ProcessBuilder(soffice.toString(), profil, "--headless", "--norestore", "--convert-to", "pdf",
                    "--outdir", dossier.toString(), entree.toString()).redirectErrorStream(true)
                    .redirectOutput(dossier.resolve("journal.txt").toFile()).start();
            if (!p.waitFor(120, TimeUnit.SECONDS)) {
                p.destroyForcibly();
                throw new IOException("LibreOffice n'a pas répondu en 120 s");
            }
            Path pdf = dossier.resolve("rapport.pdf");
            if (p.exitValue() != 0 || !Files.exists(pdf)) throw new IOException("LibreOffice code " + p.exitValue());
            return Files.readAllBytes(pdf);
        } finally {
            try (Stream<Path> s = Files.walk(dossier)) {
                s.sorted(Comparator.reverseOrder()).map(Path::toFile).forEach(File::delete);
            }
        }
    }

    static Optional<Path> trouver(String configure) {
        List<Path> candidats = new ArrayList<>();
        if (configure != null && !configure.isBlank()) candidats.add(Path.of(configure.trim()));
        String path = System.getenv("PATH");
        if (path != null) {
            for (String dir : path.split(File.pathSeparator)) {
                if (dir.isBlank()) continue;
                candidats.add(Path.of(dir, "soffice"));
                candidats.add(Path.of(dir, "soffice.exe"));
                candidats.add(Path.of(dir, "libreoffice"));
            }
        }
        candidats.add(Path.of("C:\\Program Files\\LibreOffice\\program\\soffice.exe"));
        candidats.add(Path.of("C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe"));
        candidats.add(Path.of("/usr/bin/soffice"));
        candidats.add(Path.of("/usr/lib/libreoffice/program/soffice"));
        candidats.add(Path.of("/Applications/LibreOffice.app/Contents/MacOS/soffice"));
        return candidats.stream().filter(p -> Files.isRegularFile(p) && Files.isExecutable(p)).findFirst();
    }
}
