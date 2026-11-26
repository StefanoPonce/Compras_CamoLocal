// Archivos en el disco del propio servidor, en lugar de un almacenamiento en
// la nube. Las fotos de materiales y los adjuntos de las requisiciones se
// guardan en la carpeta "almacenamiento/" del proyecto y se sirven con la
// ruta /api/archivos/<carpeta>/<archivo> (ver app/api/archivos/[...ruta]).
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/** Carpetas permitidas dentro de almacenamiento/, una por tipo de archivo. */
export const CARPETAS = ["materiales", "requisiciones"] as const;
export type CarpetaArchivos = (typeof CARPETAS)[number];

/** Raíz del almacenamiento, dentro de la carpeta del proyecto. */
export const RAIZ_ALMACENAMIENTO = path.join(process.cwd(), "almacenamiento");

/** Prefijo de la URL pública de un archivo nuestro. */
export const RUTA_PUBLICA = "/api/archivos/";

export function esCarpetaArchivos(valor: string): valor is CarpetaArchivos {
  return (CARPETAS as readonly string[]).includes(valor);
}

/**
 * Nombres seguros: letras, números, punto, guion y guion bajo. Sin rutas ni
 * "..", así nadie puede salirse de la carpeta con un nombre tramposo.
 */
export function esNombreSeguro(nombre: string): boolean {
  return nombre.length > 0 && nombre.length <= 200 && /^[A-Za-z0-9._-]+$/.test(nombre) && !nombre.includes("..");
}

const MIME_POR_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
};

/** Tipo de contenido según la extensión del archivo. */
export function tipoMimeDe(nombre: string): string {
  const extension = path.extname(nombre).slice(1).toLowerCase();
  return MIME_POR_EXTENSION[extension] || "application/octet-stream";
}

/** Ruta absoluta de un archivo, validando que quede dentro de la raíz. */
function rutaAbsoluta(carpeta: CarpetaArchivos, nombre: string): string {
  const completa = path.join(RAIZ_ALMACENAMIENTO, carpeta, nombre);
  const raizConSeparador = RAIZ_ALMACENAMIENTO.endsWith(path.sep)
    ? RAIZ_ALMACENAMIENTO
    : RAIZ_ALMACENAMIENTO + path.sep;
  if (!completa.startsWith(raizConSeparador)) {
    throw new Error("Ruta de archivo inválida.");
  }
  return completa;
}

/**
 * Guarda el archivo en disco y devuelve su URL pública (relativa, así
 * funciona igual que esté en local o detrás de un dominio).
 */
export async function guardarArchivoLocal(
  carpeta: CarpetaArchivos,
  nombre: string,
  datos: Buffer
): Promise<string> {
  if (!esCarpetaArchivos(carpeta)) throw new Error(`Carpeta de archivos no permitida: ${carpeta}`);
  if (!esNombreSeguro(nombre)) throw new Error(`Nombre de archivo no permitido: ${nombre}`);
  const destino = rutaAbsoluta(carpeta, nombre);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, datos);
  return `${RUTA_PUBLICA}${carpeta}/${nombre}`;
}

/**
 * Borra un archivo a partir de su URL pública. Es "best effort": si la URL no
 * es nuestra o el archivo ya no existe, no pasa nada.
 */
export async function borrarArchivoLocal(url: string | null | undefined): Promise<void> {
  const relativa = urlRelativa(url);
  if (!relativa) return;
  const [carpeta, nombre] = relativa;
  try {
    await unlink(rutaAbsoluta(carpeta, nombre));
  } catch {
    // Ya no estaba: lo importante es no tumbar la operación que lo pedía.
  }
}

/** ¿Es esta URL un archivo nuestro (guardado en este servidor)? */
export function esUrlNuestra(url: string | null | undefined): boolean {
  return urlRelativa(url) !== null;
}

/** Separa "/api/archivos/<carpeta>/<archivo>" en sus dos piezas, si es válida. */
function urlRelativa(url: string | null | undefined): [CarpetaArchivos, string] | null {
  if (!url || !url.startsWith(RUTA_PUBLICA)) return null;
  const partes = url.slice(RUTA_PUBLICA.length).split("/");
  if (partes.length !== 2) return null;
  const [carpeta, nombre] = partes;
  if (!esCarpetaArchivos(carpeta) || !esNombreSeguro(nombre)) return null;
  return [carpeta, nombre];
}
