/**
 * Fichiers choisis dans un formulaire et pas encore envoyés : l'aperçu utilise une URL `blob:`,
 * que le service remplace par le fichier lui-même au moment de l'envoi (jamais envoyée telle quelle).
 */
const files = new Map<string, File>();

export function previewUrl(file: File): string {
  const url = URL.createObjectURL(file);
  files.set(url, file);
  return url;
}

export function pendingFile(url: string | null | undefined): File | null {
  return (url && files.get(url)) || null;
}

export function isPending(url: string | null | undefined): boolean {
  return !!url && url.startsWith('blob:');
}
