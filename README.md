# GLPI Visuals

Complemento de visualización para **Solicitudes**, **Ordenadores**, **Teléfonos**, **Usuarios** y **Cuentas**. Reúne las funciones de los cuatro plugins de agrupación en un solo complemento.

## Instalación

1. Descomprime el ZIP y copia `glpivisuals/` a `plugins/`. Se ha desarrollado contra **GLPI 12.0.2** y declara compatibilidad con GLPI 12 desde esa versión.
2. Instala y activa **GLPI Visuals** en **Configuración → Plugins**. Desactiva ComputerGroup, TicketGroup, UserGroup y AccountsGroup para evitar barras duplicadas. Sus preferencias del navegador se guardan por separado.
3. Abre la configuración del plugin desde el icono de ajustes en la lista de plugins. Selecciona los listados y módulos. Cuentas está disponible si **Accounts** está instalado y activo. De entrada está habilitada la agrupación; los demás módulos se activan desde esta pantalla.
4. Si la ruta de configuración no aparece tras instalar, limpia la caché con `php bin/console cache:clear` desde la raíz de GLPI, como el usuario web.

## Agrupación y legibilidad

El menú **Agrupar**, a la derecha de **Ordenar**, contiene tres selectores opcionales y consecutivos. Con el primer selector vacío se ve una tabla plana. Con uno, dos o tres niveles, las cabeceras empiezan plegadas y muestran su recuento. Abre cada grupo por separado o usa **Desplegar todo** junto a **Agrupar**. Cuando todos están abiertos, el botón pasa a **Contraer todo**. **Borrar agrupación** vacía los tres niveles. Los subniveles y las filas llevan sangría. La selección se recuerda en el navegador.

Los selectores ofrecen las columnas visibles del listado principal y las dimensiones de los plugins anteriores, como grupo del solicitante, categoría raíz, supervisor o estado de cuenta. Para reproducir **Categoría + Subcategorías**, elige **Categoría raíz** en el primer nivel y **Subcategoría** en el segundo. Las solicitudes asignadas directamente a una raíz aparecen en **Sin subcategoría**. Los elementos con varios grupos o solicitantes pueden aparecer en varias ramas. En Usuarios se oculta el botón nativo **Alternar navegación** mientras hay agrupación.

El menú **Configuración**, junto a **Agrupar**, contiene las preferencias del listado. **Alta legibilidad** amplía el espaciado y permite navegar por las filas visibles con **Tab**, **↑**, **↓**, **Inicio** y **Fin**. En Cuentas, **Botón de «Vista por tipo»** muestra u oculta ese botón de Accounts. Ambas preferencias se guardan en el navegador.

Arrastra el tirador del borde de una cabecera para ajustar su ancho. Las demás columnas se ajustan para ocupar todo el espacio disponible. Con teclado, pulsa **Tab** hasta el tirador y usa **←** o **→**. Los tamaños relativos se guardan automáticamente por listado en el navegador y se usan en la tabla habitual y las vistas del plugin.

## Iconos de tipo en solicitudes

Activa **Iconos de tipo en solicitudes** en los ajustes de GLPI Visuals. En el listado de **Solicitudes**, abre **Configuración** y marca **Mostrar el tipo con iconos**. En la columna **Tipo**, Petición se muestra como un formulario azul e Incidencia como un triángulo de alerta ámbar, tanto en la vista plana como en la agrupada. Pasa el puntero sobre el icono para ver el nombre. La opción está desmarcada inicialmente y se guarda en el navegador.

## Iconos de estado de aprobación en solicitudes

Activa **Iconos de estado de aprobación en solicitudes** en los ajustes de GLPI Visuals. En el listado de **Solicitudes**, abre **Configuración** y marca **Mostrar el estado de aprobación con iconos**. En la columna **Estado de la aprobación** (y **Aprobación**), las aprobaciones concedidas se muestran como un tick verde, las rechazadas como una cruz roja y las pendientes como un reloj ámbar, tanto en la vista plana como en la agrupada. Si una solicitud tiene varias aprobaciones en la misma celda, se muestra un icono por cada una. Pasa el puntero sobre el icono para ver el estado. La opción está desmarcada inicialmente y se guarda en el navegador.

## Iconos por tipo de ordenador

Activa **Iconos de tipo en ordenadores** en los ajustes de GLPI Visuals. En **Iconos por tipo de ordenador**, asigna a cada tipo de GLPI un icono del catálogo o deja **Mostrar texto**. Guarda los ajustes. En el listado de **Ordenadores**, abre **Configuración** y marca **Mostrar el tipo con iconos**. La preferencia se guarda en el navegador y se aplica a la columna **Tipo** en vistas planas y agrupadas.

## Iconos por tipo de teléfono

