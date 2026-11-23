
package org.projetweb.projetweb.model.DocumentModel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "document_pages",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_document_page_numero",
            columnNames = {"document_id", "numero_page"}
        )
    },
    indexes = {
        @Index(name = "idx_document_page_document", columnList = "document_id")
    }
)
@Getter
@Setter
@NoArgsConstructor
public class DocumentPage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "document_id", nullable = false)
    private Document document;

    @Column(nullable = false)
    private Integer numeroPage;

    @Column(columnDefinition = "TEXT")
    private String contenu;
}
