package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Campagne;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.RapportFichier;
import org.projetweb.projetweb.model.RapportTelechargement;
import org.projetweb.projetweb.model.RapportVersion;
import org.projetweb.projetweb.repository.CampagneRepository;
import org.projetweb.projetweb.repository.RapportFichierRepository;
import org.projetweb.projetweb.repository.RapportTelechargementRepository;
import org.projetweb.projetweb.repository.RapportVersionRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.AuditService;
import org.projetweb.projetweb.utils.ReportGenerator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Génération des fichiers du rapport (Word, PDF, Excel) et téléchargement par lien signé. */
@Service
@RequiredArgsConstructor
@Transactional
public class ReportFilesService {

    private record Lien(Long fichierId, String par, LocalDateTime expire) {}

    private static final Map<String, Lien> LIENS = new ConcurrentHashMap<>();
    private static final Map<String, String> EXT = Map.of("DOCX", "docx", "PDF", "pdf", "XLSX", "xlsx");
    private static final Map<String, String> TYPES = Map.of(
            "DOCX", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "PDF", "application/pdf",
            "XLSX", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    @Value("${application.upload.reports-path:./uploads/rapports}")
    private String dossier;

    private final RapportVersionRepository versions;
    private final RapportFichierRepository fichiers;
    private final RapportTelechargementRepository telechargements;
    private final CampagneRepository campagnes;
    private final ReportDataService donnees;
    private final AuditService audit;

    public record Contenu(byte[] octets, String nom, String type) {}

    // ─── Génération ────────────────────────────────────────────────────────

    public Map<String, Object> generer(int annee, List<String> formats, boolean finale, boolean avecCin, Compte acteur) {
        if (!AdminAccess.canValidateReport(acteur)) {
            throw new AccessDeniedException("Génération réservée à l'administration.");
        }
        Campagne c = campagnes.findByAnnee(annee).orElseThrow(() -> new ResourceNotFoundException("Campagne", annee));
        if (avecCin && !AdminAccess.isAdminOrDirecteur(acteur)) {
            throw new AccessDeniedException("Le CIN ne peut être inclus que par le super-administrateur ou le directeur.");
        }
        if (finale) {
            if (!AdminAccess.canManageCampaigns(acteur)) {
                throw new AccessDeniedException("La version finale est réservée au directeur.");
            }
            if (c.getStatut() != Campagne.Statut.REVUE && c.getStatut() != Campagne.Statut.CLOTUREE) {
                throw new IllegalArgumentException("La version finale se génère pendant la revue ou après la clôture.");
            }
        }
        List<String> fmts = new ArrayList<>();
        for (String f : formats == null ? List.<String>of() : formats) {
            String u = f == null ? "" : f.toUpperCase(Locale.ROOT);
            if (EXT.containsKey(u) && !fmts.contains(u)) fmts.add(u);
        }
        if (fmts.isEmpty()) throw new IllegalArgumentException("Choisissez au moins un format (DOCX, PDF ou XLSX).");

        RapportVersion v = new RapportVersion();
        v.setAnnee(annee);
        v.setNumero((int) versions.countByAnnee(annee) + 1);
        v.setNature(finale ? "FINALE" : "PROVISOIRE");
        v.setAvecCin(avecCin);
        v.setAuteur(acteur.getEmail());
        versions.save(v);

        ReportDataService.Donnees data = donnees.construire(annee, finale, avecCin);
        Path rep = Paths.get(dossier, String.valueOf(annee), "v" + v.getNumero());
        try {
            Files.createDirectories(rep);
            for (String fmt : fmts) {
                byte[] octets = switch (fmt) {
                    case "DOCX" -> ReportGenerator.docx(data);
                    case "PDF" -> ReportGenerator.pdf(data);
                    default -> ReportGenerator.xlsx(data);
                };
                String nom = "Rapport-activite-LIMTIC-" + annee + "-v" + v.getNumero()
                        + (finale ? "-final" : "-provisoire") + (avecCin ? "-cin" : "") + "." + EXT.get(fmt);
                Path fichier = rep.resolve(nom);
                Files.write(fichier, octets);
                RapportFichier rf = new RapportFichier();
                rf.setVersionId(v.getId());
                rf.setFormat(fmt);
                rf.setNom(nom);
                rf.setChemin(fichier.toString());
                rf.setTaille(octets.length);
                rf.setSha256(sha256(octets));
                fichiers.save(rf);
            }
        } catch (RuntimeException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Échec de la génération : " + e.getMessage(), e);
        }
        audit.enregistrer(acteur, "CREATION", "RAPPORT", v.getId(),
                "Génération du rapport " + annee + " (v" + v.getNumero() + ", " + v.getNature() + ", "
                        + String.join("/", fmts) + ")", null);
        return Map.of("tacheId", "v" + v.getId());
    }

    // ─── Tâches (génération synchrone : toujours terminée) ─────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> tache(String id) {
        RapportVersion v = versionDeTache(id);
        List<Map<String, Object>> fs = new ArrayList<>();
        for (RapportFichier f : fichiers.findByVersionId(v.getId())) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("format", f.getFormat());
            m.put("nom", f.getNom());
            m.put("progression", 100);
            m.put("etat", "PRET");
            m.put("taille", f.getTaille());
            m.put("erreur", null);
            m.put("fichierId", f.getId());
            fs.add(m);
        }
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("id", id);
        t.put("annee", v.getAnnee());
        t.put("etat", "TERMINEE");
        t.put("versionId", v.getId());
        t.put("fichiers", fs);
        return t;
    }

    private RapportVersion versionDeTache(String id) {
        try {
            Long vid = Long.valueOf(id.startsWith("v") ? id.substring(1) : id);
            return versions.findById(vid).orElseThrow(() -> new ResourceNotFoundException("Tâche", id));
        } catch (NumberFormatException e) {
            throw new ResourceNotFoundException("Tâche", id);
        }
    }

    // ─── Versions ──────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> lister(int annee, boolean detail, Compte moi) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (RapportVersion v : versions.findByAnneeOrderByNumeroDesc(annee)) {
            if (v.isAvecCin() && !AdminAccess.isAdminOrDirecteur(moi)) continue;
            out.add(detail ? detail(v, moi) : resume(v));
        }
        return out;
    }

    public Map<String, Object> archiver(Long versionId, Compte acteur) {
        if (!AdminAccess.canManageCampaigns(acteur)) throw new AccessDeniedException("Réservé au directeur.");
        RapportVersion v = versions.findById(versionId).orElseThrow(() -> new ResourceNotFoundException("Version", versionId));
        v.setArchivee(!v.isArchivee());
        versions.save(v);
        audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", v.getId(),
                "Version " + v.getNumero() + " (" + v.getAnnee() + ") " + (v.isArchivee() ? "archivée" : "désarchivée"), null);
        return detail(v, acteur);
    }

    private Map<String, Object> resume(RapportVersion v) {
        List<RapportFichier> fs = fichiers.findByVersionId(v.getId());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("nom", "Rapport " + v.getAnnee() + " — v" + v.getNumero() + (v.getNature().equals("FINALE") ? " (finale)" : ""));
        m.put("nature", v.getNature());
        m.put("formats", fs.stream().map(RapportFichier::getFormat).toList());
        m.put("date", v.getDate().toString());
        m.put("auteur", v.getAuteur() == null ? "" : v.getAuteur());
        m.put("etat", "PRETE");
        m.put("telechargements", fs.stream().mapToInt(RapportFichier::getTelechargements).sum());
        return m;
    }

    private Map<String, Object> detail(RapportVersion v, Compte moi) {
        List<Map<String, Object>> fs = new ArrayList<>();
        for (RapportFichier f : fichiers.findByVersionId(v.getId())) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", f.getId());
            m.put("versionId", v.getId());
            m.put("format", f.getFormat());
            m.put("nom", f.getNom());
            m.put("taille", f.getTaille());
            m.put("sha256", f.getSha256());
            m.put("telechargements", f.getTelechargements());
            m.put("telechargeParMoi", moi != null && moi.getEmail() != null
                    && telechargements.existsByFichierIdAndPar(f.getId(), moi.getEmail()));
            fs.add(m);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("numero", v.getNumero());
        m.put("annee", v.getAnnee());
        m.put("nature", v.getNature());
        m.put("avecCin", v.isAvecCin());
        m.put("date", v.getDate().toString());
        m.put("auteur", v.getAuteur() == null ? "" : v.getAuteur());
        m.put("fichiers", fs);
        m.put("signe", null);
        m.put("archivee", v.isArchivee());
        return m;
    }

    // ─── Téléchargement ────────────────────────────────────────────────────

    public Map<String, Object> lien(Long fichierId, Compte moi) {
        RapportFichier f = fichiers.findById(fichierId).orElseThrow(() -> new ResourceNotFoundException("Fichier", fichierId));
        RapportVersion v = versions.findById(f.getVersionId()).orElseThrow();
        if (v.isAvecCin() && !AdminAccess.isAdminOrDirecteur(moi)) {
            throw new AccessDeniedException("Ce fichier contient des CIN.");
        }
        LIENS.values().removeIf(l -> l.expire().isBefore(LocalDateTime.now()));
        String jeton = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
        LocalDateTime expire = LocalDateTime.now().plusMinutes(10);
        LIENS.put(jeton, new Lien(fichierId, moi.getEmail(), expire));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("url", ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/report/files/signed/").path(jeton).toUriString());
        m.put("expireLe", expire.toString());
        return m;
    }

    public Contenu telecharger(String jeton) {
        Lien l = LIENS.get(jeton);
        if (l == null || l.expire().isBefore(LocalDateTime.now())) {
            throw new AccessDeniedException("Lien expiré ou invalide.");
        }
        RapportFichier f = fichiers.findById(l.fichierId()).orElseThrow(() -> new ResourceNotFoundException("Fichier", l.fichierId()));
        byte[] octets;
        try {
            octets = Files.readAllBytes(Paths.get(f.getChemin()));
        } catch (Exception e) {
            throw new IllegalStateException("Fichier introuvable sur le serveur.", e);
        }
        f.setTelechargements(f.getTelechargements() + 1);
        fichiers.save(f);
        RapportTelechargement t = new RapportTelechargement();
        t.setFichierId(f.getId());
        t.setPar(l.par());
        telechargements.save(t);
        return new Contenu(octets, f.getNom(), TYPES.getOrDefault(f.getFormat(), "application/octet-stream"));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> historique(Long fichierId, Compte moi) {
        if (!AdminAccess.canValidateReport(moi)) throw new AccessDeniedException("Réservé à l'administration.");
        List<Map<String, Object>> out = new ArrayList<>();
        for (RapportTelechargement t : telechargements.findByFichierIdOrderByLeDesc(fichierId)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("par", t.getPar() == null ? "" : t.getPar());
            m.put("le", t.getLe().toString());
            out.add(m);
        }
        return out;
    }

    private static String sha256(byte[] data) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder sb = new StringBuilder();
        for (byte b : h) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
