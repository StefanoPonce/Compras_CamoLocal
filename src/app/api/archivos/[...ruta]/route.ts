// Sirve los archivos guardados en "almacenamiento/" (fotos de materiales y
// adjuntos de las requisiciones). El navegador pide /api/archivos/<carpeta>/
// <archivo> y aquí se lee el archivo del disco y se devuelve con su tipo de
// contenido. Solo se aceptan las carpetas permitidas y nombres sin rutas.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  RAIZ_ALMACENAMIENTO,
  esCarpetaArchivos,
  esNombreSeguro,
  tipoMimeDe,
} from "@/lib/archivos-locales";

type Params = { params: { ruta: string[] } };

async function responder(params: Params["params"], metodo: "GET" | "HEAD"): Promise<NextResponse> {
  const partes = Array.isArray(params?.ruta) ? params.ruta : [];
  if (partes.length !== 2) {
    return NextResponse.json({ error: "Ruta de archivo inválida." }, { status: 404 });
  }

  const [carpeta, nombre] = partes;
  if (!esCarpetaArchivos(carpeta) || !esNombreSeguro(nombre)) {
    return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  }

  const ruta = path.join(RAIZ_ALMACENAMIENTO, carpeta, nombre);
  let cuerpo: Buffer;
  try {
    cuerpo = await readFile(ruta);
  } catch {
    return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  }

  return new NextResponse(metodo === "HEAD" ? null : new Uint8Array(cuerpo), {
    headers: {
      "Content-Type": tipoMimeDe(nombre),
      "Content-Length": String(cuerpo.byteLength),
      "Content-Disposition": `inline; filename="${nombre}"`,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(_request: Request, { params }: Params) {
  return responder(params, "GET");
}

export async function HEAD(_request: Request, { params }: Params) {
  return responder(params, "HEAD");
}
