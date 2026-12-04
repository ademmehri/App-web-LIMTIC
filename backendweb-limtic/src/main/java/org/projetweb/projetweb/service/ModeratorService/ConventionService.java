
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ModeratorDto.ConventionDto;
import org.projetweb.projetweb.dto.ModeratorDto.ConventionResponseDto;
import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.projetweb.projetweb.repository.ModeratorRepository.ConventionRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ConventionService {

    private final ConventionRepository conventionRepository;

    @Value("${application.upload.conventions-path:./uploads/conventions}")
    private String uploadDirectory;

    private final AuditService audit;

    public ConventionService(ConventionRepository conventionRepository, AuditService audit) {
        this.conventionRepository = conventionRepository;
        this.audit = audit;
    }

    private void journal(ActionAudit action, Convention c, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.CONVENTION, c.getId(), c.getReference())
                .avant(avant).apres(apres));
    }

    // Créer une convention
    public ConventionResponseDto creer(ConventionDto dto) {
        validerDates(dto.getDateDebut(), dto.getDateFin());

        if (conventionRepository.existsByReference(dto.getReference())) {
            throw new IllegalArgumentException("Cette référence existe déjà.");
        }

        Convention convention = new Convention();
        remplirConvention(convention, dto);

        Convention creee = conventionRepository.save(convention);
        ConventionResponseDto r = new ConventionResponseDto(creee);
        journal(ActionAudit.CREATION, creee, null, r);
        return r;
    }

    // Consulter toutes les conventions
    public List<ConventionResponseDto> obtenirToutes() {
        return conventionRepository.findAllByOrderByAnneeDesc()
                .stream()
                .map(ConventionResponseDto::new)
                .collect(Collectors.toList());
    }

    // Consulter une convention
    public ConventionResponseDto obtenirParId(Long id) {
        return new ConventionResponseDto(trouverConvention(id));
    }

    // Modifier une convention
    public ConventionResponseDto modifier(Long id, ConventionDto dto) {
        validerDates(dto.getDateDebut(), dto.getDateFin());

        Convention convention = trouverConvention(id);
        ConventionResponseDto avant = new ConventionResponseDto(convention);

        conventionRepository.findByReference(dto.getReference())
                .ifPresent(existing -> {
                    if (!existing.getId().equals(id)) {
                        throw new IllegalArgumentException(
                                "Cette référence existe déjà."
                        );
                    }
                });

        remplirConvention(convention, dto);

        Convention modifiee = conventionRepository.save(convention);
        ConventionResponseDto r = new ConventionResponseDto(modifiee);
        journal(ActionAudit.MODIFICATION, modifiee, avant, r);
        return r;
    }

    // Supprimer une convention
    public void supprimer(Long id) {
        Convention convention = trouverConvention(id);

        ConventionResponseDto avant = new ConventionResponseDto(convention);
        supprimerFichierPhysique(convention.getFichierPdfPath());

        conventionRepository.delete(convention);
        journal(ActionAudit.SUPPRESSION, convention, avant, null);
    }

    // Ajouter ou remplacer le PDF
    public ConventionResponseDto ajouterPdf(Long id, MultipartFile fichier) {

        if (fichier == null || fichier.isEmpty()) {
            throw new IllegalArgumentException("Veuillez sélectionner un fichier PDF.");
        }

        if (fichier.getSize() > 20 * 1024 * 1024) {
            throw new IllegalArgumentException(
                    "Le fichier ne doit pas dépasser 20 Mo."
            );
        }

        String nomOriginal = StringUtils.cleanPath(
                fichier.getOriginalFilename() == null
                        ? ""
                        : fichier.getOriginalFilename()
        );

        if (!nomOriginal.toLowerCase().endsWith(".pdf")) {
            throw new IllegalArgumentException("Seuls les fichiers PDF sont acceptés.");
        }

        if (fichier.getContentType() != null
                && !fichier.getContentType().equalsIgnoreCase("application/pdf")) {
            throw new IllegalArgumentException("Type de fichier invalide.");
        }

        Convention convention = trouverConvention(id);

        try {
            Path dossier = Paths.get(uploadDirectory)
                    .toAbsolutePath()
                    .normalize();

            Files.createDirectories(dossier);

            String nomFichier = UUID.randomUUID() + ".pdf";
            Path destination = dossier.resolve(nomFichier).normalize();

            if (!destination.startsWith(dossier)) {
                throw new IllegalArgumentException("Chemin de fichier invalide.");
            }

            Files.copy(
                    fichier.getInputStream(),
                    destination,
                    StandardCopyOption.REPLACE_EXISTING
            );

            supprimerFichierPhysique(convention.getFichierPdfPath());

            convention.setFichierPdfPath(destination.toString());
            convention.setFichierPdfName(nomOriginal);

            return new ConventionResponseDto(
                    conventionRepository.save(convention)
            );

        } catch (IOException e) {
            throw new RuntimeException("Erreur lors de l'enregistrement du PDF.", e);
        }
    }

    // Obtenir le chemin du PDF pour le téléchargement
    public Path obtenirCheminPdf(Long id) {
        Convention convention = trouverConvention(id);

        if (convention.getFichierPdfPath() == null) {
            throw new IllegalArgumentException("Cette convention ne possède pas de PDF.");
        }

        Path chemin = Paths.get(convention.getFichierPdfPath()).toAbsolutePath().normalize();

        if (!Files.exists(chemin)) {
            throw new IllegalArgumentException("Le fichier PDF est introuvable.");
        }

        return chemin;
    }

    // Supprimer uniquement le PDF
    public void supprimerPdf(Long id) {
        Convention convention = trouverConvention(id);

        supprimerFichierPhysique(convention.getFichierPdfPath());

        convention.setFichierPdfPath(null);
        convention.setFichierPdfName(null);

        conventionRepository.save(convention);
    }

    // Recherche par année
    public List<ConventionResponseDto> obtenirParAnnee(Integer annee) {
        return conventionRepository.findAllByOrderByAnneeDesc()
                .stream()
                .filter(c -> c.getAnnee().equals(annee))
                .map(ConventionResponseDto::new)
                .collect(Collectors.toList());
    }

    private Convention trouverConvention(Long id) {
        return conventionRepository.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException("Convention introuvable : " + id)
                );
    }

    private void remplirConvention(Convention convention, ConventionDto dto) {
        convention.setAnnee(dto.getAnnee());
        convention.setReference(dto.getReference().trim());
        convention.setType(dto.getType().trim());
        convention.setPartenaire(dto.getPartenaire().trim());
        convention.setObjet(dto.getObjet().trim());
        convention.setDateDebut(dto.getDateDebut());
        convention.setDateFin(dto.getDateFin());
    }

    private void validerDates(LocalDate debut, LocalDate fin) {
        if (debut != null && fin != null && fin.isBefore(debut)) {
            throw new IllegalArgumentException(
                    "La date de fin doit être postérieure à la date de début."
            );
        }
    }

    private void supprimerFichierPhysique(String chemin) {
        if (chemin == null || chemin.isBlank()) {
            return;
        }

        try {
            Files.deleteIfExists(Paths.get(chemin));
        } catch (IOException e) {
            throw new RuntimeException("Impossible de supprimer le fichier PDF.", e);
        }
    }
}

