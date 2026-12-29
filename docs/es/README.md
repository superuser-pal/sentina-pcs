# Sentina PCS

[English](../../README.md) · **Español**

> **0.25.0 todavía no está publicada,** y esta página la describe. Hasta entonces, lee [la página de la 0.24.0](https://github.com/superuser-pal/ultimate-brain/tree/v0.24.0#readme) (en inglés), la última versión publicada, con su nombre anterior.

Sentina PCS es tu sistema de contexto personal. Lo que sabes queda guardado en tu cerebro.

Preguntas por tu propio trabajo, y la respuesta te dice de dónde sale:

> **Tú:** ¿Cuándo necesita el cliente el plan final?
>
> **Tu cerebro:** El cliente necesita el plan final a más tardar el 8 de mayo.
>
> Está en Plan de lanzamiento.docx: «Plan final al cliente, a más tardar el 8 de mayo.»

Tu cerebro es una carpeta en tu equipo. Sabe lo que tú le cuentas y lo que hay en los archivos que eliges. Hablas con él en la aplicación de Claude o en la de ChatGPT, y lo ves en Notion.

<!-- place: demo -->

## Qué necesitas

- Un Mac con macOS 13.5 o posterior, o un PC con Windows 10 o posterior, con 1.2 GB libres y conexión a internet.
- La aplicación de Claude o la de ChatGPT en ese equipo, con tu sesión iniciada. Con Claude necesitas un plan de pago: el gratuito no incluye Code. El plan gratuito de ChatGPT tiene Codex, como prueba limitada. Sentina PCS es de código abierto.
- Una cuenta de Notion y otra de GitHub. Las dos tienen un plan gratuito ([qué admite el de Notion](../setup.md#the-free-plans-limit), en inglés). Si todavía no las tienes, créalas cuando tu agente te las pida.

<!-- place: free-plan-measure -->

## Empieza aquí

<!-- place: time -->

### 1. Crea una carpeta vacía y ábrela en tu aplicación

Ponle el nombre `Brain` y créala en tu carpeta personal, la que lleva tu nombre:

- **En un Mac:** abre el Finder, elige **Ir** en el menú de arriba, luego **Inicio**, y crea ahí la carpeta.
- **En Windows:** abre el Explorador de archivos, escribe `%USERPROFILE%` en la barra de arriba, pulsa Enter y crea ahí la carpeta.

No la pongas en Documentos, en el Escritorio, en Descargas ni en iCloud Drive ([por qué](../setup.md#why-not-in-documents-or-on-the-desktop), en inglés).

Después abre la carpeta en tu aplicación: en Claude, en **Code**; en ChatGPT, en **Codex**.

<!-- place: folder-mac -->
<!-- place: folder-windows -->

### 2. Pega este texto en el chat

Cópialo entero, pégalo y envíalo. Es el mismo para Mac y para Windows, y todo lo que dice es para tu agente, la IA de ese chat. Cuando la aplicación te pida permiso para sus dos comandos, di que sí.

<!-- place: no-password -->

```text
Prepara mi cerebro en la carpeta que tengo abierta. Haz solo lo que dice este mensaje y no cambies nada más.

Primero dime: «Tu app te pedirá permiso para esto. Di que sí a los dos comandos de tu mensaje.»

Si este equipo es un Mac, ejecuta estos dos comandos, exactamente como están y en este orden:
curl -fsSL -o "${TMPDIR:-/tmp}/install-macos.sh" https://github.com/superuser-pal/ultimate-brain/releases/latest/download/install-macos.sh
/bin/bash "${TMPDIR:-/tmp}/install-macos.sh" --brain "$PWD" --language es

Si tiene Windows, ejecuta en su lugar estos dos en PowerShell:
curl.exe -fsSL -o "$env:TEMP\install-windows.ps1" https://github.com/superuser-pal/ultimate-brain/releases/latest/download/install-windows.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\install-windows.ps1" -Brain "$PWD" -Language es

El primero guarda un script de instalación y el segundo lo ejecuta. El script necesita internet y escribe fuera de esta carpeta, así que, si trabajas en un entorno aislado (sandbox), pide permiso para ejecutar los dos fuera de él. Pone sus herramientas en una carpeta propia, añade una línea para que mis próximos chats las encuentren y crea mi cerebro en esta carpeta.

El segundo descarga unos 250 MB y tarda unos minutos. Ejecútalo en segundo plano, o dale diez minutos, y dime por dónde va. Cuando termine, muéstrame su mensaje tal como está y sigue sus líneas que empiezan con «For the agent».

Si algo lo detiene, no busques otra forma ni pidas un permiso permanente. Dime la línea que corresponda:
- Se cortó a la mitad: «La instalación se detuvo a la mitad. No se perdió nada: sigo desde ahí.» Después ejecuta otra vez el segundo comando.
- Dije que no: «No se instaló nada. Para seguir, pega el texto otra vez y elige permitirlo.»
- Claude lo rechazó por su cuenta: «Claude detuvo la instalación por su cuenta. Cambia el modo de este chat de Auto a Manual y di “intenta otra vez”.»
- Esta app no puede ejecutarlo de ninguna forma: «No pude instalarlo desde aquí.» Después dame los dos comandos para pegarlos en una terminal, con la ruta completa de esta carpeta en lugar de $PWD.
- Una ventana ofrece instalar herramientas para desarrolladores: «Ciérrala: no las necesitas.»
```

[Qué pone en tu equipo](../setup.md#what-the-install-does) y [cómo quitarlo](../setup.md#uninstalling), en inglés. Si se detiene, no se pierde nada: [qué significa cada mensaje](../setup.md#if-the-install-stops), en inglés.

<!-- place: allow-mac -->
<!-- place: allow-windows -->

### 3. Abre un chat nuevo y di hola

Cuando veas «Tu cerebro está listo en este equipo.», abre un chat nuevo en esa misma carpeta y di hola, en español o en inglés. Si antes te pide que cierres la aplicación y vuelvas a abrirla, hazlo.

A partir de ahí, tu agente te lleva paso a paso: un mapa corto de tu trabajo, que después ves en Notion; una copia privada en GitHub; el proyecto que importa esta semana; y una respuesta que usas de verdad. Puedes parar después de cualquier paso y volver otro día. [Los seis pasos](../setup.md#the-six-steps), en inglés.

<!-- place: first-answer -->

## Qué pasa con tus datos

- **Tu cerebro se queda en su carpeta, en tu equipo,** en archivos de texto que cualquier programa puede abrir. Sentina PCS no tiene servidor ni recoge nada.
- **Lo que lee tu agente llega a la empresa que lo hace,** Anthropic si usas Claude u OpenAI si usas ChatGPT, con tu propia cuenta.
- **Notion recibe lo que aceptas publicar:** resúmenes, y algunos documentos enteros.
- **Tu copia privada va a tu propia cuenta de GitHub.** Contiene todo tu cerebro, y tu agente comprueba que solo tú puedes abrirla.

Qué va a cada sitio, con todo detalle: [PRIVACY.md](../../PRIVACY.md), en inglés. Léelo antes de traer material de un cliente.

## Esto es una beta

Eres de las primeras personas que lo usan, así que habrá fallos, y pasos que cambian de una versión a otra.

Cuando algo salga mal, dile a tu agente «reporta este problema». Te muestra un reporte corto, hecho para no llevar nombres ni nada de tus notas. Léelo antes: la comprobación puede pasar por alto una palabra privada. Solo se envía si dices que sí. Se convierte en una página pública de GitHub, con tu nombre de GitHub. Al final de la configuración te ofrece un reporte de cómo fue, con las mismas condiciones. Para cualquier otra cosa, [escríbenos](https://github.com/superuser-pal/ultimate-brain/issues/new/choose). Esa página también es pública, así que no pongas nombres de clientes ni nada de tus notas.

## Para personas técnicas

**Qué hace el texto de arriba.** Descarga un solo script y lo ejecuta: [macos.sh](../../scripts/install/macos.sh) o [windows.ps1](../../scripts/install/windows.ps1), con las versiones y los hashes de [pins.tsv](../../scripts/install/pins.tsv) ya puestos. [Su contrato](../../spec/install.md), en inglés.

**Con npm,** que es también la forma de instalarlo en Linux. Necesitas Node 22.6 o posterior, Git con tu nombre y tu correo puestos, [`gh`, la herramienta de GitHub](https://cli.github.com), [MarkItDown](../setup.md#markitdown-is-missing-markitdown-missing), y Claude Code o Codex:

```sh
npm install -g sentina-pcs
brain init ~/Brain --set-default
cd ~/Brain
claude
```

O `codex` en la última línea. Después di hola.

**Para actualizar,** di «actualiza mi cerebro» o hazlo [a mano](../setup.md#updating-later). También puedes [volver a una versión anterior](../setup.md#going-back-to-an-earlier-version). Las dos explicaciones están en inglés.

**Tu cerebro es Markdown en un repositorio de Git,** y tu agente trabaja en él con el comando `brain`: [todos los comandos](../../spec/cli.md), en inglés.

**No necesitas este repositorio para usar un cerebro.** Si un agente prepara uno, no lo clona ni lo compila, ni ejecuta sus pruebas.

**Un problema de seguridad:** [SECURITY.md](../../SECURITY.md), en inglés.

## Cómo está hecho

| Documento | Qué contiene |
|---|---|
| [docs/setup.md](../setup.md) | Todos los ajustes, qué decir cada día y qué hacer cuando algo falla |
| [docs/chatgpt.md](../chatgpt.md) | Tu cerebro en Notion, desde la aplicación de Claude o la de ChatGPT |
| [docs/meetings-from-other-tools.md](../meetings-from-other-tools.md) | Las reuniones de otra herramienta de notas |
| [docs/vision.md](../vision.md) | Para qué sirve el producto y para quién es |
| [docs/roadmap.md](../roadmap.md) | Qué hace hoy y qué viene después |
| [docs/notion-space-design.md](../notion-space-design.md) | El espacio de Notion: sus bases de datos, vistas y páginas |
| [decisions/](../../decisions/) | Cada decisión, con sus motivos |
| [build/TASKS.md](../../build/TASKS.md) | El plan, tarea por tarea |
| [AGENTS.md](../../AGENTS.md) | Las reglas para un agente que trabaja en este repositorio |
| [CHANGELOG.md](../../CHANGELOG.md) | Qué cambió en cada versión |

Esta página y lo que te dice tu cerebro están en español y en inglés. Los documentos de esta tabla están solo en inglés.

## Créditos

El repositorio de las skills del producto nació de las [skills de Matt Pocock](https://github.com/mattpocock/skills), y cuatro de las skills del cerebro siguen las suyas: [cuáles son](../../skills-provenance/NOTICE.md), en inglés. Todo, igual que este repositorio, tiene licencia MIT: [LICENSE](../../LICENSE).
