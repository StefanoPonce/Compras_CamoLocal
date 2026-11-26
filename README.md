# Compras — Fundación CAMO

Sistema de proceso de compras con cinco roles (Administrador, Sub
Administrador, Jefe inmediato, Responsable de gestión y Responsable de
solicitar), catálogo de
proveedores y materiales, órdenes de compra, descargo de inventario y una
bitácora que registra todo lo que hace cada usuario. Hecho con **Next.js 14**,
**Prisma** y **PostgreSQL**.

## Roles y permisos

La matriz vive en un solo archivo: `src/lib/permisos.ts`. Todo el sistema
(menú, páginas y acciones del servidor) consulta esa matriz.

| # | Rol | Función |
|---|-----|---------|
| 1 | **Administrador** | Acceso total: da permisos, resetea contraseñas, crea usuarios, ve bitácora, reportes, proveedores, materiales, órdenes e inventario. |
| 2 | **Sub Administrador** | Genera reportes; realiza, modifica y autoriza órdenes; alimenta la base de datos (crea proveedores e insumos) y descarga inventario. |
| 3 | **Jefe inmediato** | Realiza, modifica y autoriza órdenes, y genera reportes. |
| 4 | **Responsable de gestión** | Consulta todas las requisiciones, entra a Gestión (consolidación), descarga inventario y genera reportes. No autoriza ni recibe. |
| 5 | **Responsable de solicitar** | Realiza requisiciones (órdenes de compra) y descarga de bodega **solo de sus propias requisiciones**. |

El administrador también puede personalizar, por usuario, qué módulos del menú
puede ver cada persona. El panel está disponible al crear o editar un usuario en
**Usuarios**. Los permisos de acciones dentro de cada módulo siguen dependiendo
del rol seleccionado.

### Quién ve el historial de requisiciones

- **Administrador, Sub Administrador, Jefe inmediato y Responsable de
  gestión** ven **todas** las requisiciones: las lista, las revisa y las
  imprime. (Solo los tres primeros las aprueban.)
- **Responsable de solicitar** ve **solo las requisiciones que él creó**. No
  aparece en su lista ninguna requisición de otro usuario, y tampoco puede
  abrir ni imprimir la hoja de una requisición ajena.

La entrega de los materiales (el botón *Registrar entrega*) la hace el
solicitante de esa requisición o, si no es de él, cualquiera de los roles que
autorizan.

### Inventario propio

- **Responsable de solicitar** solo ve **su** inventario. En el **Panel**, los
  indicadores de materiales y la tabla *Hay que reponer* muestran únicamente
  los materiales de las requisiciones que él envió (lo solicitado y lo ya
  recibido; un borrador todavía no cuenta). En **Descargo de inventario**
  aparecen solo esos materiales, junto con **los descargos que él mismo
  registró**: no ve las salidas que hizo otra persona. El servidor valida el
  descargo, así que tampoco se puede restar existencia de un material ajeno
  enviando el formulario a mano.
- Los demás roles (Administrador, Sub Administrador, Jefe inmediato y
  Responsable de gestión) ven el inventario completo de la fundación.
- El catálogo de **Materiales** sigue siendo el mismo para todos; lo que se
  limita por usuario es el módulo de inventario.

## 1. Requisitos

