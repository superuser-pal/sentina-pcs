# The Spanish Notion template: what the agent changes and what you do by hand

Everything the Spanish template says that [the manifest](../manifest.json) doesn't hold, in Spanish, with who changes it (decision [0181](../../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §3). It is written for template `0036`. The steps around it (the copy, the scan, publishing) are in [TEMPLATE.md](../TEMPLATE.md), "The Spanish template".

- **[Part A](#part-a--what-the-agent-writes):** the agent writes it, in this order, and reads each step back.
- **[Part B](#part-b--what-you-do-in-notion):** you do it in Notion: Notion AI renames the 35 options, then 30 small changes in nine places by hand. Nobody has timed it.
- **[Part C](#part-c--after-your-part-the-agent-checks):** the agent repairs the filters that kept an old option name, and checks both parts.
- **[Part D](#part-d--not-in-the-template):** texts no template holds, so nobody changes them there.
- **[Not known yet](#not-known-yet):** what the first translation, on 2026-12-27, didn't settle.

A name that is in the manifest is its `es` label there. The tests in `tests/notion-es-template.test.ts` hold this file to the manifest, to `src/text/words.ts` and to [brain-assistant.md](brain-assistant.md).

## Who changes what, and why

From Notion's public pages, read on 2026-12-24, when the API's latest version was `2026-12-01`, and corrected by what the first translation did, on 2026-12-26 and 27.

The agent has three ways to write, and each does what the others can't:
- **The Notion MCP server,** with the connection the copy is shared with: pages, databases, properties, formulas, tabs and blocks. It has no tool for views.
- **Notion's own connector in claude.ai:** views and page layouts. It acts as your whole account, so it reaches your real space too, where pages and databases have the same names. Before each write the agent reads the target and checks its ancestors up to the copy's top page. It never searches: it goes down from that page.
- **A direct API call with the connection's token:** the titles of linked databases. You paste the token into the script's hidden prompt; it isn't saved, and the agent never sees it.

| What | Who | Notion says |
|---|---|---|
| A page's title, a template's included | agent | [Update page](https://developers.notion.com/reference/patch-page). Templates "are regular pages" ([Creating pages from templates](https://developers.notion.com/guides/data-apis/creating-pages-from-templates)) |
| A database's name | agent | [Update a database](https://developers.notion.com/reference/update-database) for its title, [Update a data source](https://developers.notion.com/reference/update-a-data-source) for the name a linked view shows |
| A property's name and description | agent | "Set `name` on the existing entry. Its ID stays the same" ([Update data source properties](https://developers.notion.com/reference/update-data-source-properties)) |
| A formula | agent | An `expression` in Notion's syntax ([Property schemas](https://developers.notion.com/reference/property-object)) |
| An option's name | **you**, by asking Notion AI, or the agent where nothing uses the option | Notion AI renamed 34 of 34 in place: each kept its id, colour and group. "The API does not rename existing options; rename them in Notion" ([Update data source properties](https://developers.notion.com/reference/update-data-source-properties)). It can remove one and add another, which gets a new id. In an empty database that loses nothing, unless a view, a button, a template or a default uses the option |
| A view's name, filter, sort and grouping | agent, with Notion's connector | The API documents it too ([Update a view](https://developers.notion.com/reference/update-a-view)). The connector can't write a quick filter with two values, nor a "past 90 days" range ([C2](#c2--the-filters-after-the-options)) |
| A linked database's title | agent, with the token | [Update a database](https://developers.notion.com/reference/update-database), with the linked database's own id. The connector answers that it can't find that id |
| A tab's label | agent | A tab is a paragraph inside a `tab` block, and its text is the label ([Block](https://developers.notion.com/reference/block)) |
| A heading, toggle, callout, to-do or paragraph | agent | [Update a block](https://developers.notion.com/reference/update-a-block). It refuses a link to a page of the space: write a mention of the page instead |
| A button in a database | **you** | Notion AI can't rename it either. "Create Button properties and configure their actions in Notion. The API ignores `button` settings in schema writes" ([Property schemas](https://developers.notion.com/reference/property-object)) |
| A button on a page | **you** | It reads as `unsupported`, which "does not expose block content" ([Block](https://developers.notion.com/reference/block)) |
| The three group names of Tareas · Estado (To-do, In progress, Complete) | **you**, only to look | They are Notion's defaults, and the API reads them in English: look at what the page shows |
| The title of a meeting notes block | **you** | "Cannot be created or updated with the general block endpoints" ([Block](https://developers.notion.com/reference/block)) |
| A page layout's section names | agent, with Notion's connector | No page of the API reference covers layouts. A section has a name you give it ([Layouts](https://www.notion.com/help/layouts)). Pins and order show properties, so they need no Spanish |

A step whose read-back fails stops, and moves to your part.

## Part A · What the agent writes

**Before A1:**
- The author's yes to write in this copy, and only in it. Every page, database and block the agent writes is under the copy's top page; it checks that by id before each write.
- Every database of the copy is empty but two: Espacios, whose seven rows are the Spaces themselves (docs/notion-space-design.md §3.21), and Skills, with its eleven pages, which A14 changes. With a row in another one, or a page of yours in either, stop: A4 would clear its values.
- Save what the copy holds today: each data source, template, view, tab, block and description. The English in the tables below is what the design says: a text that isn't there word for word is shown to the author, never guessed.
- Renaming a heading, and the tool that trashes a block by default: [the agent notes](../migrations/README.md#notes-for-the-agent-every-migration). Send back the style and the links a text had. Notion may turn a plain file name or address into a link: take it out.
- Delete nothing, and never send `erase_content` or `allow_deleting_content`.

### A1 · Pages

| English | Spanish |
|---|---|
| First things first | Primeros pasos |
| Brain Data | Datos del cerebro |
| How it works | Cómo funciona |
| Everyday guide | Guía diaria |
| Tasks | Tareas |
| Meetings | Reuniones |
| Projects | Proyectos |
| Plan | Plan |
| Knowledge | Conocimiento |
| Sort | Por organizar |
| Archive | Archivo |

The top page isn't in the table: its title is the product's name, **Sentina PCS**, in both languages. Until 0.25.0 it was «Segundo Cerebro» (decision 0188 §13). A copy keeps the working name [TEMPLATE.md](../TEMPLATE.md) gives it until the author publishes it.

**Read back:** each page's title, and its parent is the page it had before.

### A2 · Databases

Each of the twelve on Datos del cerebro, and Skills and Espacios outside it, takes its `es` label from the manifest: the database's title and its data source's name, both.

Skills also has a description, the only database that has one:

| English | Spanish |
|---|---|
| Save reusable instructions that agents can apply across your workspace. | Guarda instrucciones reutilizables que los agentes pueden usar en todo tu espacio de trabajo. |

Skills keeps its English name (the author, 2026-12-27), and the ordinary word is «skill» too, feminine: «la skill», «las skills» (decision 0188 §9).

**Read back:** both names of each database; its id and its property ids are the ones saved; the description of Skills.

### A3 · Property names

Every property of the manifest that isn't a button, by its id, one request per database, with `name` alone. The three the manifest gained in 0.24.0:

| English | Spanish |
|---|---|
| Areas · Factories | Fábricas |
| Projects · Factories | Fábricas |
| Orgs · Domains | Dominios |

In Skills the title is Nombre, whatever it was called, and Description is Descripción. Its Created by, Select, Tags and Files stay in English: the product doesn't read them.

**Read back:** each property has its `es` label, and the id and type it had. No English name of the manifest is left, but the buttons'.

### A4 · Options no view, button, template or default uses

One request per property, with the complete list: every option by its id, in today's order, and each option below replaced in its place by the Spanish one, a name with the same colour and no id. An option left out of the list is deleted, so an option this table doesn't name is always sent. Options that are the same in both languages (Software, General, Briefs, Chat) stay.

| Database | Property | English | Spanish |
|---|---|---|---|
| Áreas | Flujo de trabajo | Standard · Connected | Estándar · Conectado |
| Áreas | Nivel de registro | Tasks only · Tasks + final outputs · Full durable record · Custom | Solo tareas · Tareas + resultados finales · Registro completo · Personalizado |
| Áreas | Qué registrar | Plans · Specifications · Decisions · Final deliverables | Planes · Especificaciones · Decisiones · Resultados finales |
| Resultados clave | Tipo | Number · Milestone | Número · Hito |
| Proyectos | Prioridad | High · Medium · Low | Alta · Media · Baja |
| Proyectos | Flujo de trabajo | Standard · Connected | Estándar · Conectado |
| Proyectos | Nivel de registro | Tasks only · Tasks + final outputs · Full durable record · Custom | Solo tareas · Tareas + resultados finales · Registro completo · Personalizado |
| Proyectos | Qué registrar | Plans · Specifications · Decisions · Final deliverables | Planes · Especificaciones · Decisiones · Resultados finales |
| Personas | Ciclo de vida | Draft · Reviewed | Borrador · Revisado |
| Organizaciones | Relación | Prospect · Partner · Supplier · Employer · Other | Prospecto · Socio · Proveedor · Empleador · Otro |
| Documentos | Ciclo de vida | Draft · Reviewed · Disputed | Borrador · Revisado · En duda |
| Documentos | Origen | Kept · Promoted · Workflow · Session | Guardado · Decisión · Flujo de trabajo · Sesión |
| Bandeja de entrada | Tipo | File · Email · Note | Archivo · Correo · Nota |
| Tareas | Tipo | Question · Risk | Pregunta · Riesgo |
| Reuniones | Estado del cerebro | Skipped | Omitido |
| Fábricas | Flujo de trabajo | Standard · Connected | Estándar · Conectado |
| Espacios | Sección | Work · Brain · My pages | Trabajo · Cerebro · Mis páginas |

**Espacios is the exception:** it has rows, and the menu's view groups by Sección. Before the write, note the Sección of each row. After it, write each row's Sección again, with the Spanish name, and set the order of the groups (Trabajo, Cerebro, Mis páginas) in the view of each box (still called Menu: A13 names it Menú): the top page, the seven rows and the template. This has not been tried on a copy.

**Read back:** each property's options, in order: the Spanish ones, and those of part B still in English with the ids they had. Each view that groups or sorts by one of these properties still does. Each row of Espacios has the section it had, in Spanish.

### A5 · Formulas

A formula finds a property by its id, so A3 breaks none. An option's name inside a formula is plain text, and so are the words it shows. Read today's formula first: when it differs from [Prompt 4](../prompts/04-formula-rollup.md)'s, show both to the author before writing. Write them in this order.

| English | Spanish | In |
|---|---|---|
| ⚠️ Missing: … | ⚠️ Falta: … | Alerta |
| Org or Email | Organización o Correo | Alerta |
| 🔴 Overdue | 🔴 Atrasado | Tiempo restante |
| 🟠 Due today | 🟠 Vence hoy | Tiempo restante |
| 1 day left | Queda 1 día | Tiempo restante |
| N days left | Quedan N días | Tiempo restante |
| 1 meeting · 2 due | 1 reunión · 2 tareas para hoy | De un vistazo |
| all clear | todo al día | De un vistazo |
| N completed · N dropped | N completadas · N descartadas | Progreso de tareas |
| no active tasks | sin tareas activas | Progreso de tareas |

**Resultados clave · Progreso** (Prompt 4 gives it in words. In the English template a row with no Kind shows 0; here its number is calculated)

```text
if(prop("Tipo") == "Hito", if(prop("Completado"), 1, 0),
  if(prop("Meta") == prop("Valor inicial"), 0,
    max(0, min(1, (prop("Valor actual") - prop("Valor inicial")) / (prop("Meta") - prop("Valor inicial"))))))
```

**Objetivos · Tiempo restante**

```text
if(empty(prop("Fecha límite")) or prop("Estado") == "Logrado" or prop("Estado") == "Descartado", "",
  lets(d, dateBetween(prop("Fecha límite"), today(), "days"),
    ifs(d < 0, "Atrasado", d == 1, "Queda 1 día", "Quedan " + format(d) + " días")))
```

**Proyectos · Tiempo restante**

```text
if(empty(prop("Fechas")) or prop("Estado") == "Completado" or prop("Estado") == "Cancelado", "",
  lets(d, dateBetween(dateEnd(prop("Fechas")), today(), "days"),
    n, if(d == 1, "Queda 1 día", "Quedan " + format(d) + " días"),
    ifs(d < 0, "🔴 Atrasado", d == 0, "🟠 Vence hoy", d <= 3, "🟡 " + n, d <= 7, "🟢 " + n, n)))
```

**Tareas · Tiempo restante**

```text
if(empty(prop("Fecha límite")) or prop("Estado") == "Completado" or prop("Estado") == "Descartada", "",
  lets(d, dateBetween(prop("Fecha límite"), today(), "days"),
    n, if(d == 1, "Queda 1 día", "Quedan " + format(d) + " días"),
    ifs(d < 0, "🔴 Atrasado", d == 0, "🟠 Vence hoy", d <= 3, "🟡 " + n, d <= 7, "🟢 " + n, n)))
```

**Proyectos · Alerta**

```text
if(prop("Estado") == "Completado" or prop("Estado") == "Cancelado", "", lets(m, [if(empty(prop("Estado")), "Estado", ""), if(empty(prop("Prioridad")), "Prioridad", ""), if(empty(prop("Área")), "Área", ""), if(empty(prop("Fechas")), "Fechas", "")].filter(current != ""), if(m.length() == 0, "", "⚠️ Falta: " + m.join(", "))))
```

**Tareas · Alerta**

```text
if(prop("Estado") == "Completado" or prop("Estado") == "Descartada", "", lets(m, [if(empty(prop("Área")), "Área", ""), if(empty(prop("Fecha límite")), "Fecha límite", "")].filter(current != ""), if(m.length() == 0, "", "⚠️ Falta: " + m.join(", "))))
```

**Documentos · Alerta**

```text
if(empty(prop("Área")) and prop("Origen") != "Reporte" and prop("Ciclo de vida") != "Archivado", "⚠️ Falta: Área", "")
```

**Personas · Alerta**

```text
if(empty(prop("Organización")) and empty(prop("Correo")), "⚠️ Falta: Organización o Correo", "")
```

**Reuniones · Alerta**

```text
if(empty(prop("Área")) and prop("Estado del cerebro") == "Completado", "⚠️ Falta: Área", "")
```

**Bandeja de entrada · Alerta**

```text
if(empty(prop("Área")) and prop("Estado del cerebro") == "Completado" and prop("Tipo") != "Consulta" and prop("Tipo") != "Ponte al día" and prop("Tipo") != "Semanal" and prop("Tipo") != "Con cambios", "⚠️ Falta: Área", "")
```

**Objetivos · Alerta**

```text
if(empty(prop("Área")) and prop("Estado") != "Logrado" and prop("Estado") != "Descartado", "⚠️ Falta: Área", "")
```

**Áreas · Reuniones por revisar**

```text
prop("Reuniones").filter(current.prop("Estado del cerebro") == "Nuevo" and !empty(current.prop("Fecha")) and dateBetween(current.prop("Fecha"), today(), "days") <= 0).length()
```

**Áreas · Tareas para hoy**

```text
prop("Tareas").filter(current.prop("Estado") != "Completado" and current.prop("Estado") != "Descartada" and !empty(current.prop("Fecha límite")) and dateBetween(current.prop("Fecha límite"), today(), "days") <= 0).length()
```

**Áreas · De un vistazo**

```text
lets(m, prop("Reuniones por revisar"), d, prop("Tareas para hoy"),
  parts, [if(m > 0, format(m) + if(m == 1, " reunión", " reuniones"), ""), if(d > 0, format(d) + if(d == 1, " tarea para hoy", " tareas para hoy"), "")].filter(current != ""),
  if(parts.length() == 0, "todo al día", parts.join(" · ")))
```

**Proyectos · Progreso de tareas**

```text
lets(tasks, prop("Tareas"), total, tasks.length(), done, tasks.filter(current.prop("Estado") == "Completado").length(), dropped, tasks.filter(current.prop("Estado") == "Descartada").length(), active, total - dropped, if(total == 0, "sin tareas activas", format(done) + if(done == 1, " completada", " completadas") + " · " + format(dropped) + if(dropped == 1, " descartada", " descartadas") + if(active == 0, "", " · " + format(round(100 * done / active)) + "%")))
```

**Read back:** each formula's `expression`, compared with the text above once line breaks and spaces are set aside.

### A6 · Property descriptions

Every description starts with its owner: `Dueño: tú`, `Dueño: cerebro`, `Dueño: sistema` or `Dueño: Notion`. Send each beside its type's settings as just read, and leave `options` out, which keeps them. A description longer than 280 characters is refused. The buttons have none here.

| Description | Properties |
|---|---|
| Dueño: sistema; lo escribe solo si está vacío, así que el Tipo que elijas se queda. Consulta es tuyo. | **Bandeja de entrada:** Tipo |
| Dueño: tú. Ponlo en Listo para que el cerebro procese la fila; él lo pone en Completado cuando termina, o cuando la omite (Resumen dice por qué). | **Bandeja de entrada:** Estado del cerebro |
| Dueño: tú, con el botón Guardar como documento. Espera al cerebro, que la desmarca. | **Bandeja de entrada:** Documento pedido · **Tareas:** Documento pedido |
| Dueño: tú; la marcas a mano para pedir una actualización completa con las notas del cerebro. Espera al cerebro, que la desmarca. | **Documentos:** Actualización pedida |
| Dueño: tú. En un reporte: lo que está mal; el cerebro lo borra después. | **Documentos:** Qué corregir |
| Dueño: cerebro, en una tarea que crea para seguir una pregunta o un riesgo que le pediste seguir (Pregunta o Riesgo); en las demás, vacío o Tarea. Puedes poner Tarea. | **Tareas:** Tipo |
| Dueño: tú. Solo entra esta parte, como una versión con cambios que revisas antes («la tabla de requisitos»); vacío = todo el contenido. | **Bandeja de entrada:** Guardar solo |
| Dueño: cerebro. En una versión con cambios de un documento: la fila de la que salió. Se escribe una sola vez. | **Bandeja de entrada:** Original |
| Dueño: cerebro. En una versión con cambios: lo que quitó o modificó, una línea por cambio. Se escribe una sola vez y se queda con la fila cuando entra. | **Bandeja de entrada:** Qué cambió |
| Dueño: cerebro. En un Documento guardado desde una tarea: esa tarea. Solo la escribe el cerebro. | **Documentos:** Tarea |
| Dueño: Notion. Sale del Dominio del Área; tú nunca lo editas. | **Objetivos:** Dominio · **Proyectos:** Dominio · **Documentos:** Dominio · **Bandeja de entrada:** Dominio · **Tareas:** Dominio · **Reuniones:** Dominio · **Fábricas:** Dominio |
| Dueño: sistema. No lo edites. | **Dominios:** ID del cerebro, Última sincronización · **Áreas:** ID del cerebro, Última sincronización · **Objetivos:** ID del cerebro, Última sincronización · **Proyectos:** ID del cerebro, Última sincronización, Última edición · **Personas:** ID del cerebro, Última sincronización · **Organizaciones:** ID del cerebro, Última sincronización · **Documentos:** ID del cerebro, Última sincronización, Fecha de creación, Última edición · **Bandeja de entrada:** ID del cerebro, Última sincronización, Fecha de creación · **Tareas:** ID del cerebro, Última edición · **Reuniones:** Procesado el, ID del cerebro · **Fábricas:** ID del cerebro, Última sincronización |
| Dueño: tú, con el botón Aceptar. El cerebro lo vacía cuando ya ha procesado el texto aceptado. | **Documentos:** Aceptado, Aceptado el |
| Dueño: tú. El cerebro lo cambia solo cuando conectas un trabajo con Notion, o terminas esa conexión, después de tu sí. | **Áreas:** Flujo de trabajo, Tipo de trabajo, Nivel de registro, Qué registrar · **Proyectos:** Flujo de trabajo, Tipo de trabajo, Nivel de registro, Qué registrar · **Fábricas:** Flujo de trabajo |
| Dueño: cerebro. Lo que cambies aquí no se lee: para cambiarlo, cambia el enlace de la carpeta en una sesión allí. | **Áreas:** Fábricas · **Proyectos:** Fábricas · **Fábricas:** Nombre, Área, Proyectos |
| Dueño: cerebro. Cuándo se escribió por última vez la Vista general de la página. | **Fábricas:** Fecha de la vista general |
| Dueño: cerebro. Se marca cuando el repo se desenlaza o termina la conexión de la carpeta. Lo que cambies aquí no se lee. | **Fábricas:** Archivado |
| Dueño: tú. La carpeta donde quieres que se haga: una sesión allí la muestra en su lista y acuerda contigo cómo. | **Tareas:** Fábrica |
| Dueño: tú. IA marca una tarea para tu IA: la próxima sesión en el cerebro la muestra en su lista y la hace contigo. El cerebro lo pone solo en una tarea que crea para sí mismo después de tu sí. | **Tareas:** Quién la hace |
| Dueño: tú. La página de Skills que dice cómo se hace este tipo de tarea. Puede quedar vacío. | **Tareas:** Proceso |
| Dueño: tú. El día de esto, cuando no es el día en que llegó. El cerebro lo pone en una fila que crea, y después no lo cambia. Puede quedar vacío. | **Bandeja de entrada:** Fecha |
| Dueño: tú. El título de la propia página. | **Espacios:** Nombre |
| Dueño: tú. El encabezado del menú bajo el que está esta página. | **Espacios:** Sección |
| Dueño: tú. Su lugar dentro de su sección, del menor al mayor. Vacío: al final. | **Espacios:** Orden |
| Dueño: tú. Marcado, la página no sale en ningún menú. Nada cambia en ella. | **Espacios:** Oculto |
| Dueño: tú. | **Dominios:** Archivado · **Áreas:** Objetivos, Proyectos, Bandeja de entrada, Tareas, Tareas para hoy, Reuniones por revisar, De un vistazo, Archivado, Personas por proyectos, Clientes por proyectos · **Objetivos:** Estado, Resultados clave, Proyectos, Progreso, Tiempo restante, Alerta, Archivado · **Resultados clave:** Nombre, Objetivo, Tipo, Valor inicial, Valor actual, Meta, Unidad, Completado, Progreso, Fecha límite · **Proyectos:** Estado, Prioridad, Fechas, Bandeja de entrada, Tareas, Archivado, Tiempo restante, Alerta, Progreso de tareas · **Personas:** Ciclo de vida, Correo, Tareas, Alerta · **Organizaciones:** Relación, Sitio web, Archivado, Reuniones por proyectos · **Documentos:** Ciclo de vida, Alerta, Favorito · **Bandeja de entrada:** Nombre, Proyecto, Área, Tareas, Alerta · **Tareas:** Nombre, Estado, Fecha límite, Proyecto, Área, Reunión, Fuente, Personas, Tiempo restante, Alerta · **Reuniones:** Nombre, Fecha, Asistentes, Proyecto, Área, Estado del cerebro, Tareas, Alerta · **Fábricas:** Tareas |
| Dueño: tú al crear la página; después, el cerebro. Un cambio posterior se te pregunta en tu sesión con el agente antes de llegar al cerebro. | **Áreas:** Nombre · **Objetivos:** Nombre, Área · **Proyectos:** Nombre, Área, Objetivo · **Personas:** Nombre · **Organizaciones:** Nombre |
| Dueño: cerebro. Un cambio hecho aquí se te pregunta en tu sesión con el agente antes de llegar al cerebro. | **Dominios:** Nombre, Resumen, Áreas, Organización · **Áreas:** Resumen, Dominio, Reuniones, Documentos · **Objetivos:** Resumen, Por qué, Fecha límite · **Proyectos:** Resumen, Cliente, Personas, Reuniones, Documentos, Datos clave · **Personas:** Resumen, Rol, Organización, Proyectos, Reuniones, Fuentes · **Organizaciones:** Resumen, Personas, Proyectos, Dominios · **Documentos:** Nombre, Resumen, Proyecto, Área, Fuentes, Origen, Pedido en · **Bandeja de entrada:** Resumen, Documentos, Personas, Reporte |

**Read back:** each property's description, and its options and formula are as A4 and A5 left them.

### A7 · Template names

| English | Spanish |
|---|---|
| Default Area | Área |
| Default Goal | Objetivo |
| Default Project | Proyecto |
| Default Meeting | Reunión |
| Default Person | Persona |
| Default Org | Organización |
| Factory | Fábrica |
| Capture | Captura |
| Voice note | Nota de voz |
| For the brain | Para el cerebro |
| Domain | Dominio |
| New Space | Espacio nuevo |

**Read back:** each data source's list of templates: the Spanish names, and the same one is the default.

### A8 · Template bodies

The headings that sit above a view (Objetivos, Personas, Organizaciones, Fábricas) take the `es` of their `block` in the manifest, and the toggles the `es` of their section: Resumen del área, Resumen del proyecto, Registro de decisiones, Vista general, Mis notas and, in Reuniones, Tareas. The rest:

| English | Spanish | Template |
|---|---|---|
| What I want | Qué quiero | Para el cerebro |
| Done when | Está completa cuando | Para el cerebro |
| Before setting Ready | Antes de marcar Listo | Reunión |
| Attendees linked | Asistentes enlazados | Reunión |
| Project linked | Proyecto enlazado | Reunión |
| Minutes follow the format | Las notas siguen el formato | Reunión |
| Minutes checked and corrected | Notas revisadas y corregidas | Reunión |
| Check the minutes, fix them, then set Brain Status to Ready. Fixed them after the brain took them in? Set Ready again: it reads only what changed. | Revisa las notas, corrígelas y pon el Estado del cerebro en Listo. ¿Las corregiste después de que el cerebro las procesara? Ponlo en Listo otra vez: lee solo lo que cambió. | Reunión |
| All subjects included unless marked Meeting only. Set Ready to confirm. | Se incluyen todos los temas salvo los marcados como Solo la reunión. Para confirmar, cambia su estado a Listo. | Reunión |
| Tick the quick follow-ups you've done: the ones left unticked become Tasks when you set Ready. To leave a subject out, open For the brain and change its line to Selection: Meeting only. To leave one item out, write Meeting only: at the start of its quote line there. Nothing is added to the brain until you set Ready. | Marca las acciones rápidas que ya hiciste: las que dejes sin marcar se convierten en Tareas cuando la pongas en Listo. Para dejar fuera un tema, abre Para el cerebro y cambia su línea a Selección: Solo la reunión. Para dejar fuera un solo elemento, escribe Solo la reunión: al principio de su línea de citas. Nada entra en el cerebro hasta que la pongas en Listo. | Reunión |
| All subjects included unless marked Meeting only. Mark Ready to confirm. Creating the summary never creates a task. | Se incluyen todos los temas salvo los marcados como Solo la reunión. Para confirmar, cambia su estado a Listo. Crear el resumen nunca crea una tarea. | Nota de voz |
| Record with your phone or Notion, paste the transcript into the Transcript toggle, then ask Notion Brain Assistant: Voice summary. | Graba con tu teléfono o con Notion, pega la transcripción en el desplegable Transcripción y pídele a Notion Brain Assistant: Resumen de voz. | Nota de voz |
| [s1] Voice note | [s1] Nota de voz | Nota de voz |
| Selection: Use in brain | Selección: Usar en el cerebro | Nota de voz |
| Highlights | Lo más importante | Nota de voz |
| Commitments | Compromisos | Nota de voz |
| Ideas to explore | Ideas por explorar | Nota de voz |
| Transcript | Transcripción | Nota de voz |
| The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo. | El cerebro escribe solo dentro de sus desplegables: Resumen del proyecto y Registro de decisiones, y Flujo de trabajo o Tareas del repo cuando conectas un trabajo o enlazas un repo. | Proyecto |
| Write here. | Escribe aquí. | Espacio nuevo |

The published template's Nota de voz holds a meeting notes block and has no `[s1] Voice note` and no `Selection: Use in brain`: skip those two rows and add nothing. A brain reads a missing Selection line as «Usar en el cerebro». The Dominio template has no Mis notas: add nothing there either.

**Read back:** each template's blocks: the same number, in the same order, with the text above, the to-dos unticked and the brain's toggles at the top level.

### A9 · View names, and the titles of linked databases

**The views.** The published template names many views in its own way: a view on this list takes the Spanish here, and any other its `es` label in the manifest. Find each by its page, its tab or heading, and its English name: one name stands in several places (Done is Completadas for tasks and Completados for projects). Send `name` alone.

| English | Spanish | Where |
|---|---|---|
| Inbox | Bandeja de entrada | Página principal |
| Meetings to review | Reuniones por revisar | Página principal |
| Reports | Reportes | Página principal; Plantilla Área · Documentos; Plantilla Proyecto · Documentos |
| All | Todas | Página principal · Áreas; Tareas · Sin fecha; Tareas · En espera; Tareas · Completadas; Plan · Áreas; Conocimiento · Personas; Plantilla Proyecto · Personas |
| Business | Negocio | Página principal · Áreas |
| Personal | Personal | Página principal · Áreas |
| Active | Activos | Página principal · Proyectos; Plantilla Área · Objetivos; Plantilla Dominio · Proyectos; Plantilla Dominio · Objetivos |
| Doing | En curso | Página principal · Tareas |
| Recent | Recientes | Página principal · Documentos |
| Week | Semana | Página principal · Calendario; Reuniones · Calendario |
| What came in lately? | ¿Qué llegó hace poco? | Página principal · Recibido |
| Which meetings did it take in? | ¿Qué reuniones procesó? | Página principal · Reuniones |
| Open | Abiertas | Tareas · Hoy; Plantilla Dominio · Fábricas |
| Coming up | Próximas | Tareas · Próximas; Reuniones · Próximas |
| Backlog | Para más adelante | Tareas · Algún día |
| Set to ready | Por marcar como Listo | Reuniones · Por revisar |
| Waiting catch-up | Por procesar | Reuniones · Listo |
| Recently ingested | Procesadas hace poco | Reuniones · Procesadas |
| Kanban | Kanban | Proyectos · Activos |
| Due soon | Vencen pronto | Proyectos · Fechas límite |
| All | Todos | Proyectos · Por área; Plan · Proyectos por objetivo; Plantilla Proyecto · Documentos; Plantilla Dominio · Documentos |
| Needs attention | Requieren atención | Proyectos · Sin movimiento |
| Completed | Completados | Proyectos · Completados |
| Open | Abiertos | Plan · Objetivos |
| List | Lista | Plan · Resultados clave |
| New reports | Reportes nuevos | Conocimiento · Documentos |
| Recently saved | Guardados hace poco | Conocimiento · Documentos |
| Recently ingested | Procesados hace poco | Conocimiento · Documentos |
| Clients | Clientes | Conocimiento · Organizaciones |
| Other | Otras | Conocimiento · Organizaciones |
| What is archived? | ¿Qué documentos están archivados? | Archivo · Documentos |
| To review | Por revisar | Plantilla Área · Reuniones; Plantilla Dominio · Reuniones |
| Active | Activas | Plantilla Área · Fábricas |
| Areas | Áreas | Plantilla Dominio |
| Due | Tareas para hoy | Plantilla Dominio · Tareas |
| Upcoming | Próximas | Plantilla Dominio · Tareas; Plantilla Dominio · Reuniones |
| No date | Sin fecha | Plantilla Dominio · Tareas |
| Past | Anteriores | Plantilla Dominio · Reuniones |
| Tasks | Tareas | Plantilla Reunión · Tareas |
| All fields | Todos los campos | Datos del cerebro |
| All Areas | Todas las áreas | Datos del cerebro |
| Table | Tabla | Datos del cerebro · Fábricas; Datos del cerebro · Documentos |
| All Goals | Todos los objetivos | Datos del cerebro |
| All Key Results | Todos los resultados clave | Datos del cerebro |
| All Projects | Todos los proyectos | Datos del cerebro |
| All People | Todas las personas | Datos del cerebro |
| All Tasks | Todas las tareas | Datos del cerebro |
| All Capture Items | Todas las capturas | Datos del cerebro |
| All Meetings | Todas las reuniones | Datos del cerebro |
| All Orgs | Todas las organizaciones | Datos del cerebro |
| All skills | Todas las skills | Página principal |

**The titles.** A linked database has a title of its own above its views, and 51 of them were in English. A title that is the name of a database, or of a view the manifest has in that place, takes its `es` label: What's active? is ¿Qué proyectos están activos? though the view under it is Kanban. One is neither:

| English | Spanish | Where |
|---|---|---|
| Open Tasks | Tareas abiertas | Plantilla Proyecto · Tareas |

An empty title stays empty. Write the title of the linked database, never of its source: that would rename the source everywhere.

**Read back:** each view by its own id, since reading its database leaves some settings out: its name is the new one; its filter, sorts, grouping and shown properties are what they were, with the Spanish names of A3. Each linked title, and its source's name unchanged.

### A10 · Tab labels

Every tab takes the `es` of its `block` in the manifest, by an update of its paragraph's text. On Conocimiento and in the templates a label may be the same word as a database: it is still the tab that changes. One tab of the published template has another name than the manifest's Projects by goal:

| English | Spanish | Where |
|---|---|---|
| By goal | Proyectos por objetivo | Plan |

**Read back:** each `tab` block's paragraphs, in the same order, each still holding the view it held.

### A11 · Home, on the top page

| English | Spanish | Where |
|---|---|---|
| What did the brain take in? | ¿Qué ha procesado el cerebro? | the closed toggle heading |
| Quick access | Acceso rápido | the callout's title |
| Put shortcuts to your Domains or Areas here: type @ and pick the page. | Pon aquí accesos directos a tus dominios o áreas: escribe @ y elige la página. | the Acceso rápido callout |
| System | Sistema | the callout's title. Its line to the database Spaces is a mention, and shows Espacios |
| Everyday guide · Daily actions, buttons and Notion AI prompts. | Guía diaria · Acciones del día, botones y prompts de Notion AI. | the Sistema callout; Guía diaria in bold, a mention of its page |
| Start here: | Empieza aquí: | bold |
| This is the Notion half of Sentina PCS. | Esta es la mitad de Sentina PCS que vive en Notion. | gray |
| Next: install Sentina PCS, and in your brain folder tell your agent "set up my brain". | Ahora instala Sentina PCS y, en la carpeta de tu cerebro, dile a tu agente «configura mi cerebro». | gray |
| Get started shows every step. | La guía de instalación muestra todos los pasos. | gray; La guía de instalación links https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md |
| Then open First things first: create your own Notion Brain Assistant and select it in its buttons. | Después abre Primeros pasos: crea tu propio Notion Brain Assistant y elígelo en sus botones. | gray; Primeros pasos is a mention of the copy's page |
| Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan. They run on the credits included in your seat each month: you don't buy any. | Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion. Funcionan con los créditos incluidos en tu cuenta cada mes: no compras ninguno. | its own paragraph; los créditos incluidos en tu cuenta links https://www.notion.com/help/how-ai-credits-work-for-custom-agents |

**`Template version: 0036` doesn't change:** the brain reads that line, so it is in English in both languages (0181 §8).

**The view Lo que sabe tu cerebro** (0.25.0, CC-609) takes its name from the manifest, as every view does, and its filter holds the same name: Origen is Reporte and Nombre is «Lo que sabe tu cerebro». The brain names that row in the space's language, so the English name would find nothing.

**Read back:** the text of the four callouts, the blocks inside them included; each link and mention opens the page or address named above; `Template version: 0036` is there once.

### A12 · Primeros pasos

The opening paragraph and the eight to-dos of [docs/notion-space-design.md](../../docs/notion-space-design.md) §10.1, unticked, in this order:

> Haz esto una vez, en orden. Al duplicar esta plantilla se copiaron sus páginas y sus bases de datos, no un Notion Brain Assistant que ya funcione: aquí creas el tuyo y lo conectas. «Tu página principal» es la página en la que está esta («Sentina PCS», si no le cambiaste el nombre).
>
> - [ ] **Comprueba tu plan.** Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion. Funcionan con los créditos incluidos en tu cuenta cada mes: no compras ninguno. Con el plan Free o Plus, sáltate los puntos 2 a 6 y el 8 (los botones no funcionan en tu plan): haz el punto 7 y después pídele a Claude Code o Codex una skill por su nombre, por ejemplo «prepara mi reunión de las 3» o «refina esa captura».
> - [ ] **Crea tu propio Notion Brain Assistant.** Al duplicar esta plantilla no recibes un agente configurado. En la barra lateral de Notion: Agentes → agente personalizado nuevo, con el nombre **Notion Brain Assistant** y sin disparadores. ¿Ya creaste uno que responde en su chat, quizá todavía con el nombre Brain Assistant? Quédate con él y no crees otro: ponle el nombre **Notion Brain Assistant**, comprueba los puntos 3 a 6 y haz el punto 8.
> - [ ] **Dale acceso.** En la configuración del agente, en Herramientas y acceso, añade solo la página **Datos del cerebro** (está en tu página principal), la página **Cómo funciona** y la base de datos **Skills** (las dos enlazadas desde Sistema, en tu página principal). En el selector, cada resultado muestra la página en la que está: elige solo los que están dentro de tu página principal y, si alguno no lo muestra, pega el enlace de la página (ábrela desde tu página principal, ••• → Copiar enlace). Deja desactivado el acceso a las páginas compartidas con todos. El permiso de edición hace falta solo en Reuniones, Bandeja de entrada y Documentos, y en Tareas, Proyectos, Objetivos y Resultados clave para las propiedades que cambia después de tu sí (todas en Datos del cerebro; las que tenga tu espacio); en lo demás basta con ver. Una mención en las instrucciones no da acceso: solo lo da Herramientas y acceso. El agente usa las skills de la base de datos Skills que tenga en Herramientas y acceso, así que deja ahí una sola base de datos Skills: la que está dentro de tu página principal.
> - [ ] **Pega sus instrucciones y cambia las menciones.** Copia las Instrucciones de la página de configuración de Notion Brain Assistant y pégalas en las instrucciones del agente. Cambia cada [@Datos del cerebro] y cada [@Cómo funciona] por una mención con @ de esa página, la que está dentro de tu página principal.
> - [ ] **Comprueba las menciones de sus skills.** Abre cada página de **Skills** (enlazada desde Sistema, en tu página principal). Cada mención de Datos del cerebro o de Cómo funciona tiene que abrir la página que está dentro de tu página principal. Cambia la que abra la página de otro espacio, o una que no puedas abrir.
> - [ ] **Elige tu agente en los tres botones.** **Refinar captura** está en Bandeja de entrada; **Redactar** y **Actualizar reporte** están en Documentos (las dos bases de datos están en Datos del cerebro, en tu página principal). Para cada uno, abre la base de datos como página completa → ••• → Propiedades → el botón, y en **Enviar mensaje a** elige tu propio Notion Brain Assistant. Deja el mensaje como está: el nombre de la skill, su «Lo confirmo» y su @Esta página. El agente que eliges es quien recibe el mensaje; @Esta página dice de qué página trata. Uno nunca reemplaza al otro.
> - [ ] **Configura tu cerebro.** Abre Claude Code o Codex en la carpeta de tu cerebro y di «configura mi cerebro» para conectarlo y llenarlo. ¿Todavía no tienes esa carpeta? Instala antes Sentina PCS: la guía de instalación muestra todos los pasos.
> - [ ] **Ejecuta Hoy y comprueba los botones.** En el chat de Notion Brain Assistant, escribe **Ejecuta Hoy** (por su nombre, no /Hoy). Después, cuando la configuración te lo pida, haz clic en cada botón en la página de prueba que crea para él. Notion Brain Assistant está preparado cuando la configuración registra estas comprobaciones: marcar esta casilla no es la comprobación.

**Links:** item 1, los créditos incluidos en tu cuenta → A11's address; item 4, la página de configuración de Notion Brain Assistant → `notion/es/brain-assistant.md` in the product repository on GitHub, at `#instrucciones`; item 7, la guía de instalación → `docs/es/setup.md` in the same repository, the setup page in Spanish.

**Read back:** one paragraph and eight to-dos, in this order, unticked, with their bold words, and the three links.

### A13 · The menu

The menu is a box on each page, with a view of Espacios in it (docs/notion-space-design.md §5.1). Its cards show the titles A1 gave the pages, and its headings the sections A4 renamed, so neither is typed. What is left is the view's own name, **Menú** in the manifest, and it is written **in each box**, since none is shared: the top page, the seven rows of Espacios and the template Espacio nuevo. The link above the view, in the template, is a mention of the top page: check that it opens the copy's.

Acceso rápido is the one text repeated on every page: edit it in the original of its synced block.

**Read back:** each of the nine views is named Menú, shows the database Espacios of this copy, and lists the same pages under the same three sections.

### A14 · The skills

Each page of Skills takes its Spanish title and text from [brain-assistant.md](brain-assistant.md), as [Prompt 9](../prompts/09-assistant-and-guide.md) says: the text in Descripción, an empty body, each `[@Datos del cerebro]` and `[@Cómo funciona]` a mention of the copy's page. Escribir notas alone has a body, the prompt of [minutes-format.md](minutes-format.md).

| English | Spanish |
|---|---|
| Today | Hoy |
| Check minutes | Revisar notas |
| Prep | Preparar reunión |
| Weekly review | Revisión semanal |
| Plan check | Revisar plan |
| Tidy capture | Refinar captura |
| Voice summary | Resumen de voz |
| Clean email | Limpiar correo |
| Write up | Redactar |
| Refresh report | Actualizar reporte |
| Write minutes | Escribir notas |

**Read back:** the eleven pages, saved outside the repository, through `node scripts/skills-pages-check.mjs <pages.json>`: 11 same, 0 differs, 0 missing, 0 extra.

### A15 · The two guides

Cómo funciona and Guía diaria take the whole text of the two Spanish guides of the `brain-howto` skill, from the release the template is for. A guide links pages of this repository: a link that isn't an address on the web becomes plain text, as in the English template.

**Read back:** each page's headings, in order, are the guide's, and no English heading is left.

### A16 · The section names of the page layouts

From 0.26.0 every database's layout has one named section, the folded one, after the fields shown first ([migration 0036](../migrations/0036-to-review-who-does-it-and-a-few-fields-first.md) part C).

| English | Spanish |
|---|---|
| More | Más |

**Read back:** each layout: only the section's name changed; the same properties, in the same order, shown or hidden as before.

## Part B · What you do in Notion

Do it in the Spanish copy, after the agent finishes part A.

**First the 35 options, with Notion AI.** The tables of B2 to B7 hold them. The agent saves every option's id, colour and group, and every view's filters. Then it writes the prompt with the rows filled in, and you paste it into Notion AI on the copy's Datos del cerebro page:

```text
In the databases on this page only, rename these select and status options. Rename each one in place, so that it keeps its id, its colour and its group. Never delete an option, never create one, and never add a second one with the new name. If you can't rename one in place, leave it as it is and tell me which. Change nothing else: no property, view, filter, button, template or row.
<database> · <property>: <English> -> <Spanish>, one line per option
```

Tell the agent when Notion AI finishes: it checks each id, colour and group, then does [C2](#c2--the-filters-after-the-options) before you go on. An option Notion AI leaves is renamed by hand: open the database as a full page → **•••** at the top → **Edit properties** → the property → the option → type the Spanish name → Enter.

**Then the buttons and the rest, by hand.** Notion AI can't rename a button, and the API can't read inside one. Change its names and texts, and look at two things you don't expect to change:
- **Each option it sets** is there, with its Spanish name.
- **The page it opens after creation** is the page it has just made, never the database.

**To change a button in a database:** open the database as a full page → **•••** → **Edit properties** → the button's property. Change its name, then open its automation to change the label and the texts.

**To change a button on a page:** put the pointer on it → **⚙️** → change its name → **Done**.

### B1 · Two buttons that repeat

You need these texts in B2 to B8.

**The Archive button** (Áreas, Objetivos, Proyectos, Organizaciones, Dominios):

| English | Spanish | What it is |
|---|---|---|
| Archive | Archivar | the property's name |
| Archive this | Archivar esto | the button's label |
| Archive this? It leaves your views. Untick Archived to bring it back. | ¿Quieres archivar esto? Dejará de aparecer en tus vistas. Desmarca Archivado para recuperarlo. | the confirmation's text |
| Archive | Archivar | the confirmation's first option |
| Cancel | Cancelar | the confirmation's second option |

**The Keep button** (Bandeja de entrada, Tareas):

| English | Spanish | What it is |
|---|---|---|
| Keep | Guardar | the property's name |
| Keep as document | Guardar como documento | the button's label |

### B2 · Bandeja de entrada

| Property | English | Spanish |
|---|---|---|
| Tipo | Capture | Captura |
| Tipo | Ask | Consulta |
| Tipo | Catch-up | Ponte al día |
| Tipo | Weekly | Semanal |
| Tipo | Changed | Con cambios |
| Estado del cerebro | New | Nuevo |
| Estado del cerebro | Ready | Listo |
| Estado del cerebro | Done | Completado |

Then the **Keep** button (B1), and this one:

| English | Spanish | What it is |
|---|---|---|
| Tidy | Refinar | the property's name |
| Tidy capture | Refinar captura | the button's label |

Its message, whole. Then delete `@Esta página` and type `@` in its place, and pick the current page:

```text
Ejecuta tu skill Refinar captura en esta página de la Bandeja de entrada: @Esta página. Lo confirmo: reemplaza el texto que hay debajo del título por el nuevo, como dice la skill. No cambies el título, el Estado del cerebro ni ninguna propiedad.
```

### B3 · Documentos

| Property | English | Spanish |
|---|---|---|
| Ciclo de vida | Archived | Archivado |
| Origen | Learned | Aprendido |
| Origen | Report | Reporte |

Three buttons:

| English | Spanish | What it is |
|---|---|---|
| Accept | Aceptar | the property's name and the button's label |
| Write | Redactar | the property's name |
| Write up | Redactar | the button's label |
| Update | Actualizar | the property's name |
| Refresh report | Actualizar reporte | the button's label |

The messages of the last two, each with `@Esta página` replaced as in B2. Redactar:

```text
Ejecuta tu skill Redactar en esta página de Documentos: @Esta página. Lo confirmo: hazlo como dice la skill. No cambies ninguna propiedad ni ninguna otra página.
```

Actualizar reporte:

```text
Ejecuta tu skill Actualizar reporte en este reporte: @Esta página. Lo confirmo: añade o reemplaza el desplegable Actualización propuesta como dice la skill. No cambies el texto del reporte que está fuera de él, ni ninguna propiedad.
```

### B4 · Tareas

| Property | English | Spanish |
|---|---|---|
| Estado | To Do | Por hacer |
| Estado | Doing | En curso |
| Estado | To review | Por revisar |
| Estado | Waiting On | En espera |
| Estado | Someday | Algún día |
| Estado | Done | Completado |
| Estado | Won't Do | Descartada |
| Tipo | Task | Tarea |
| Quién la hace | AI | IA |

Then the **Keep** button (B1).

### B5 · Reuniones

| Property | English | Spanish |
|---|---|---|
| Estado del cerebro | New | Nuevo |
| Estado del cerebro | Ready | Listo |
| Estado del cerebro | Done | Completado |

Then open the template: the arrow beside **New** → **•••** beside Reunión → **Edit**. The title of the meeting notes block:

| English | Spanish | What it is |
|---|---|---|
| Meeting @Today | Reunión @Today | change only the word; keep the date as it is |

### B6 · Proyectos and Objetivos

Proyectos:

| Property | English | Spanish |
|---|---|---|
| Estado | Planned | Planificado |
| Estado | Active | Activo |
| Estado | On Hold | En pausa |
| Estado | Done | Completado |
| Estado | Cancelled | Cancelado |

Objetivos:

| Property | English | Spanish |
|---|---|---|
| Estado | Not Started | Sin empezar |
| Estado | Active | Activo |
| Estado | Achieved | Logrado |
| Estado | Dropped | Descartado |

Then the **Archive** button (B1) in each.

### B7 · Personas, Organizaciones and Dominios

Personas:

| Property | English | Spanish |
|---|---|---|
| Ciclo de vida | Disputed | En duda |
| Ciclo de vida | Archived | Archivado |

Organizaciones:

| Property | English | Spanish |
|---|---|---|
| Relación | Client | Cliente |

Then the **Archive** button (B1) in Organizaciones and in Dominios.

### B8 · Áreas

1. The **Archive** button (B1).
2. The arrow beside **New** → **•••** beside Área → **Edit**. Rename the five buttons at the top. Four are in B9's table; the fifth is:

| English | Spanish |
|---|---|
| New goal | Nuevo objetivo |

What each one sets, besides Área: Nuevo proyecto, Estado Planificado. Nueva tarea, Tipo Tarea. Nueva reunión, Fecha today. Nuevo objetivo, Estado Activo. Captura rápida, Tipo Captura and Estado del cerebro Listo.

### B9 · The top page

Rename the five buttons:

| English | Spanish |
|---|---|
| Quick capture | Captura rápida |
| Ask the brain | Consultar al cerebro |
| New meeting | Nueva reunión |
| New project | Nuevo proyecto |
| New task | Nueva tarea |

### B10 · The seven Spaces

Tareas, Reuniones, Proyectos, Plan, Conocimiento, Por organizar and Archivo each have this button at the top left:

| English | Spanish |
|---|---|
| Home | Inicio |

**Last:** on the top page, click the five buttons once each, check that each one opened the page it made, leave the new pages as they are, and tell the agent «done». It reads what they made and moves those five pages to the trash.

## Part C · After your part, the agent checks

Reading only, but for the filters of C2 and the five pages of C3.

| Step | What it reads | It passes when |
|---|---|---|
| C1 | every property's options | they are the manifest's `es` labels, in the order they had, and no English one is left. Those of part B have the id, colour and group they had |
| C2 | every view's filter and group order, and Tareas · Estado's `default_option` | each names the same options as before, in Spanish ([below](#c2--the-filters-after-the-options)). The default is Por hacer: where the connection shows none, you look |
| C3 | the five pages your clicks made | Captura rápida: Tipo Captura, Estado del cerebro Listo. Consultar al cerebro: Consulta, Nuevo. Nueva reunión: today, Nuevo. Nuevo proyecto: Planificado. Nueva tarea: Tarea, Por hacer. Each opened its own page. Then the five pages go to the trash, and every database but Espacios and Skills is empty again |
| C4 | a snapshot of the copy's fourteen databases, with `"language": "es"` and `"pages": []`, through `brain notion check --input` ([spec](../../spec/cli/notion-check.md)) in a throwaway brain set up as [below](#the-throwaway-brain-of-c4) | `checked.databases` holds the fourteen, `drift` is empty and `not_checked` names no database. With the pages in it, `drift` also names 49 views and 2 sections, in which [the published template differs from the design](../TEMPLATE.md#where-the-published-template-differs-from-the-design) |
| C5 | every text of the copy | no English but the product's name, the names in A1 and A4 that stay, `Template version: 0036`, and the four properties of A3 |

What the API can't read is the author's to look at: the buttons' labels, texts and messages, the options they set and the page they open, and the group names of Tareas · Estado.

### C2 · The filters, after the options

A renamed option keeps its id, but a view can keep its old name. On 2026-12-27, 29 of the 111 views did: 28 in a filter and 1 in its group order. The templates' own values followed the new names.

Read all the views again after the options are renamed. Repair each one that names an option no longer there, through Notion's connector: the same condition, with the Spanish name. Read it back: nothing else changed. Two conditions can't be written as they were:
- **A quick filter with two values** (Estado is En curso or Por hacer): clear it, and write the same condition as a normal filter. It finds the same rows.
- **A range such as "past 90 days"** (Capturas sin área, in Por organizar): you change the option in Notion. "Past month" can be written, as on or after one month ago.

### The throwaway brain of C4

The check leaves out, without a word, a database whose module is off, and Tareas while the brain has no id for it. A new brain has Domains, Planning and Factories off and no id, so Dominios, Objetivos, Resultados clave, Fábricas and Tareas would pass unread. Before the check, in this order, each command after the first with `--brain <the new folder>`:

1. `brain init <a new folder outside every brain> --owner Test --no-git`, never with `--set-default`.
2. `brain config set notion.language '"es"'`, before any id.
3. `brain modules on domains`, `brain modules on planning` and `brain modules on factories`. The other modules are on in a new brain.
4. The copy's ids: `brain config set notion.databases.<key> '"<id>"'` for each key of the manifest but `tasks`, `skills` and `spaces`, and `brain config set notion.tasks.database '"<id>"'` for Tareas. Skills and Espacios have no key in the brain: the check knows them by their title.
5. Each `notion.tasks` name of the column "Spanish space" in [spanish-space.md](../../brain/brain-connect-notion/references/spanish-space.md), `properties.factory` included.

The check calls no Notion and writes nothing there. In Tareas it reads only the properties that step 5 names, so compare these six with the manifest yourself, by name and type: Dominio, Tiempo restante, Alerta, Guardar, Proceso, Última edición. Then delete the folder.

## Part D · Not in the template

The brain, Notion Brain Assistant or you write these on a page once the space is in use, so no template holds them. Their Spanish is in `src/text/words.ts`, but for the last two of D4, and the English is always read too.

### D1 · The weekly row

| English | Spanish |
|---|---|
| Week of … | Semana del … |
| Your week | Tu semana |
| Clean-up | Limpieza |
| In short | En pocas palabras |
| Highlights | Lo más importante |
| Done this week | Completado esta semana |
| Actions | Acciones |
| Focus first | Empieza por esto |
| Waiting for you | Te espera a ti |
| Already cleaned | Ya limpio |
| For you to tick | Para que marques |
| Show the change | Ver el cambio |
| Your note: | Tu nota: |

### D2 · A report

| English | Spanish |
|---|---|
| Where it stands | En qué punto está |
| Timeline | Cronología |
| Decisions in force | Decisiones vigentes |
| Open questions and risks | Preguntas y riesgos abiertos |
| People involved | Personas implicadas |
| Gaps | Lo que falta saber |

### D3 · Texts waiting for Accept

| English | Spanish |
|---|---|
| Proposed revision | Revisión propuesta |
| Proposed refresh · based on Notion | Actualización propuesta · según Notion |
| From the brain | Del cerebro |

### D4 · Words you type that the brain reads

| English | Spanish |
|---|---|
| Meeting only | Solo la reunión |
| Use in brain | Usar en el cerebro |
| Selection: | Selección: |
| Track: Waiting On — | Seguimiento: En espera — |
| Dropped: | Dropped: |
| Altered: | Altered: |

The last two stay in English in both languages: the program writes and accepts only those words at the start of a line of Qué cambió.

## Not known yet

| What | Where it matters |
|---|---|
| Whether a button keeps the option it sets when that option is renamed. No connection can read it, so you look at each one | B, C3 |
| Whether Notion AI renames every option in place each time. It did once, for all 34 | B, C1 |
