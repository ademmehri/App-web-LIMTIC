
package org.projetweb.projetweb.model.DocumentModel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "document_fichiers", uniqueConstraints = {
        @UniqueConstraint(name = "uk_document_fichier_sha256", columnNames = "sha256")
})
@Getter
@Setter
@NoArgsConstructor
public class DocumentFichier {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nomOriginal;

    @Column(nullable = false)
    private String cheminFichier;

    @Column(nullable = false, length = 150)
    private String typeMimeReel;

    @Column(nullable = false)
    private Long taille;

    @Column(nullable = false, length = 64)
    private String sha256;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "document_id", nullable = false)
    private Document document;

    @Column(nullable = false, updatable = false)
    private LocalDateTime dateTeleversement;

    @PrePersist
    protected void onCreate() {
        dateTeleversement = LocalDateTime.now();
    }
}
