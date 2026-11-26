// Subida y borrado de los archivos que el solicitante adjunta a cada renglón
// de la requisición: puede ser una foto o un documento PDF.
//
// Van a una carpeta aparte de las fotos de productos ("requisiciones"),
// porque aquí se suben documentos que además se descargan, no se pintan. El
// archivo vive en el disco del servidor y su URL (/api/archivos/…)
// se abre con un simple enlace, igual que antes con el bucket público.
import { borrarArchivoLocal, esUrlNuestra, guardarArchivoLocal } from "@/lib/archivos-locales";

const CARPETA = "requisiciones";
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB por archivo

const TIPOS_PERMITIDOS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};

export const ACEPTA_ADJUNTOS = "image/jpeg,image/png,image/webp,application/pdf";

/** Texto para el <input accept> y para el error que ve el solicitante. */
export const TIPOS_ADJUNTO_TEXTO = "JPG, PNG, WEBP o PDF";

/** Reconoce un archivo sin depender del global File (no existe en algunos
 *  runtimes de Node) y, si sirve, devuelve su extensión. */
function revisar(valor: unknown): { archivo: File; extension: string } | { archivo: null; error: string } {
  const esArchivo =
    typeof valor === "object" &&
    valor !== null &&
    typeof (valor as File).name === "string" &&
    typeof (valor as File).arrayBuffer === "function";

  if (!esArchivo) return { archivo: null, error: "No se reconoce el archivo adjunto." };
  const archivo = valor as File;

  // Un input file que el usuario no tocó llega con nombre vacío y tamaño 0.
  if (!archivo.name || archivo.size === 0) return { archivo: null, error: "" };

  const tipo = (archivo.type || "").toLowerCase();
  const extension = TIPOS_PERMITIDOS[tipo];
  if (!extension) {
    return { archivo: null, error: `El adjunto debe estar en formato ${TIPOS_ADJUNTO_TEXTO}.` };
  }
  if (archivo.size > MAX_BYTES) {
    return { archivo: null, error: "Cada archivo puede pesar hasta 8 MB." };
  }
  return { archivo, extension };
}

/** Toma todos los adjuntos de un FormData (uno por renglón) y valida cada uno. */
export function leerAdjuntos(datos: FormData): { archivos: (File | null)[]; error: string | null } {
  const archivos: (File | null)[] = [];

  for (const valor of datos.getAll("adjunto")) {
    const revisado = revisar(valor);
    if ("error" in revisado && revisado.error) {
      return { archivos: [], error: revisado.error };
    }
    if ("error" in revisado) {
      archivos.push(null);
    } else {
      archivos.push(revisado.archivo);
    }
  }
  return { archivos, error: null };
}

/** Guarda el archivo en el servidor y devuelve su URL pública y el nombre
 *  original, que es lo que se le muestra al solicitante para que sepa qué
 *  adjuntó. */
export async function subirAdjunto(archivo: File): Promise<{ url: string; nombre: string }> {
  const tipo = (archivo.type || "application/pdf").toLowerCase();
  const extension = TIPOS_PERMITIDOS[tipo] || "pdf";
  // El nombre en disco no es el que trae el archivo: se le pone uno único
  // para que dos adjuntos con el mismo nombre no se pisen.
  const nombre = `adjunto-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const cuerpo = Buffer.from(await archivo.arrayBuffer());

  return {
    url: await guardarArchivoLocal(CARPETA, nombre, cuerpo),
    // Se limpia la ruta que algunos navegadores agregan por seguridad.
    nombre: archivo.name.split(/[\\/]/).pop() || `adjunto.${extension}`,
  };
}

export function esImagen(tipo: string): boolean {
  return tipo.toLowerCase().startsWith("image/");
}

/** Borra el archivo. Es "best effort": si algo falla se deja el archivo
 *  huérfano, que es preferible a tumbar la operación. */
export async function borrarAdjunto(url: string | null | undefined): Promise<void> {
  // Las URLs viejas de Supabase Storage ya no se pueden borrar desde aquí:
  // cuando quedan, es que todavía no se migraron a este servidor.
  if (!esUrlNuestra(url)) return;
  await borrarArchivoLocal(url);
}
