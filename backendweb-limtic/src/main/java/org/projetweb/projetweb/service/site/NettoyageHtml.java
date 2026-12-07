package org.projetweb.projetweb.service.site;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Attribute;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.DocumentType;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Node;
import org.jsoup.parser.Parser;
import org.jsoup.safety.Safelist;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Nettoyage par liste blanche, côté serveur, de tout HTML enregistré (le front nettoie aussi à
 * l'affichage, mais le serveur ne lui fait pas confiance) et des SVG envoyés comme logos.
 */
public final class NettoyageHtml {

    private NettoyageHtml() {}

    /** Base fictive : sert seulement à accepter les liens relatifs au site (« /credits »). */
    private static final String BASE = "https://site.invalide";

    /** Pages légales : même liste que les actualités (B-5), plus les liens relatifs. */
    private static final Safelist PAGES_LEGALES = new Safelist()
            .addTags("p", "br", "h2", "h3", "strong", "em", "ul", "ol", "li", "a", "blockquote",
                    "figure", "figcaption", "img")
            .addAttributes("a", "href")
            .addAttributes("img", "src", "alt")
            .addProtocols("a", "href", "http", "https", "mailto")
            .addProtocols("img", "src", "http", "https")
            .preserveRelativeLinks(true);

    /** Mot du directeur : p, strong, em, ul, ol, li, a, br. */
    private static final Safelist MOT_DIRECTEUR = new Safelist()
            .addTags("p", "br", "strong", "em", "ul", "ol", "li", "a")
            .addAttributes("a", "href")
            .addProtocols("a", "href", "http", "https", "mailto")
            .preserveRelativeLinks(true);

    /** Présentation d'un axe : texte mis en forme, titres et liens, sans image. */
    private static final Safelist PRESENTATION_AXE = new Safelist()
            .addTags("p", "br", "h2", "h3", "strong", "em", "ul", "ol", "li", "a", "blockquote")
            .addAttributes("a", "href")
            .addProtocols("a", "href", "http", "https", "mailto")
            .preserveRelativeLinks(true);

    public static String presentationAxe(String html) {
        return nettoyer(html, PRESENTATION_AXE);
    }

    public static String pageLegale(String html) {
        return nettoyer(html, PAGES_LEGALES);
    }

    public static String motDirecteur(String html) {
        return nettoyer(html, MOT_DIRECTEUR);
    }

    private static String nettoyer(String html, Safelist liste) {
        if (html == null || html.isBlank()) return "";
        Document.OutputSettings sortie = new Document.OutputSettings().prettyPrint(false);
        return Jsoup.clean(html, BASE, liste, sortie).trim();
    }

    // ── SVG ─────────────────────────────────────────────────────────

    private static final Set<String> BALISES_SVG_INTERDITES = Set.of(
            "script", "foreignobject", "iframe", "embed", "object", "audio", "video", "canvas",
            "handler", "listener", "set", "animate", "animatemotion", "animatetransform");

    /**
     * Retire d'un SVG tout ce qui peut exécuter du code ou charger une ressource externe :
     * balises actives, attributs {@code on*}, liens autres qu'internes (#…) ou images intégrées,
     * styles suspects, DOCTYPE (entités). Renvoie {@code null} si le fichier n'est pas un SVG.
     */
    public static String svg(String source) {
        if (source == null || source.isBlank()) return null;
        Document doc = Jsoup.parse(source, "", Parser.xmlParser());
        doc.outputSettings().syntax(Document.OutputSettings.Syntax.xml).prettyPrint(false);

        for (Node n : new ArrayList<>(doc.childNodes())) {
            if (n instanceof DocumentType) n.remove();
        }
        Element racine = doc.children().first();
        if (racine == null || !"svg".equals(nomLocal(racine.tagName())) || doc.children().size() != 1) {
            return null;
        }

        List<Element> aRetirer = new ArrayList<>();
        for (Element e : doc.getAllElements()) {
            String balise = nomLocal(e.tagName());
            if (BALISES_SVG_INTERDITES.contains(balise)) {
                aRetirer.add(e);
                continue;
            }
            if ("style".equals(balise) && styleDangereux(e.data() + e.text())) {
                aRetirer.add(e);
                continue;
            }
            List<String> attributs = new ArrayList<>();
            for (Attribute a : e.attributes()) {
                String nom = nomLocal(a.getKey());
                String valeur = a.getValue() == null ? "" : a.getValue().trim().toLowerCase(Locale.ROOT);
                if (nom.startsWith("on")
                        || (nom.equals("href") && !lienSvgAutorise(valeur))
                        || (nom.equals("style") && styleDangereux(valeur))
                        || valeur.contains("javascript:")) {
                    attributs.add(a.getKey());
                }
            }
            attributs.forEach(e::removeAttr);
        }
        aRetirer.forEach(Element::remove);
        return doc.outerHtml();
    }

    private static boolean lienSvgAutorise(String valeur) {
        return valeur.startsWith("#") || valeur.matches("^data:image/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\\s]*$");
    }

    private static boolean styleDangereux(String style) {
        String s = style.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
        return s.contains("javascript:") || s.contains("expression(") || s.contains("@import")
                || s.contains("behavior:") || (s.contains("url(") && !s.matches(".*url\\(['\"]?#.*"));
    }

    private static String nomLocal(String nom) {
        String n = nom.toLowerCase(Locale.ROOT);
        int i = n.indexOf(':');
        return i >= 0 ? n.substring(i + 1) : n;
    }
}