- [Node.js](https://nodejs.org) versión 18 o superior
- [PostgreSQL](https://www.postgresql.org/download/) instalado y corriendo
  (localmente; el sistema no depende de ningún servicio en la nube)
- Visual Studio Code (o el editor que prefieras)

## 2. Abrir el proyecto

1. Descomprime `compras-camo.zip`.
2. Abre la carpeta `compras-camo` en Visual Studio Code (`Archivo → Abrir carpeta…`).
3. Abre una terminal integrada (`Terminal → Nueva terminal`).

## 3. Instalar las dependencias

```bash
npm install
```

## 4. Configurar la base de datos

1. Copia el archivo de ejemplo:

   ```bash
   cp .env.example .env
   ```

2. Abre `.env` y reemplaza `DATABASE_URL` con la conexión a tu base
   PostgreSQL **local**, por ejemplo:

   ```
   DATABASE_URL="postgresql://postgres:tu_clave@localhost:5432/compras_camo"
   ```

   (Esta máquina ya trae PostgreSQL 18 con la base `compras_camo` creada y
   la clave `CAMO_compras_2026` del usuario `postgres`.)

3. Genera una clave para `NEXTAUTH_SECRET` y pégala en `.env`:

   ```bash
   openssl rand -base64 32
   ```

   (En Windows sin `openssl`, puedes usar cualquier cadena aleatoria larga,
   por ejemplo generada en https://generate-secret.vercel.app/32.)

4. Crea las tablas en la base de datos a partir del esquema de Prisma:

   ```bash
   npx prisma migrate dev --name inicial
   ```

5. Si actualizas una base que ya existe, agrega la columna de módulos por usuario
   una sola vez:

   ```bash
   npx prisma db execute --file prisma/migracion-modulos-usuario.sql --schema prisma/schema.prisma
   ```

   Y si vienes de una versión que todavía manejaba precios, aplica también la
   migración que los deja de usar:

   ```bash
   npx prisma db execute --file prisma/migracion-sin-precios.sql --schema prisma/schema.prisma
   ```

   Esa migración **no borra** las columnas `precio`, `total` ni `precioUltimo`:
   solo les pone un valor por defecto y el sistema deja de leerlas y escribirlas,
   por si hay que volver atrás. La fundación maneja los precios por fuera del
   sistema.

   Y si vienes de una versión donde el programa era de toda la requisición:

   ```bash
   npx prisma db execute --file prisma/migracion-programa-por-renglon.sql --schema prisma/schema.prisma
   ```

   Esa mueve el programa a cada renglón y agrega los adjuntos. Traspasa el
   programa que ya tenían las requisiciones viejas a sus renglones, así que no
   se pierde nada.

   Y para quitarle al material la familia y la variante (la presentación ya va
   dentro del nombre):

   ```bash
   npx prisma db execute --file prisma/migracion-sin-familia-variante.sql --schema prisma/schema.prisma
   ```

   Esa copia primero lo que había en la tabla `materiales_familia_variante_respaldo`
   y luego borra las dos columnas. Si algún día hacen falta, se recuperan de ahí.

   Y para agregar la cuenta bancaria de los proveedores:

   ```bash
   npx prisma db execute --file prisma/migracion-cuenta-bancaria.sql --schema prisma/schema.prisma
   ```

   Esa deja la columna vacía en los proveedores que ya estaban registrados: el
   número de cuenta se captura desde **Proveedores → Editar**.

   Ojo: después de cualquier cambio en `schema.prisma` hay que correr
   `npx prisma generate`. `npm run dev` no lo hace solo (solo lo hacen
   `postinstall` y `build`), y si te lo saltas el sistema se queja con
   `Unknown argument` sobre el campo nuevo.

6. Carga los datos de prueba (usuarios, proveedores y materiales de ejemplo):

   ```bash
   npm run prisma:seed
   ```

## 7. Ejecutar el proyecto

```bash
npm run dev
```

Abre http://localhost:3000 en el navegador. Verás la pantalla de inicio de
sesión.

**Cuentas de prueba** (creadas por el seed):

| Cuenta     | Contraseña   | Rol                     |
|------------|--------------|-------------------------|
| `admin`    | `admin123`   | Administrador           |
| `subadmin` | `compras123` | Sub Administrador       |
| `jefe`     | `compras123` | Jefe inmediato          |
| `compras`  | `compras123` | Responsable de solicitar|

Cambia estas contraseñas antes de entregar el sistema a la fundación,
desde la sección **Usuarios** (solo visible para el administrador).

## 8. Estructura del proyecto

```
compras-camo/
├─ prisma/
│  ├─ schema.prisma      → definición de las tablas (usuarios, proveedores,
│  │                        materiales, órdenes, descargos, bitácora)
│  ├─ migracion-roles.sql→ SQL que migró el enum de roles al catálogo actual
│  ├─ migracion-sin-precios.sql → deja de usar precio/total/precioUltimo
│  │                        (las columnas se conservan en la base)
│  ├─ migracion-programa-por-renglon.sql → el programa pasa a ser de cada
│  │                        renglón y agrega los adjuntos por material
│  ├─ migracion-unidad-por-renglon.sql → la unidad pasa a ser de cada
│  ──────────────────────── renglón y normaliza CAJA/CAJAS, BOTE/BOTES
│  ├─ migracion-cuenta-bancaria.sql → agrega la cuenta bancaria del proveedor
│  ├─ migracion-sin-familia-variante.sql → borra familia/variante del material
│  ──────────────────────── (guarda antes una copia en el respaldo)
│  └─ seed.ts            → datos de prueba
├─ src/
│  ├─ lib/
│  │  ├─ prisma.ts       → conexión a la base de datos
│  │  ├─ auth.ts         → configuración del inicio de sesión (NextAuth)
│  │  ├─ permisos.ts     → matriz de permisos por rol (el centro de todo)
│  │  ├─ imagenes.ts     → subida/borrado de fotos de productos (disco local)
│  │  ├─ adjuntos.ts     → subida/borrado de los archivos que adjunta el
│  │  │                    solicitante (foto o PDF) en cada renglón
│  │  ├─ archivos-locales.ts → guardado y borramiento en almacenamiento/
│  │  ├─ programas.ts    → catálogo de programas de CAMO (código → nombre)
│  │  ├─ reportes.ts     → reglas de qué entra al reporte y cómo se agrupa
│  │  ├─ exportar-excel.ts → arma los .xlsx (una o varias hojas, con estilo)
│  │  └─ bitacora.ts     → función para registrar cada movimiento
│  ├─ middleware.ts      → exige sesión para entrar a la aplicación
│  └─ app/
│     ├─ login/          → pantalla de inicio de sesión
│     ├─ api/
│     │  ├─ auth/        → inicio de sesión (NextAuth)
│     │  ├─ sesion/      → estado de la sesión
│     │  └─ archivos/    → sirve fotos y adjuntos desde el disco
│     └─ (app)/          → todo lo que requiere sesión iniciada
│        ├─ actions.ts   → toda la lógica: crear, aprobar, rechazar, recibir…
│        ├─ imagen-material.tsx → miniatura compartida de productos
│        ├─ imagenes-cliente.ts → compresión de fotos en el navegador
│        ├─ page.tsx     → panel principal
│        ├─ proveedores/
│        ├─ materiales/
│        ├─ ordenes/
│        ├─ gestion/     → consolidación de compras (los datos se ven al entrar)
│        ├─ inventario/  → descargo de inventario (salida de bodega)
│        ├─ reportes/    → reportes de gestión y de insumos
│        ├─ bitacora/    → solo administrador
│        └─ usuarios/    → solo administrador
├─ almacenamiento/       → fotos y adjuntos subidos (no va a git)
└─ .env.example
```

## 9. Fotos y adjuntos (archivos en el disco)

Los archivos que sube el sistema **no salen de esta máquina**: se guardan en
la carpeta `almacenamiento/` (ignorada por git) y se sirven con la ruta
`/api/archivos/<carpeta>/<archivo>`:

| Carpeta | Qué guarda |
| --- | --- |
| `almacenamiento/materiales/` | Fotos del catálogo de materiales |
| `almacenamiento/requisiciones/` | Adjuntos (foto o PDF) de cada renglón |

- En **Materiales → + Nuevo material** hay un campo *Imagen del producto*
  con vista previa (también al editar un material, donde se puede
  reemplazar o quitar).
- Las imágenes se reducen automáticamente a 1200 px en el navegador
  antes de subirse, para no pesar de más.
- En **Órdenes**, la foto del producto se muestra en cada renglón al
  momento de pedirlo y en el detalle de la orden creada.
- Cada archivo puede pesar hasta 8 MB; el límite del envío es de 25 MB.

El código que hace esto vive en `src/lib/archivos-locales.ts` (guardar y
borrar), `src/lib/imagenes.ts` y `src/lib/adjuntos.ts` (validación y
nombres), y `src/app/api/archivos/[...ruta]/route.ts` (lectura del disco).

Si vienes de una versión que guardaba los archivos en Supabase Storage,
pasa los que queden al disco con:

```bash
npx tsx prisma/migrar-archivos-a-local.ts
```

Descarga cada archivo, lo deja en `almacenamiento/` y reescribe su URL en la
base. Se puede correr todas las veces que haga falta: lo que ya está migrado
no se toca.

## 10. Ver la base de datos visualmente

Prisma trae su propio panel para ver y editar filas sin escribir SQL:

```bash
npm run prisma:studio
```

## 11. Exportar listados a Excel y a PDF

En **Proveedores** y **Materiales** hay dos botones arriba a la derecha:

- **Exportar a Excel** — baja un `.xlsx` con autofiltro y anchos de columna.
- **Exportar a PDF** — abre el diálogo de impresión del navegador con el
  listado ya maquetado para papel. En *Destino* se elige **Guardar como PDF**.

El PDF respeta los filtros que estén puestos en pantalla (búsqueda y categoría
en Materiales; búsqueda y estado en Proveedores) y lleva arriba el logo, la fecha
y el nombre de quien lo sacó. Al imprimir se ocultan el menú, los botones y la
columna de acciones, y el encabezado de la tabla se repite en cada página.

El botón "Imprimir / Guardar como PDF" de **Reportes** funciona igual.

## 12. Exportar los reportes a Excel

En **Reportes** el botón **Exportar a Excel** baja el reporte que se está
viendo en pantalla, con los mismos filtros puestos (tipo de reporte, período y
requisiciones a incluir). Cada tabla del reporte es una hoja del libro:

| Reporte | Hojas del `.xlsx` |
| --- | --- |
| Gestionado | *Por estado* y *Por proveedor* |
| Insumos comprados | *Por material* y *Por categoría* |

Cada hoja lleva el título de la tabla, el período y la fecha de generación,
autofiltro en el encabezado, anchos de columna y una fila de total al final.

Los números del Excel salen de las mismas funciones que usa la página
(`src/lib/reportes.ts`), así que el archivo y la pantalla nunca se
contradicen.

## 13. Publicar el sistema para que la fundación lo use

Como las fotos y los adjuntos se guardan en el disco de la máquina, el
sistema corre en **una computadora o servidor propio** (no sirve un
alojamiento serverless como Vercel, donde el disco es temporal y los
archivos subidos se perderían):

1. Instala [Node.js](https://nodejs.org) 18+ y
   [PostgreSQL](https://www.postgresql.org/download/) en la máquina que
   va a servir.
2. Copia el código y corre `npm install`.
3. Llena el `.env` de esa máquina: `DATABASE_URL` apuntando a su base
   local, un `NEXTAUTH_SECRET` nuevo y `NEXTAUTH_URL` con la IP o dominio
   de esa máquina (por ejemplo `http://192.168.1.10:3000`).
4. Crea las tablas con `npx prisma migrate deploy`.
5. Pasa los datos con `pg_dump` / `pg_restore` desde la máquina actual
   (sección 15) **y** copia la carpeta `almacenamiento/`, que es donde
   viven las fotos y los adjuntos.
6. Levántalo con `npm run build` y `npm start` (o `npm run dev` para
   probar).

Si la fundación prefiere un servidor en la nube, que sea uno con disco
persistente (un VPS, por ejemplo), aplicando los mismos pasos.

## 14. Servir en la red local (que otros entren desde su PC)

El sistema corre en esta computadora y las demás personas entran con el
navegador desde la suya, **mientras estén en la misma red** (mismo Wi-Fi o
mismo router de la fundación).

1. **La IP de esta PC.** Se ve con `ipconfig` → *IPv4 Address*. Hoy es
   `10.213.2.81`, así que los demás abren:

   ```
   http://10.213.2.81:3000
   ```

2. **`NEXTAUTH_URL` en `.env`** tiene que ser esa misma dirección (ya lo
   está): si no lo es, el inicio de sesión les falla a los demás, porque
   NextAuth los regresa a `localhost`, que en su computadora no es este
   servidor.

3. **Abrir el puerto.** Windows ya tiene la regla de firewall que permite
   Node.js. Si algún día se pierde, con una terminal **como
   administrador**:

   ```bash
   netsh advfirewall firewall add rule name="Compras CAMO" dir=in action=allow protocol=TCP localport=3000
   ```

4. **Arrancar el servidor** con doble clic en **`Iniciar servidor CAMO.bat`**.
   La primera vez compila (tarda unos minutos); después sirve en modo
   producción, que es más rápido y más seguro que `npm run dev`. Se detiene
   con `Ctrl+C` o cerrando la ventana.

5. **Que la PC no se suspenda**: Configuración → Sistema → Alimentación y
   suspensión → *Suspender* → **Nunca** (con batería y con corriente). Si
   se suspende, el sistema deja de responder para todos.

6. **Que la IP no cambie**: en el router, reserva la IP `10.213.2.81` para
   la dirección MAC de esta PC. Si la IP llegara a cambiar, hay que
   actualizar `NEXTAUTH_URL` en `.env`, reiniciar el servidor y avisar la
   dirección nueva.

Notas:

- Si esta computadora se apaga, el sistema queda fuera de servicio: es el
  costo de alojarlo en una PC y no en un servidor dedicado.
- Esta configuración **solo sirve dentro de la red**. Para entrar desde
  fuera (desde casa o con el celular fuera de la oficina) hace falta otra
  cosa: Tailscale, un túnel de Cloudflare o un servidor en la nube —
  pregúntame si lo necesitas.

## 15. Respaldos

Un respaldo completo son **dos cosas**: la base de datos y la carpeta de
archivos.

Base de datos (en esta máquina, usuario `postgres` de PostgreSQL 18):

```bash
pg_dump -U postgres -h localhost compras_camo > respaldo.sql
```

Archivos (fotos de materiales y adjuntos de requisiciones):

```bash
# En Windows, desde PowerShell:
Copy-Item almacenamiento -Recurse -Destination "D:\respaldos\almacenamiento"
```

Guárdalos en un lugar seguro (disco externo o Google Drive de la fundación,
por ejemplo) cada semana. Para recuperar: `psql -U postgres -d compras_camo <
respaldo.sql` y copiar de vuelta la carpeta `almacenamiento/`.

Para un respaldo legible a mano en JSON (sin los archivos):

```bash
npm run prisma:respaldo
```
