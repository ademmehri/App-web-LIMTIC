package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.GradeCorps;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.repository.GradeCorpsRepository;
import org.springframework.stereotype.Service;
import org.projetweb.projetweb.exception.ResourceNotFoundException;

import java.util.List;

@Service
@RequiredArgsConstructor
public class GradeCorpsService {

    private final GradeCorpsRepository gradeCorpsRepository;

    /** Corps (A ou B) deduit du grade, ou null si le grade est inconnu. */
    public Corps corpsDe(String grade) {
        if (grade == null || grade.isBlank()) return null;
        return gradeCorpsRepository.findByGradeIgnoreCase(grade.trim())
                .map(GradeCorps::getCorps)
                .orElse(null);
    }

    public List<GradeCorps> lister() {
        return gradeCorpsRepository.findAll();
    }

    public GradeCorps enregistrer(String grade, Corps corps) {
        GradeCorps gc = gradeCorpsRepository.findByGradeIgnoreCase(grade.trim())
                .orElseGet(() -> GradeCorps.builder().grade(grade.trim()).build());
        gc.setCorps(corps);
        return gradeCorpsRepository.save(gc);
    }

    public void supprimer(Long id) {
        if (!gradeCorpsRepository.existsById(id)) {
            throw new ResourceNotFoundException("Grade", id);
        }
        gradeCorpsRepository.deleteById(id);
    }
}