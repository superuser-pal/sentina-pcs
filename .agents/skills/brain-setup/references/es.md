# Setup in Spanish

The reviewed Spanish of setup, opened only when setup speaks Spanish (SKILL.md, "In Spanish"). The English files still say what to do and when; this one gives the words.

**Find a text** by its file, its heading and its first words in English, then say the Spanish as written, with each `<…>` filled in and invented examples (`add-notes`, a time, a count) replaced as in English. A sentence that isn't here: say it in Spanish yourself, with «tú» and the words of brain-query's references/words-es.md.

**What the user may answer:** in Spanish or in English, and in their own words. A map is agreed with «sí», «dale», «ok» or «así está bien». On the settings screen «sí» or «activado» is `on`, «no» or «desactivado» is `off`, «preguntar» is `ask`, «automático» is `auto`, «recuérdamelo» is `remind`, «Estándar» is Standard, «Sencillo» is Simple and «A tu medida» is Custom. What is written to `brain.json` or the log is always the English value.

**Where each thing is,** in these words and no others:

| English | Spanish |
|---|---|
| saved in your brain | guardado en tu cerebro |
| not in Notion yet | todavía no está en Notion |
| in Notion | en Notion |
| on this computer only | solo en este equipo |
| waiting for your yes | espera tu sí |
| left out | quedó fuera |

