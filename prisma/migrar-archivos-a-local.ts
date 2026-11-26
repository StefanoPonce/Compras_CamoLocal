// Pasa los archivos de Supabase Storage al disco de esta máquina.
//
//   npx tsx prisma/migrar-archivos-a-local.ts
//
// Busca en la base todas las fotos de materiales y adjuntos de requisiciones
// cuya URL todavía apunte a Supabase Storage, los descarga, los guarda en
// "almacenamiento/<carpeta>/" y reescribe la fila para que la URL apunte a
// /api/archivos/<carpeta>/<archivo>, que es como las sirve el sistema ahora.
//
// Es idempotente: si algo ya está bajado o la URL ya es local, no hace nada.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** Raíz del almacenamiento local (la misma que usa src/lib/archivos-locales). */
const RAIZ = path.join(process.cwd(), "almacenamiento");

/** Único formato de URL de Storage que manejamos: público y con carpeta propia. */
const PATRON = /^(https?:\/\/[^/]+)\/storage\/v1\/object\/public\/(materiales|requisiciones)\/([^/?#]+)$/;

type Pendiente = { url: string; carpeta: string; nombre: string };

async function main() {
  const materiales = await prisma.material.findMany({
    where: { imagenUrl: { contains: "supabase" } },
    select: { id: true, imagenUrl: true },
  });
  const detalles = await prisma.detalleOrden.findMany({
    where: { adjuntoUrl: { contains: "supabase" } },
    select: { id: true, adjuntoUrl: true },
  });

  const pendientes = new Map<string, Pendiente>();
  const urls = [
    ...materiales.map((f) => f.imagenUrl),
    ...detalles.map((f) => f.adjuntoUrl),
  ];
  for (const url of urls) {
    if (!url || pendientes.has(url)) continue;
    const partes = url.match(PATRON);
    if (!partes) {
      console.log(`  ! URL que no reconozco, se queda como está: ${url}`);
      continue;
    }
    pendientes.set(url, { url, carpeta: partes[2], nombre: partes[3] });
  }

  if (pendientes.size === 0) {
    console.log("No hay archivos pendientes: todo ya está en el disco local.");
    return;
  }

  console.log(`Archivos por pasar al disco local: ${pendientes.size}`);
  let listos = 0;
  let fallidos = 0;

  for (const { url, carpeta, nombre } of pendientes.values()) {
    const destino = path.join(RAIZ, carpeta, nombre);
    const nuevaUrl = `/api/archivos/${carpeta}/${nombre}`;

    try {
      if (!existsSync(destino)) {
        const respuesta = await fetch(url);
        if (!respuesta.ok) {
          throw new Error(`Supabase respondió ${respuesta.status}`);
        }
        const cuerpo = Buffer.from(await respuesta.arrayBuffer());
        mkdirSync(path.dirname(destino), { recursive: true });
        writeFileSync(destino, cuerpo);
        console.log(`  ↓ ${carpeta}/${nombre} (${cuerpo.byteLength} bytes)`);
      } else {
        console.log(`  = ${carpeta}/${nombre} ya estaba bajado`);
      }

      const [actuales, actualesDetalle] = await Promise.all([
        prisma.material.updateMany({ where: { imagenUrl: url }, data: { imagenUrl: nuevaUrl } }),
        prisma.detalleOrden.updateMany({ where: { adjuntoUrl: url }, data: { adjuntoUrl: nuevaUrl } }),
      ]);
      console.log(`  → ${nuevaUrl} (${actuales.count + actualesDetalle.count} fila(s) actualizada(s))`);
      listos++;
    } catch (error) {
      fallidos++;
      console.error(`  ✗ ${nombre}: ${(error as Error).message}`);
    }
  }

  console.log(`\nListos: ${listos} · Fallidos: ${fallidos}`);
  if (fallidos > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
