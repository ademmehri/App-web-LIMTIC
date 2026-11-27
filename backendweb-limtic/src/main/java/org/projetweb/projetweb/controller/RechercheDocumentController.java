package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.service.RechercheDocumentService;
import org.projetweb.projetweb.dto.DocumentDto.RechercheDocumentDto;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController @RequestMapping("/api") @RequiredArgsConstructor
public class RechercheDocumentController {
 private final RechercheDocumentService service;
 @GetMapping("/search") public RechercheDocumentDto rechercher(@RequestParam String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="10") int taille){return service.rechercher(q,page,taille);}
 @GetMapping("/search/hybrid") public List<Map<String,Object>> hybride(@RequestParam String q,@RequestParam(defaultValue="10") int limite){return service.hybride(q,limite);}
 @GetMapping("/themes") public List<Map<String,Object>> themes(){return service.themes();}
 @GetMapping("/search/autocomplete") public List<Map<String,Object>> autocomplete(@RequestParam String q){return service.autocomplete(q);}
 @GetMapping("/search/{id}/similar") public List<Map<String,Object>> similaires(@PathVariable Long id,@RequestParam(defaultValue="5") int limite){return service.similaires(id,limite);}
}
