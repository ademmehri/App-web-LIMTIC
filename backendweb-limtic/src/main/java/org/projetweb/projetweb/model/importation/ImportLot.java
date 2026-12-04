package org.projetweb.projetweb.model.importation;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Un import de l'assistant (/admin/import) : fichier, auteur, fiches créées (pour l'annulation pendant 24 h,
 * dans l'ordre inverse de création).
 */
@Entity
@Table(name = "imports_donnees")
@Getter
@Setter
@NoArgsConstructor
public class ImportLot {

    /** Fiche créée par l'import : catégorie du WorkflowService (chercheurs, doctorants…) et identifiant. */
    @Embeddable
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Element {
        @Column(name = "categorie", length = 40, nullable = false)
        private String categorie;

        @Column(name = "ref_id", nullable = false)
        private Long refId;
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30)
    private String type;

    @Column(length = 255)
    private String fichier;

    @Column(length = 150)
    private String auteurEmail;

    @Column(name = "date_import", nullable = false)
    private LocalDateTime date;

    private int lignes;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "imports_donnees_elements", joinColumns = @JoinColumn(name = "import_id"))
    @OrderColumn(name = "ordre")
    private List<Element> elements = new ArrayList<>();

    private LocalDateTime annuleLe;
}