Activa **Iconos de tipo en teléfonos** en los ajustes de GLPI Visuals. En **Iconos por tipo de teléfono**, asigna a cada tipo de GLPI un icono del catálogo o deja **Mostrar texto**. Guarda los ajustes. En el listado de **Teléfonos**, abre **Configuración** y marca **Mostrar el tipo con iconos**. La preferencia se guarda en el navegador y se aplica a la columna **Tipo** en vistas planas y agrupadas.

## Vistas guardadas

Abre **Vistas guardadas** a la derecha de **Configuración** para aplicar o gestionar una vista. Para guardar una combinación, ajusta las columnas, los filtros y el orden en GLPI, elige los niveles y pulsa **Guardar vista** dentro del menú. Puedes guardar una vista privada o compartirla con tu perfil activo o un grupo al que pertenezcas, dentro de la entidad activa. La consulta se ejecuta con los permisos de quien abre la vista. Solo quien la creó puede eliminarla.

Para sobrescribir una vista propia con los filtros, el orden, las columnas y la agrupación actuales, abre **Guardar vista**, elige la vista en **Guardar en** y pulsa **Actualizar vista**. Se conservan el nombre y los permisos para compartirla. Para guardar una copia, elige **Vista nueva**.

Los filtros y el orden del preset se aplican a la vista del complemento. Ejecutar otra búsqueda u ordenación desde la barra nativa vuelve a usar los filtros del listado habitual. La exportación de GLPI se refiere a la búsqueda habitual. Las acciones masivas usan las filas seleccionadas en la tabla que muestra el complemento.

## Edición en línea

Habilita **Edición en línea** y pulsa el lápiz de la celda que quieres editar. Con ratón, aparece al pasar por la celda. Con teclado, aparece al llegar al botón con **Tab**. En pantallas táctiles el lápiz queda visible. En Solicitudes se pueden cambiar en la celda el título, la categoría, el tipo, el origen, la ubicación, la urgencia, el impacto, la prioridad, las fechas, la duración, el identificador externo y las transiciones de estado disponibles. También puedes añadir o quitar solicitantes, técnicos, observadores, grupos y proveedores. Los campos y valores disponibles dependen de los permisos, de la plantilla y de las reglas de GLPI.

En los demás listados, el lápiz aparece en las columnas configuradas que admiten edición:

- **Ordenadores**. Nombre, fabricante, modelo, tipo, número de serie e inventario, usuario y técnico, estado, ubicación y comentarios, entre otros.
- **Teléfonos**. Nombre, fabricante, marca, modelo, tipo, número de serie, inventario y líneas, alimentación, auriculares/altavoz, usuario y técnico, estado, ubicación y comentarios, entre otros.
- **Usuarios**. Nombre y apellidos de usuarios internos, teléfonos, categoría, ubicación, supervisor, estado activo, fechas de validez y comentarios.
- **Cuentas**. Nombre, login, tipo, estado, ubicación, fechas, otros datos y comentarios. Requiere el plugin Accounts activo.

Las contraseñas, claves y datos de autenticación se gestionan en sus formularios de GLPI o Accounts. Los campos calculados, el ID y la última actualización son de solo lectura.

El paginador del pie usa inicialmente el número de filas por página configurado en GLPI. Si lo cambias en una vista plana del complemento, el navegador recuerda tu elección para ese listado. Al activar cualquier nivel de agrupación, la paginación se desactiva y se muestran todos los resultados agrupados; al quitar la agrupación, la paginación vuelve a activarse.

## Alias de cabeceras y campos

En los ajustes del plugin, abre **Alias de cabeceras y campos** y pulsa **Añadir regla**. Elige el listado y el tipo de etiqueta, y selecciona la etiqueta actual en el diccionario. Escribe el texto que quieres mostrar y guarda. Por ejemplo, en **Solicitudes → Cabecera de tabla**, puedes elegir **Título (1)** y escribir **Asunto**.

El diccionario de cabeceras usa las opciones de búsqueda que ofrece GLPI. Para campos de formulario incluye los nombres del modelo. Si un control de formulario usa un nombre dinámico, puedes añadirlo mediante **Otro campo de formulario…** con su atributo HTML `name`. **Entidad** y **Perfil** son opcionales y se comparan con la entidad y el perfil activos. La regla más específica tiene prioridad. Las reglas creadas en versiones anteriores aparecen en el editor.

## Antigüedad y estancamiento

Añade una columna **Seguimiento** con los días desde la última actualización de cada solicitud. Una vez habilitado el módulo de antigüedad, la casilla **Seguimiento** del menú **Configuración** permite mostrar u ocultar la columna y guarda la preferencia en el navegador. El indicador es neutro por debajo del umbral y para solicitudes resueltas o cerradas. Al alcanzar el umbral, las solicitudes en espera se marcan en ámbar y las demás solicitudes abiertas, en rojo. Ambos umbrales se configuran por separado. El icono y el texto accesible identifican los avisos.

## Licencia

[GPL-3.0-or-later](LICENSE).