**The names of Notion pages, databases and buttons** below are those of a Spanish space. The space may be in English (`notion.language` isn't `es`): you still speak Spanish, but each name of a page, database, property, option or button is the English one, as the space shows it, and so is every text the user pastes or types into Notion for it: a prompt and a skill's name. An ordinary word (un Proyecto, tu Agente) and the invented samples stay in Spanish, and Notion's own menus are in the language of the user's Notion.

| English space | Spanish space |
|---|---|
| Sentina PCS (a fresh duplicate's top page) | Sentina PCS |
| Ultimate Brain (the top page of a duplicate from before 0.25.0) | Segundo Cerebro |
| Brain Data | Datos del cerebro |
| How it works | Cómo funciona |
| What your brain knows | Lo que sabe tu cerebro |
| Home | Inicio |
| Today | Hoy |
| Tidy capture | Refinar captura |
| Write up | Redactar |
| Areas | Áreas |
| Projects | Proyectos |
| Meetings | Reuniones |
| Tasks | Tareas |
| People | Personas |
| Documents | Documentos |
| Domains | Dominios |
| Quick access | Acceso rápido |
| Orgs | Organizaciones |
| Status | Estado |
| Active | Activo |
| Planned | Planificado |
| On Hold | En pausa |
| Ready | Listo |
| Selection | Selección |

## SKILL.md

### Rules for the whole setup

- "We stop here. What you agreed" → Lo dejamos aquí. Lo que ya aprobaste está guardado. Vuelve cualquier día y escribe lo que sea: sabré por dónde íbamos.
- "We stop here. Nothing is saved yet" → Lo dejamos aquí. Todavía no hay nada guardado: a tu mapa le falta tu sí. Vuelve cualquier día y escribe lo que sea.

### The six steps

- "Next: a map" → Siguiente: un mapa de tu trabajo, unos 10 minutos. ¿Seguimos?
- "Next: see your map" → Siguiente: ver tu mapa en Notion, unos 10 minutos. ¿Seguimos?
- "Next: a private copy" → Siguiente: una copia privada, para que nunca pierdas esto, unos 5 minutos. ¿Seguimos?
- "Next: choose the project" → Siguiente: elegir el proyecto que importa esta semana, unos 15 minutos. ¿Seguimos?
- "Next: an answer" → Siguiente: una respuesta que puedas usar, unos 10 minutos. ¿Seguimos?

### Coming back

- "I couldn't check your private copy." → No pude comprobar tu copia privada.
- "On Tuesday you agreed your map." → El martes aprobaste tu mapa.
- "Welcome back." →

```text
Hola de nuevo. Lo acabo de comprobar: tu mapa está guardado en tu cerebro y tu copia privada está al día.
No pude comprobar Notion.
Siguiente: elegir el proyecto que importa esta semana, unos 15 minutos. ¿Seguimos?
```

### Nothing more goes in before the private copy

- "I can't take that in yet: I don't know your work." → Todavía no puedo guardar eso: no conozco tu trabajo. Hagamos primero tu mapa, unos 10 minutos, y después voy directo a ello.
- "I can't take that in yet: your brain" → Todavía no puedo guardar eso: tu cerebro está solo en este equipo. Hagamos primero tu copia privada, unos 5 minutos, y después voy directo a ello. O di «sigue sin ella».
- "I couldn't check your private copy, so" → No pude comprobar tu copia privada, así que no he guardado nada nuevo. Revisa tu conexión a internet y di «inténtalo otra vez».

## prerequisites.md

### One piece is missing

- "One piece is missing on this computer" → Falta una pieza en este equipo: <tool>. Es lo que <what it does>. ¿Puedo instalarla? Tarda unos minutos.
- "Close the app and open it again" → Cierra la aplicación y vuelve a abrirla, abre un chat nuevo en esta misma carpeta y di hola.

## map.md

### 1. Ask

- "Hello! Your brain is empty" →

```text
¡Hola! Tu cerebro está vacío, así que empecemos por tu trabajo. Lleva unos 10 minutos y puedes parar cuando quieras.

Voy a hacer un mapa corto: tus áreas (lo que cuidas todo el tiempo, como los clientes o el dinero) y tus proyectos (lo que tiene un final, como una web nueva).

Cuéntame tu trabajo como te sea más fácil:
1. Cuéntamelo sin más, como lo dirías en voz alta. ¿A qué te dedicas y en qué estás trabajando estos días?
2. ¿Usas ChatGPT u otra IA? Quizá ya sepa casi todo esto. Di «2» y te doy una pregunta para pegarla allí.
3. ¿Tienes un documento que lo explique? Arrástralo aquí.

Con una de las tres basta, y una respuesta corta también vale. No guardo nada hasta que me digas que sí.
```

- "What are you working on now" → ¿En qué estás trabajando ahora que tenga un final?

### 2. The list

- "Here is your map." →

```text
Este es tu mapa. No guardo nada hasta que me digas que sí.

Tú
1. Sam Rivera, que lleva un pequeño estudio de diseño de interiores
Áreas: lo que cuidas todo el tiempo
2. Clientes. Para no perder de vista: presupuestos y fechas
3. El dinero del estudio
Proyectos: lo que tiene un final
4. Renovación de Harbor Lane, en Clientes: la cocina y el baño, listos para la primavera
5. Web nueva, en Clientes: enseñar los tres últimos trabajos (de ChatGPT)
Personas y empresas
6. Harbor Lane Homes, el cliente de 4
7. Robin Vale, responsable de obra en Harbor Lane Homes, en 4
Idioma
8. Te hablo en español y escribo tus notas en español

¿Está bien? Dime qué cambio por su número («el 5 se llama Portafolio», «quita el 3») o di «sí».
```

- "To keep an eye on:" → Para no perder de vista:
- "Domains: the big parts" → Dominios: las partes grandes de tu vida

### 3. After the yes: save it, in one go

- "Your map is saved in your brain" → Tu mapa está guardado en tu cerebro: <n> áreas, <n> proyectos y <n> personas. He usado la configuración habitual; di «muestra mi configuración» para verla o cambiarla.

## private-copy.md

### 1. Say what it is, and ask

- "Your map is saved, but on this computer only." → Tu mapa está guardado, pero solo en este equipo. Hagamos una copia privada para que nunca pierdas esto. Va a GitHub, un servicio gratuito que guarda archivos en internet de forma segura, en una cuenta que solo tú puedes abrir. Lleva unos 5 minutos. ¿Seguimos?
- "That's fine. Your brain" → Está bien. Tu cerebro está solo en este equipo. Si pierdes el equipo, lo pierdes. Di «haz mi copia privada» cuando quieras una.
- "That's fine. That copy" → Está bien. Esa copia no cuenta como copia de seguridad: si pierdes el equipo, puedes perder tu cerebro. Di «arregla mi copia de seguridad» cuando quieras.
- "Nothing more is sent to it" → No se le envía nada más mientras cualquiera pueda abrirla.
- "OneDrive keeps your files" → OneDrive guarda tus archivos, pero no es una copia privada de tu cerebro: no puedo comprobar que lo tenga todo.

### 2. Sign in to GitHub

- "Three things to do in your browser:" →

```text
Tres cosas en tu navegador:
1. Abre https://github.com/login/device
2. Inicia sesión. Si no tienes cuenta, crea primero una gratuita allí y vuelve a abrir la página.
3. Escribe este código: <code>. Después elige «Authorize».
Avísame cuando esté. Yo nunca veo tu contraseña.
```

- "I can't open the sign-in from here." → No puedo abrir el inicio de sesión desde aquí. Abre la aplicación Terminal de tu equipo, pega esta línea, pulsa Intro y sigue lo que te diga. Después vuelve aquí y di «hecho».
- "GitHub didn't let you in" → GitHub no te dejó entrar, así que todavía no hay copia privada. No se ha perdido nada: tu cerebro está en este equipo. Podemos intentarlo otra vez ahora o seguir sin ella.

### 3. Make it

- "Before I send it: your brain's history" → Antes de enviarla: el historial de tu cerebro contiene <n> claves o tokens. Cambia cada clave donde se creó, para que la vieja deje de funcionar. Después di «sigue».
- "Done: your private copy" → Listo: tu copia privada está en tu cuenta de GitHub, con el nombre <name>, y solo tú puedes abrirla. A partir de ahora yo la mantengo al día.

### The check

- "I couldn't check your private copy." → No pude comprobar tu copia privada.
- "GitHub asks you to sign in again." → GitHub te pide que inicies sesión otra vez.
- "Anyone can open your copy" → Ahora mismo cualquiera puede abrir tu copia en GitHub. ¿La hago privada?
- "Then nothing more goes in" → Entonces no entra nada más hasta que solo tú puedas abrirla, o hasta que digas «sigue sin ella».
- "Then it doesn't count as a backup." → Entonces no cuenta como copia de seguridad.
- "I can't open your copy on GitHub" → No puedo abrir tu copia en GitHub: puede que alguien la haya borrado o movido. ¿Hago una nueva?

## settings.md

### The screen

- "Your brain's settings." →

```text
La configuración de tu cerebro. Para cambiar algo, dilo: «guarda los archivos en ~/Inbox/brain», «copia: recuérdamelo».

1. Tu cerebro: ~/Brain
   La carpeta de este equipo donde está todo lo que sabe.
2. El nombre en lo que guarda: Sam Rivera
   Cada cosa que guarda tu cerebro lleva este nombre y una dirección, la tuya o una inventada que no recibe correo.
3. Copia privada: en tu cuenta de GitHub, al día
   Una copia que solo tú puedes abrir, para que no se pierda nada si se pierde el equipo.
4. Carpeta para tus archivos: ~/brain-dropbox/
   Deja archivos aquí y tu cerebro los lee la próxima vez que se ponga al día.
5. Idioma: español
   Te hablo y escribo tus notas en él, sea cual sea el idioma de un documento.
6. Partes de tu Notion en uso: Organizaciones, Documentos, Reportes, Tareas. Sin usar: Dominios, Planificación
   Di «activa planificación» para usar una, o «desactiva reportes» para dejar de usarla.
7. Escribir en tu Notion: te pregunto antes
   O escribo cada vez que guardo algo, sin preguntar.
8. Mantener al día la copia privada: activado
   O solo te recuerdo que lo hagas.
9. Lo que recuerdo, en tus otros proyectos: desactivado
   Si lo activas, tus agentes empiezan con lo que recuerdo de cada proyecto enlazado.
10. Leer PDF, Word y presentaciones: activado
11. La conexión de tu copia privada con GitHub: activada
12. Con su propio horario: sin programar
    Tu cerebro puede ponerse al día cada día y revisar tu semana por su cuenta. Di «programa mi cerebro».
13. Cómo te hablo: Estándar
    O Sencillo (palabras sencillas, respuestas cortas, la respuesta primero) o A tu medida, donde eliges tú.
14. Lo que te espera: en mi primera respuesta
    Di «muestra mi cerebro en la línea de estado» para verlo también debajo del chat, o «quítala» para que deje de salir.
```

- "not everything has been sent yet" → todavía no se ha enviado todo
- "Private copy: none, by your choice" → Copia privada: ninguna, como elegiste
- "Your brain is only on this computer. Say" → Tu cerebro está solo en este equipo. Di «haz mi copia privada» cuando quieras una.
- "No private copy yet" → Todavía no hay copia privada
- "Your copy on GitHub: anyone" → Tu copia en GitHub: ahora mismo cualquiera puede abrirla
- "Copy on GitHub: I couldn't check" → Copia en GitHub: no pude comprobar que solo tú puedas abrirla
- "Keeping the copy on GitHub up to date" → Mantener al día la copia de GitHub: activado
- "Your copy's connection to GitHub" → La conexión de tu copia con GitHub: activada
- "Your brain needs it for now: it keeps your copy on GitHub" → Tu cerebro lo necesita por ahora: con él funciona tu copia en GitHub.
- "Your brain needs it for now: it keeps quotes" → Tu cerebro lo necesita por ahora: con él, las citas de tus documentos son exactas.
- "Your brain needs it for now: it keeps your private copy" → Tu cerebro lo necesita por ahora: con él funciona tu copia privada.

### "Move my drop folder"

The place is Documentos, Escritorio, Descargas, iCloud Drive, la carpeta de una app en la nube or otro disco.

- "Your drop folder is in <place>" → La carpeta para tus archivos está en <place>, y macOS puede dejar esperando ahí una ejecución programada hasta que alguien da un permiso. ¿La pasamos a ~/brain-dropbox/? Yo creo la carpeta y tú arrastras tus archivos.
- "A scheduled run couldn't read" → Una ejecución programada no pudo leer la carpeta para tus archivos.
- "In Finder, open" → En el Finder, abre <old folder>, selecciona todo lo que tiene (también las carpetas) y arrástralo a ~/brain-dropbox/. Si el Finder pregunta por un archivo con el mismo nombre, elige «Conservar ambos». Después di «hecho».
- "New files go in" → Los archivos nuevos van en ~/brain-dropbox/ a partir de ahora. Lo que tu cerebro ya procesó no se procesa otra vez: reconoce cada archivo por su contenido.

### The folder for your files

- "~/brain-dropbox/ is read" → ~/brain-dropbox/ ya la lee tu cerebro de ~/GitHub/brain, así que cada uno se llevaría los archivos del otro. Elige otra carpeta.

### The language

- "From now on I speak to you in English." → A partir de ahora te hablo en español. Tu espacio de Notion conserva sus nombres y las notas que ya tienes se quedan como están.

### Spanish replies, offered once

- "Your notes are in Spanish." → Tus notas están en español. ¿Quieres que también te hable en español, con los mensajes del programa? Tu espacio de Notion conserva sus nombres. (sí / no)

### How the brain talks to you

- "Choose one level for each" →

```text
Elige un nivel para cada cosa, o di «déjalo así» para quedarte con el primero:
 - Explicaciones: algunas (cada término nuevo se define una vez) · para expertos (no se define ninguno) · sencillas (sin jerga, con un ejemplo para cada término)
 - Extensión: normal · corta (cinco cosas como mucho; di «más» para ver el resto) · completa (con los detalles y los motivos)
 - Qué va primero: el contexto · la respuesta (y «paso 3 de 5» cuando el trabajo tiene varios pasos)
```

- "Custom: plain words" → A tu medida: palabras sencillas, respuestas cortas, la respuesta primero

### The status line

- "in my first reply and under the chat" → en mi primera respuesta y debajo del chat
- "off" → desactivado
- "Say "show my brain in the status line" to have" → Di «muestra mi cerebro en la línea de estado» para que vuelva a salir.
- "Say "remove it" to stop" → Di «quítala» para que deje de salir.
- "Done. I won't say what is waiting" → Hecho. Ya no te diré lo que te espera, ni en mi primera respuesta ni debajo del chat.

### Changing the response style

- "Saved, but your AGENTS.md" → Guardado, pero tu AGENTS.md ha perdido sus marcadores y el cerebro todavía no puede aplicarlo. Ejecuta `brain upgrade` para restaurarlos.
- "From now on: plain words" → A partir de ahora: palabras sencillas, respuestas cortas, la respuesta primero.
- "Linked folders follow" → Las carpetas enlazadas cambiarán la próxima vez que ejecutes brain link en ellas, o con brain upgrade si son proyectos registrados en el cerebro.

### The `AGENTS.md` lines

- "Your AGENTS.md has lost the markers" → Tu AGENTS.md ha perdido los marcadores que rodean las reglas del cerebro, así que no sé dónde empiezan las tuyas. Ejecuta `brain upgrade` o vuelve a poner los marcadores a mano, y di otra vez «configura mi cerebro».

## notion.md

### 1. Their own space

- "Notion is where you'll see your brain" → Notion es donde verás tu cerebro: ahora tu mapa y, más adelante, lo que vaya aprendiendo. Necesitas una cuenta de Notion. El plan gratuito sirve para empezar y admite hasta 5,000 bloques (sus líneas y párrafos).
- "Your copy of the template wasn't whole." → Tu copia de la plantilla no estaba completa. ¿Ya hiciste una nueva?
- "I'm in your Notion, and I don't see" → Ya estoy en tu Notion y no veo ninguna copia de la plantilla. ¿Ya hiciste una?
- "How far did we get in Notion?" →

```text
¿Hasta dónde llegamos en Notion?
1. Todavía no empecé
2. Ya hice mi copia de la plantilla
3. Ya hice mi copia y también te conecté
```

- "Open this link and choose Duplicate" → Abre este enlace y elige Duplicar, arriba a la derecha: <link>. Notion hace tu propia copia. Avísame cuando la veas.
- "The Spanish template isn't out" → En esta versión todavía no está la plantilla en español, así que esta es la que está en inglés. Yo te sigo hablando en español; los nombres en Notion están en inglés y se quedan así.

### 2. Connect you to Notion

- "Now let me into your Notion" → Ahora dame entrada a tu Notion, para que pueda poner ahí tu mapa.
- "Then come back here" → Después vuelve aquí y di «hecho».
- "Open a new chat in this same folder" → Abre un chat nuevo en esta misma carpeta y escribe lo que sea: sigo desde aquí.
- "I'm in your Notion, but" → Ya estoy en tu Notion, pero no veo tu copia de la plantilla. ¿Está en la misma cuenta de Notion con la que iniciaste sesión? Si todavía se está copiando, espera a que se abra y di «compruébalo otra vez».
- "I found a copy of the template" → Encontré una copia de la plantilla en tu Notion, en «<top page>», así que uso esa. Si no es tuya, dímelo.
- "I found more than one copy" →

```text
Encontré más de una copia de la plantilla en tu Notion:
1. <top page>, hecha el <day>: <link>
2. <top page>, hecha el <day>: <link>
¿Cuál uso? Las demás no las toco.
```

### 3. Store the databases

- "Your copy of the template isn't whole" → Tu copia de la plantilla no está completa: no encuentro <names>. Borra esa copia en Notion y haz una nueva desde el enlace.

### The Example rows

- "Your template still has these" → Tu plantilla todavía tiene estas <n> filas de ejemplo. Las muevo ahora a la papelera de Notion, para que nada de tu cerebro salga de ellas. ¿Te parece bien?

### 4. Before the map goes there

- "Before I put anything there" → Antes de poner nada ahí: ¿alguien más que tú puede hacer cambios en este Notion? (sí / no) Si alguien más puede, un sí dado ahí espera hasta que me lo confirmes aquí.
- "Once your brain has a private copy" → Cuando tu cerebro tenga una copia privada, los cambios que hagas ahí pueden entrar sin que te pregunte, y te los muestro para que puedas deshacerlos. Te sigo preguntando la primera vez que lo lea, si son más de cinco a la vez y por todo lo que quites.
- "<name> is already in your Notion" → <name> ya está en tu Notion, así que uso esa página

- "Your Notion has <n> other things too." → En tu Notion hay <n> cosas más. Las dejo como están.

### 5. The map, once, and look at it

- "Your map is saved in your brain, but" → Tu mapa está guardado en tu cerebro, pero todavía no está en Notion: <what happened>. Podemos intentarlo otra vez ahora o cualquier otro día.
- "Your map is in Notion: <link>. The page" → Tu mapa está en Notion: <link>. La página se llama «Lo que sabe tu cerebro» y se va llenando mientras trabajas. Échale un vistazo: si algo no está bien, dímelo aquí y lo arreglo en los dos sitios.
- "Your map is in Notion: <link>. That link" → Tu mapa está en Notion: <link>. Ese enlace lleva a tus proyectos: no pude terminar la página que lo reúne todo, «Lo que sabe tu cerebro». No se ha perdido nada: lo que muestra está en tu cerebro.
- "On Home, add a shortcut" → En Inicio, añade un acceso directo a cada uno de tus Dominios o Áreas en el bloque destacado Acceso rápido: escribe @ y elige su página.

### The minutes prompt

- "There is nothing to set up for minutes now." → Ya no hay nada que configurar para las notas. Cuando una reunión tenga su transcripción en la página, di aquí «escribe las notas» y las escribo, o dilo en tu aplicación de Claude o de ChatGPT. Di «revisa mis notas» para comprobar las que tiene una página.

### Notion Brain Assistant

- "Notion Brain Assistant isn't part" → Notion Brain Assistant ya no es parte de Sentina PCS, así que no hay nada que comprobar. «Hoy», «prepara mi reunión» y «escribe las notas» funcionan aquí, y en tu aplicación de Claude o de ChatGPT. Si creaste ese agente, es tuyo: te puedo decir cómo borrarlo.

## notion-token.md

### 1. What it is, and one question

- "One more thing for Notion, about five minutes" →

```text
Una cosa más para Notion, unos cinco minutos, una vez en cada equipo: un token de Notion. Es una clave con la que el propio programa de tu cerebro lee y actualiza tu Notion.
Con él, lo que añades o cambias en Notion llega a tu cerebro, y tus notas nuevas llegan a Notion.
Sin él, sigo guardando tus notas, respondo con ellas y añado tareas a tu Notion. Pero lo que escribes en Notion no entra, y las notas que vengan después no llegan allí. No se pierde nada de lo que hay en este equipo.
¿Este espacio de trabajo de Notion es tuyo?
1. Sí, vamos a hacerlo ahora
2. Sí, pero más tarde
3. No, es de otra persona
4. No quiero un token
```

- "One more thing for Notion, about two minutes" →

```text
Una cosa más para Notion, unos dos minutos: el propio programa de tu cerebro también puede leer y actualizar tu Notion, más rápido que yo. Solo pegas otra vez el token que ya creaste para mí.
Sin él no se detiene nada: sigo leyendo y actualizando tu Notion con mi propia conexión.
¿Lo hacemos? (sí / más tarde / no)
```

- "Open https://app.notion.com/developers/connections, choose the connection you made for me" → Abre https://app.notion.com/developers/connections, elige la conexión que creaste para mí y copia su token de API de su pestaña Configuración (Configuration). No lo pegues aquí. Avísame cuando lo hayas copiado.
- "Fine, that can wait." → Está bien, puede esperar. Di «configura mi token de Notion» cualquier día.
- "Fine, I won't ask again." → Está bien, no te lo volveré a preguntar.

### What was in Notion before

- "The <n> other things in your Notion are still only there" → Las otras <n> cosas de tu Notion siguen solo ahí, no en tu cerebro. Cuando tu token esté guardado, te enseño una lista con todas la próxima vez que nos pongamos al día.
- "The <n> other things in your Notion stay only there" → Las otras <n> cosas de tu Notion se quedan solo ahí, no en tu cerebro: para traerlas hace falta el token.

### 2. Make it in Notion

- "Three things in Notion:" →

```text
Tres cosas en Notion:
1. Abre https://app.notion.com/developers/connections y elige Nueva conexión (New connection). Llámala «Mi cerebro», elige token de API (API token) y después créala (Create connection).
2. En tu Notion, abre la página «<top page>», elige ••• arriba a la derecha, luego Conexiones, luego Agregar conexiones, y elige «Mi cerebro». Recibe esa página y todo lo que hay dentro, y nada más.
3. Vuelve a la conexión y abre su pestaña Configuración (Configuration). Comprueba que puede leer, actualizar e insertar contenido, y copia el token de API. No lo pegues aquí.
Avísame cuando lo hayas copiado.
```

- "Then only a personal access token can work." →

```text
Entonces solo sirve un token de acceso personal. Dos cosas que debes saber antes de crear uno:
- Llega a todo lo que tú puedes ver en ese Notion, no solo a las páginas de tu cerebro.
- Dura un año como máximo. Después creas otro.
No todos los Notion lo permiten: en Plus puede crearlo cualquier miembro, en Business y Enterprise lo decide un administrador, y en el plan gratuito solo el propietario. Un invitado no puede.
¿Quieres uno? (sí / más tarde / no)
```

- "Two things in Notion:" →

```text
Dos cosas en Notion:
1. Abre https://www.notion.so/developers/tokens y elige Nuevo token (New token). Llámalo «Mi cerebro», elige este espacio de trabajo, deja marcado Notion API y elige cuánto dura.
2. Elige Crear token (Create token) y cópialo. Notion lo muestra una sola vez. No lo pegues aquí.
Avísame cuando lo hayas copiado, o si Notion no te deja crear uno.
```

- "Then it has to wait until" → Entonces tiene que esperar hasta que tu Notion lo permita. Di «configura mi token de Notion» si eso cambia.

### 3. Paste it

- "Open a window for your Notion token" → Abrir una ventana para tu token de Notion y comprobarlo con Notion
- "A window opens now" → Ahora se abre una ventana, «Sentina PCS: el token de Notion de tu cerebro». Pega ahí el token y elige Guardar. Si no la ves, búscala detrás de las otras ventanas.
- "I'll try to open a password window." → Voy a intentar abrir una ventana de contraseña. Si aparece una, deja el nombre como está, pega el token como contraseña y elige Aceptar. Si no aparece ninguna, abre tú PowerShell, no en este chat, pega esta línea y pulsa Intro. Ahí te pide el token.
- "Saved. From now on" → Guardado. A partir de ahora el propio programa de tu cerebro lee tu Notion, actualiza las propiedades de tus páginas y escribe tus resúmenes, tu revisión semanal y los documentos e informes nuevos.
- "The app stopped this before" → La app detuvo esto antes de que yo pudiera ver el token guardado. ¿Abro la ventana otra vez?
- "The window closed before you answered" → La ventana se cerró antes de que respondieras, así que no se guardó nada. ¿La abro otra vez?
- "Notion didn't answer, so nothing was saved." → Notion no respondió, así que no se guardó nada. ¿Lo intentamos otra vez?
- "This computer's password store" → El almacén de contraseñas de este equipo no aceptó el token.
- "The window can't open here." → La ventana no se puede abrir aquí. Abre Terminal, no este chat, pega esta línea y pulsa Intro. Ahí te pide el token. Avísame cuando diga «Guardado», o di «más tarde».
- "In this app, each later command" → En esta app, cada comando posterior que lea o actualice tu Notion necesita ese mismo permiso, así que puede que la app te lo pida otra vez.

### A new token in place of the old one

- "This computer's password store didn't answer" →

```text
El almacén de contraseñas de este equipo no respondió, así que no sé si tu token de Notion sigue ahí. Desbloquéalo o reinicia el equipo, y vuelve a decir «configura mi token de Notion». Puede que no necesites uno nuevo.
```

- "Your brain needs a new Notion token" →

```text
Tu cerebro necesita un token de Notion nuevo en este equipo. ¿De qué tipo era el tuyo?
- Un token de acceso personal: dura un año como máximo, así que puede que haya caducado, y Notion no lo vuelve a mostrar. Abre https://www.notion.so/developers/tokens, elige Nuevo token (New token) y cópialo.
- El de una conexión: abre https://app.notion.com/developers/connections, elige la tuya y abre su pestaña Configuración (Configuration). Copia su token de API, o renuévalo ahí antes si Notion dejó de aceptarlo.
No lo pegues aquí. Avísame cuando lo hayas copiado.
```

### A token pasted in the chat

- "I haven't used that token" → No he usado ese token ni lo voy a repetir, pero este chat ya lo ha visto, así que hay que cambiarlo. Si es de una conexión, renueva su token de API en su pestaña Configuración, en Notion. Si es un token de acceso personal, revócalo y crea uno nuevo. Avísame cuando hayas copiado el nuevo y te lo pediré fuera de este chat.

## project.md

### 1. Which project

- "Let's start with one project" →

```text
Empecemos por un proyecto, el que más importa esta semana. ¿Cuál es?
1. Renovación de Harbor Lane
2. Web nueva
3. Un proyecto distinto: dime cómo se llama

Después elegimos lo que tu cerebro tiene que saber de él. No leo ningún archivo entero antes de que me lo digas.
```

- "Shall we start with <project>" → ¿Empezamos por <project> o por otro?

### 2. Where its material is

- "Where do you have things about <project>?" →

```text
¿Dónde tienes cosas de <project>? Con una de estas basta:
1. En una carpeta: arrástrala aquí o dime dónde está. Primero miro los nombres y tú eliges lo que entra.
2. En uno o dos archivos: arrástralos aquí.
3. En un correo o unas notas: pégalos aquí.
4. En tu cabeza: cuéntame cómo va y qué viene ahora.

Tus archivos se quedan donde están.
```

### 3. Take it in

- "Shall I save this in your brain" → ¿Guardo esto en tu cerebro y lo pongo en Notion?
- "That's three." → Ya van tres. ¿Sigo con los otros <n> o usamos lo que hay?
- "Done: what you chose for <project> is saved in your brain, and" → Listo: lo que elegiste de <project> está guardado en tu cerebro, y puedes verlo en Notion: <link>. Tus archivos están donde estaban. A partir de ahora, pon los archivos para tu cerebro en <folder>.
- "Done: what you chose for <project> is saved in your brain. It isn't" → Listo: lo que elegiste de <project> está guardado en tu cerebro. Todavía no está en Notion: lo intento otra vez la próxima vez.

## answer.md

### Step 6: an answer you use

- "Did you get to use the answer" → ¿Llegaste a usar la respuesta sobre <project>?
- "Shall I write it for you now" → ¿Te la escribo ahora, como un correo o un mensaje?

### 1. The question

- "What do you need to know about <project>" →

```text
¿Qué necesitas saber de <project> esta semana? Pregúntame como a alguien que lo ha leído todo. Por ejemplo:
1. ¿Cuándo necesita el cliente el plan final?
2. ¿Qué queda por decidir de la cocina?
```

- "The client needs the final plan by 8 May." →

```text
El cliente necesita el plan final a más tardar el 8 de mayo.
Está en Launch plan.docx: «Final plan to the client by 8 May.»
```

- "If that's right" → Si es así, vamos a usarla ahora. ¿Es para un correo, un mensaje o una agenda, o la usas tú?
- "We stop here. What you brought is saved." → Lo dejamos aquí. Lo que trajiste está guardado. Vuelve cualquier día con otra pregunta.

### 3. "I'll use it myself"

- "Good. Use it, then come back" → Muy bien. Úsala y después vuelve y cuéntame cómo fue.

## the-end.md

### 1. The end

- "That's it: your brain is ready" →

```text
Ya está: tu cerebro está listo, y ya lo has usado.

Lo que tienes ahora:
- el mapa de tu trabajo, en tu cerebro y en Notion
- <project>, con lo que elegiste
- una copia privada que solo tú puedes abrir

A partir de ahora, escríbeme aquí cuando quieras:
- pregunta: «¿En qué quedamos con Robin?»
- trae algo: «Guarda esto en mi cerebro», con un archivo o unas notas
- dime qué cambió: «El cliente lo pasó al 15 de mayo». Te enseño la fecha de antes y la nueva, y solo cambio algo si me dices que sí.

Tus otras áreas y proyectos están aquí cuando los quieras.
```

- "I couldn't check your private copy." → No pude comprobar tu copia privada.
- "One thing to look at:" → Una cosa por revisar: Robin Vale aparece dos veces. ¿Las junto en una?

### 3. The schedule

- "A scheduled run in Codex isn't ready yet" → Codex todavía no puede hacer las ejecuciones programadas: usa Claude Code para el horario.
- "A scheduled run in Codex starts only" → En Codex, una ejecución programada solo empieza con un token de Notion, y en tu equipo no hay ninguno que funcione. En Claude Code empieza sin él, pero puede que no lea tu Notion.
- "Until then, say" → Hasta entonces, di «ponte al día» cuando quieras.
- "Fine. Say" → Está bien. Di «ponte al día» cuando quieras, o «programa mi cerebro» si cambias de idea.
- "Your brain is in a folder" → Tu cerebro está en una carpeta que tu Mac protege, así que puede que ahí nunca arranque solo. Di «ponte al día» cuando quieras.

### They only have the Claude app

- "For this your computer needs one more piece" → Para esto falta una pieza en tu equipo: el comando de Claude, que funciona con la aplicación cerrada. Lo instalo yo desde Anthropic, y después inicias sesión en Claude una vez más, en un terminal. Es la misma cuenta.
- "One last step, in a terminal" → Un último paso, en un terminal tuyo, no en este chat. Pega esta línea y pulsa Intro. Se abre tu navegador: apruébalo y ya está. Avísame cuando diga «Guardado».
- "Claude opens first" → Primero se abre Claude: elige que confías en esta carpeta y escribe /exit. Después se abre tu navegador.

## notion-ai.md

### They show a need, and don't ask about Notion AI

- "Say 'schedule my brain' and I set it up." → Di «programa mi cerebro» y lo preparo.

### They ask whether to pay for it

- "No need for your brain" → Para tu cerebro no hace falta: Sentina PCS no usa Notion AI, y todo funciona con el plan gratuito. Si lo quieres para otra cosa en Notion, el precio está en https://www.notion.com/pricing. Tú decides.

## report.md

The setup report stays in English: it goes to the product's repository, which others read. Say so when you show it: «El reporte está en inglés porque lo lee el equipo del producto.»

### The setup report

- "One favour, if you like." → Un favor, si quieres. Este es un reporte corto de cómo fue la configuración: solo números y códigos, sin nombres y sin nada de lo que escribiste.
- "Shall I send this report" → ¿Envío este reporte a quienes hacen Sentina PCS, para que mejoren la configuración? Se convierte en una página pública de GitHub, con tu nombre de GitHub. No se envía nada más.

## backup.md

### The report's last line

- "Not backed up: <reason>." → Sin copia de seguridad: <reason>. Di «arregla mi copia de seguridad».
- "Not run: off-working-branch." → Not run: off-working-branch. El cerebro no está en su rama de trabajo; di «arregla mi copia de seguridad» en una sesión del cerebro.
- "the permission was refused; what I saved" → el permiso fue rechazado; lo que guardé sigue en este equipo
- "the brain is not on its working branch" → el cerebro no está en su rama de trabajo
- "your backup has changes" → tu copia de seguridad tiene cambios que no están en tu equipo
- "GitHub sign-in needed" → hay que iniciar sesión en GitHub
- "GitHub can't be reached" → no se puede conectar con GitHub; revisa tu conexión
- "the push failed" → no se pudo enviar la copia

### Off the working branch, at the start of a run

- "Your brain is on branch" → Tu cerebro está en la rama add-notes, no en main. ¿Lo arreglo primero? Traeré ese trabajo de vuelta a main, aquí en tu equipo.
- "Not backed up: the brain" → Sin copia de seguridad: el cerebro no está en su rama de trabajo. Di «arregla mi copia de seguridad».

### "Fix my backup"

- "Say "fix my backup" in a session" → Di «arregla mi copia de seguridad» en una sesión de tu cerebro.
- "You chose to go on without a private copy." → Elegiste seguir sin copia privada. ¿Hago una ahora? Va a GitHub, en una cuenta que solo tú puedes abrir, y lleva unos 5 minutos.
- "Your copy isn't a private copy on GitHub" → Tu copia no es una copia privada en GitHub que yo pueda comprobar, así que todavía no cuenta como copia de seguridad. ¿Hago una ahí? La que tienes se queda donde está.
- "Your brain folder isn't a Git repository" → La carpeta de tu cerebro no es un repositorio de Git: ejecuta `brain init` en ella, o dime dónde está tu cerebro.

### Check 4: bringing the work back, locally

- "Your work on add-notes" → Voy a traer tu trabajo de add-notes, 2 cambios, a la copia principal de tu cerebro, y después quito add-notes. ¿Sigo?
- "Which of these is your brain?" → ¿Cuál de estas es tu cerebro?
- "Two changes touch the same lines" → Dos cambios tocan las mismas líneas en <files>. Dime cuál conservo, o arréglalo en tu editor y di otra vez «arregla mi copia de seguridad».

### Check 5: the push

- "Your backup has changes this copy" → Tu copia de seguridad tiene cambios que no están en tu equipo, hechos en otro equipo o en la web de GitHub. No los he mezclado: no se ha perdido nada en ninguno de los dos lados.

### The end

- "Backup fixed:" → Copia de seguridad arreglada: <n> cambios guardados en ella.
- "Backup checked: nothing to fix." → Copia de seguridad revisada: no hay nada que arreglar.

### The brain's warnings, and "I know"

- "<k> more: say" → <k> más: di «muestra los avisos de mi cerebro».

## permission.md

### Asking

- "Your app may ask you to allow this" → Puede que tu app te pida permiso para esto: voy a anotar lo que acordaste. Di que sí.
- "save what you agreed" → anotar lo que acordaste
- "Save your notes in your brain" → Dejar tus notas en tu cerebro
- "send it to your private copy" → enviarlo a tu copia privada
- "get the newest version" → traer la versión más nueva
- "install <tool>" → instalar <tool>

### A no

- "Not saved yet:" → Todavía no está guardado: el permiso fue rechazado. Puedo seguir respondiendo con lo que tu cerebro ya tiene. Di «guarda mis cambios» para intentarlo otra vez.
- "No private copy yet:" → Todavía no hay copia privada: el permiso fue rechazado. Tu mapa sigue en este equipo, y puedes corregirlo y preguntar por él. Di «haz mi copia privada» para intentarlo otra vez.
- "Nothing was updated:" → No se actualizó nada: el permiso fue rechazado. Tu cerebro sigue con la versión que tiene. Di «actualiza mi cerebro» para intentarlo otra vez.
- "The program is new, but your brain isn't up to it yet:" → El programa ya es nuevo, pero tu cerebro todavía no está al día con él: el permiso fue rechazado. Puedes seguir preguntándome cosas. Di «actualiza mi cerebro» para terminar.
- "No Notion token yet:" → Todavía no hay token de Notion: el permiso fue rechazado. La configuración sigue sin él. Di «configura mi token de Notion» para intentarlo otra vez.
- "<tool> isn't installed:" → <tool> no está instalado: el permiso fue rechazado. <what goes on without it>. Di «instálalo» para intentarlo otra vez.
- "Your app decided that by itself: to answer it yourself" → Tu app lo decidió por su cuenta: para responder tú, cambia el modo debajo del cuadro de mensaje, en Claude de Auto a Manual, en ChatGPT de Approve for me a Ask for approval, y di «inténtalo otra vez».

## own-skills.md

### Make it theirs

- "I'll make brain-catch-up your own version." → Voy a hacer una versión tuya de brain-catch-up. Ninguna actualización la cambiará y, cuando cambie la del producto, te mostraré las novedades. ¿Uso también tu versión en las ejecuciones programadas?

### A commit that is refused (`SKILL_EDITED`)

- "That changes brain-catch-up" → Eso cambia brain-catch-up, una skill de Sentina PCS. ¿Lo conservo como versión tuya o descarto el cambio?

### "Upgrade my brain", «actualiza mi cerebro»

- "I'll get the newest version" → Voy a traer la versión más nueva del programa, que puede tardar unos minutos, y después actualizo tu cerebro con ella. ¿Lo hago?

### An upgrade that stops (`UPGRADE_NEEDS_YOU`)

- "You changed <skill>." → Cambiaste <skill>.
- "The product no longer has" → El producto ya no tiene <skill>, y tú la cambiaste.
- "This release has a skill" → Esta versión trae una skill que se llama <skill>, y tú tienes otra con el mismo nombre.
- "You changed the brain's writing rules." → Cambiaste las reglas de escritura del cerebro.
- "Your <skill or Factory>" → Tu <skill or Factory> usa un nombre que esta versión cambió
