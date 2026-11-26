// Subida y borrado de las fotos de productos. Los archivos se guardan en el
// disco del servidor (carpeta "almacenamiento/materiales/") y se sirven con
// /api/archivos/materiales/<archivo>, así el sistema no depende de ningún
// servicio en la nube.
import { borrarArchivoLocal, esUrlNuestra, guardarArchivoLocal } from "@/lib/archivos-locales";

const CARPETA = "materiales";
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const TIPOS_PERMITIDOS = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

/** Acepta el archivo que viene del FormData sin depender del global File
 *  (en algunos runtimes de Node ese global no existe). */
function esArchivo(valor: unknown): valor is File {
  return (
    typeof valor === "object" &&
    valor !== null &&
    typeof (valor as File).name === "string" &&
    typeof (valor as File).arrayBuffer === "function"
  );
}

/** Devuelve el archivo de imagen adjunto (o null si no venía) y, si el
 *  archivo no sirve como foto de producto, explica el motivo. */
export function leerImagenAdjunta(datos: FormData): { archivo: File | null; error: string | null } {
  const imagen = datos.get("imagen");
  if (!esArchivo(imagen) || imagen.size === 0) return { archivo: null, error: null };
  if (!TIPOS_PERMITIDOS.includes(imagen.type.toLowerCase())) {
    return { archivo: null, error: "La imagen debe estar en formato JPG, PNG, WEBP o GIF." };
  }
  if (imagen.size > MAX_BYTES) {
    return { archivo: null, error: "La imagen no puede pesar más de 8 MB." };
  }
  return { archivo: imagen, error: null };
}

function extensionDe(tipo: string): string {
  const mapa: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  return mapa[tipo.toLowerCase()] || "jpg";
}

/** Guarda la foto del producto en el servidor y devuelve su URL pública. */
export async function subirImagenMaterial(archivo: File): Promise<string> {
  const tipo = (archivo.type || "image/jpeg").toLowerCase();
  const nombre = `material-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensionDe(tipo)}`;
  const cuerpo = Buffer.from(await archivo.arrayBuffer());
  return guardarArchivoLocal(CARPETA, nombre, cuerpo);
}

/** Borra la foto. Es "best effort": si algo falla (por ejemplo que la
 *  imagen ya no exista) no se interrumpe la operación. */
export async function borrarImagenMaterial(url: string | null | undefined): Promise<void> {
  // Las URLs viejas de Supabase Storage ya no se pueden borrar desde aquí:
  // cuando quedan, es que todavía no se migraron a este servidor.
  if (!esUrlNuestra(url)) return;
  await borrarArchivoLocal(url);
}
