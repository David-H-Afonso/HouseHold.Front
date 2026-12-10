# Household

[English](README.md) · [Español](README.es.md) · [API](https://github.com/David-H-Afonso/HouseHold.Api) · [Actions](https://github.com/David-H-Afonso/HouseHold.Front/actions) · [Versiones](https://github.com/David-H-Afonso/HouseHold.Front/releases)

Household es un panel autohospedado para ver qué necesita tu atención hoy y cómo
están tus servicios. Reúne las aplicaciones vinculadas con una sola cuenta de Household.

![Inicio de Household con tareas, novedades y estado de servicios de ejemplo](docs/images/home-demo.webp)

*Inicio mostrado con datos de demostración.*

- **Inicio y Agenda:** revisa las lecturas guardadas, completa tareas y consulta el calendario.
- **Biblioteca:** navega por tus juegos, continúa un título en Jellyfin, consulta estrenos
  en Jellywatch y solicita películas o series en Seerr.
- **Seguimiento:** vigila manga, versiones y precios. Las comprobaciones manuales
  siguen en segundo plano. Previsualiza una copia de Watchboard antes de importarla
  o traslada fuentes y preferencias del widget con JSON.
- **Servicios:** comprueba el estado de las apps y los flujos de GitHub y gestiona las
  cuentas vinculadas. Los temas claro, oscuro y las paletas de Games Database
  funcionan en móvil y escritorio.

## Instalar en el móvil

Abre Household por HTTPS en Chrome y elige **Instalar aplicación**. En **Ajustes → Perfil** también está el botón **Instalar Household**. La aplicación instalada se abre sin la barra de direcciones.

Para tener un icono directo de Noticias, abre `/noticias/` en el navegador y usa **Añadir a inicio**. En Android también puedes mantener pulsado el icono de Household y elegir **Noticias**. Si el navegador no ofrece instalarla por separado, su menú permite guardar la página como acceso directo. Una instalación preexistente creada como acceso web puede requerir quitar ese icono y volver a instalar.

Android y el navegador de instalación deciden cómo abrir los enlaces externos. En Noticias instalada puedes **Copiar enlace para otro navegador** y abrirlo con el que prefieras.

## Ejecutar en local

Instala **Node.js 22.13+**, **npm 10+** y arranca la
[API de Household](https://github.com/David-H-Afonso/HouseHold.Api).

```sh
git clone https://github.com/David-H-Afonso/HouseHold.Front.git Household.Front
cd Household.Front
npm ci --include=optional
npm run dev -- --host localhost
```

Abre **http://localhost:5173** e inicia sesión con la cuenta creada en la API.
El cliente de desarrollo usa `http://localhost:5019`. Para indicar otra API local,
configura `VITE_API_BASE_URL` en `.env.local` y permite el origen del frontend en
`CORS_ALLOWED_ORIGINS` de la API. No pongas credenciales en variables del navegador.

## Compilar y probar

```sh
npm run lint
npm run test -- --run
npm run build
node scripts/versioning/cli.mjs install
```

`npm run build` comprueba TypeScript y genera `dist/`. Para probar el resultado
en local, define `VITE_API_BASE_URL` antes de compilar y ejecuta `npm run preview -- --host localhost`.
Permite `http://localhost:4173` en la API si usas el puerto de vista previa predeterminado.

La imagen Docker sirve la SPA con nginx. Al arrancar, `API_BASE_URL` (o
`VITE_API_BASE_URL` si no está definida) se convierte en la URL de API del navegador.
La ruta predeterminada `/api` mantiene el mismo origen y reenvía hacia `household-api:8080`.
El [ejemplo de Compose](https://github.com/David-H-Afonso/HouseHold.Api/blob/main/docker-compose.example.yml)
define el servicio de API. Para usar el proxy del mismo origen, añade el contenedor
web a esa red de Docker para que pueda resolver `household-api`.

## Versionado y soporte

Usa Household API **2.2.0 o posterior** para los permisos persistentes, las comprobaciones
en segundo plano y la configuración de Komga desde la web. En **Ajustes → Integraciones**
puedes vincular una cuenta, comprobar si su permiso caduca por tiempo o configurar
Komga. Consulta las versiones
compatibles en la [guía de actualización](https://github.com/David-H-Afonso/HouseHold.Api/blob/main/docs/provider-accounts.md).
Si una autorización venció, tendrás que vincular esa cuenta una vez más.

Las [reglas de commits y versiones](scripts/versioning/README.md) calculan una versión
por Conventional Commit y sincronizan el manifiesto npm y el lockfile. Los pushes a
`ci/*` validan el rango y construyen la imagen amd64/arm64 sin publicarla. En `master`,
Actions publica el HEAD verificado como `ghcr.io/david-h-afonso/household-front:<versión>`
y crea la release de GitHub correspondiente. El workflow no despliega en ningún servidor.

Si el frontend no conecta, revisa la URL de la API, el origen permitido y `/health`.
Si la app responde pero falta autorizar la cuenta, ve a Ajustes → Integraciones. Si
`npm ci` indica que faltan paquetes nativos, utiliza el lockfile versionado y
`npm ci --include=optional`. Comunica errores en
[GitHub Issues](https://github.com/David-H-Afonso/HouseHold.Front/issues).

## Licencia

[MIT](LICENSE.md). Las tipografías incluyen sus licencias en [`public/type/`](public/type/).
