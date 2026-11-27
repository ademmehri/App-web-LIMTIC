package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Masterien;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MasterienRepository extends JpaRepository<Masterien, Long> {
    boolean existsByCinHash(String cinHash);
    List<Masterien> findByEncadrants_Id(Long chercheurId);
}