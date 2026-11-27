package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Doctorant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DoctorantRepository extends JpaRepository<Doctorant, Long> {
    boolean existsByCinHash(String cinHash);
    List<Doctorant> findByDirecteurs_Id(Long chercheurId);
}