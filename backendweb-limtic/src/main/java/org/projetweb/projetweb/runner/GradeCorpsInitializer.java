package org.projetweb.projetweb.runner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.GradeCorps;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.repository.GradeCorpsRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class GradeCorpsInitializer implements CommandLineRunner {

    private final GradeCorpsRepository repository;

    @Override
    public void run(String... args) {
        if (repository.count() > 0) return;

        List<GradeCorps> valeurs = List.of(
                gc("Professeur d'Enseignement Supérieur", Corps.A),
                gc("Maître de Conférences", Corps.A),
                gc("Maître Technologue", Corps.A),
                gc("Maître Assistant", Corps.B),
                gc("Technologue", Corps.B),
                gc("Assistant Technologue", Corps.B),
                gc("Assistant", Corps.B)
        );
        repository.saveAll(valeurs);
        log.info("Table grade_corps initialisee ({} grades).", valeurs.size());
    }

    private GradeCorps gc(String grade, Corps corps) {
        return GradeCorps.builder().grade(grade).corps(corps).build();
    }
}