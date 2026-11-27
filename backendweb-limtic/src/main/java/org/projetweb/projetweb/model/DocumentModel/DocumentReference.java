package org.projetweb.projetweb.model.DocumentModel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "document_references", indexes = @Index(name = "idx_document_reference_document", columnList = "document_id"))
@Getter
@Setter
@NoArgsConstructor
public class DocumentReference {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "document_id", nullable = false)
    private Document document;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String contenu;
    private Integer ordreReference;
}
