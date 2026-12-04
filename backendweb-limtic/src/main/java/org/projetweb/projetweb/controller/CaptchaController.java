package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.service.ModeratorService.CaptchaService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Défi ALTCHA (preuve de travail résolue dans le navigateur), public et jamais mis en cache. */
@RestController
@RequestMapping("/api/captcha")
@RequiredArgsConstructor
public class CaptchaController {

    private final CaptchaService captcha;

    @GetMapping("/challenge")
    public ResponseEntity<Map<String, Object>> challenge() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(captcha.creerDefi());
    }
}
