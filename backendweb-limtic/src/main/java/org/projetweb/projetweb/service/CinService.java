package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.repository.CadreEquivalentRepository;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.MasterienRepository;
import org.projetweb.projetweb.security.crypto.CinCrypto;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CinService {

    private final ChercheurRepository chercheurRepository;
    private final DoctorantRepository doctorantRepository;
    private final MasterienRepository masterienRepository;
    private final CadreEquivalentRepository cadreRepository;

    /**
     * Valide le format (8 chiffres) et l'unicite du CIN parmi tous les membres.
     * @param hashCourant empreinte du CIN actuel de l'entite modifiee (null a la creation)
     * @return le CIN nettoye
     */
    public String valider(String cin, String hashCourant) {
        String propre = cin.trim();
        if (!propre.matches("^\\d{8}$")) {
            throw new IllegalArgumentException("Le CIN doit contenir exactement 8 chiffres.");
        }
        String hash = CinCrypto.hash(propre);
        if (!hash.equals(hashCourant) && (chercheurRepository.existsByCinHash(hash)
                || doctorantRepository.existsByCinHash(hash)
                || masterienRepository.existsByCinHash(hash)
                || cadreRepository.existsByCinHash(hash))) {
            throw new IllegalArgumentException("Ce CIN est déjà utilisé.");
        }
        return propre;
    }

    /** Vrai si un membre (chercheur, doctorant, masterien, cadre) porte deja ce CIN. */
    public boolean existe(String cin) {
        if (cin == null || !cin.trim().matches("^\\d{8}$")) return false;
        String hash = CinCrypto.hash(cin.trim());
        return chercheurRepository.existsByCinHash(hash)
                || doctorantRepository.existsByCinHash(hash)
                || masterienRepository.existsByCinHash(hash)
                || cadreRepository.existsByCinHash(hash);
    }
}