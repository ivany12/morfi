# Mapa Fudo → sistema propio (Shivo's)

Estado verificado leyendo el código (26/12/2026). "Hecho" = existe y está probado en el código actual; "Parcial" = existe pero le falta algo concreto; "Falta" = no existe.

| Módulo Fudo | Estado | Nota |
|---|---|---|
| Mesas (planos ADENTRO / AFUERA / TAKE AWAY) | Hecho | Plano real importado de Fudo (oct). Editor de plano. Vista AR isométrica + lista (nuevo) |
| Abrir mesa, comandas, mover/juntar mesas | Hecho | |
| Dividir cuenta | Hecho | ÷N y por producto (cada comensal paga sus ítems con su parte del descuento y la propina); probado |
| Delivery / Mostrador / canales (PedidosYa, Rappi) | Hecho | Canales como nombres; sin integración automática con las apps |
| Seguimiento del repartidor | Hecho (propio, Fudo no lo tiene) | |
| Reservas | Hecho (Fudo lo cobra aparte) | |
| Ventas: historial, anulaciones, export CSV | Hecho | |
| Movimientos de caja, arqueos, cierre impreso | Hecho | Arqueo ciego |
| Descuentos | Hecho | Catálogo de descuentos predefinidos (Ajustes → Venta) + descuento libre; promociones automáticas por día/hora |
| Gastos | Hecho | |
| Productos, categorías, modificadores | Hecho | |
| Ingredientes, fichas técnicas (recetas + costo) | Hecho | Descuenta stock al vender |
| Stock, mermas, conteo, lista de compras | Hecho | |
| Cambio masivo de precios | Hecho | Con vista previa |
| Menús / precios por canal (Delivery menu) | Falta | |
| Clientes, cuenta corriente | Hecho | |
| Segmentos y campañas de clientes | Hecho (WhatsApp de a uno) | 6 segmentos + mensaje personalizado; WhatsApp no permite envío masivo sin su API paga |
| Proveedores + cuenta corriente | Hecho | Saldo por proveedor y registro de pagos aplicado a las compras más viejas |
| Indicadores (ventas por hora, día, producto, mozo) | Hecho (base) | |
| KDS (cocina) por estación | Hecho | |
| Usuarios y roles | Hecho | 5 roles con permisos configurables (pantallas y acciones) en Ajustes → Permisos; el Dueño siempre completo |
| Turnos / fichaje | Hecho | |
| Impresoras / áreas de impresión | Parcial | Impresión por navegador (iframe, 80 mm); falta ESC/POS directo y impresora por estación |
| Carta QR | Hecho | |
| Tu Delivery (tienda online) | Hecho | carta.html |
| Facturación electrónica (ARCA) | Falta | Necesita certificado + servidor/servicio; decisión de Ivan |
| Cobros integrados (Fudo Pagos / Mercado Pago) | Falta | Solo existe el medio de pago como nombre |
| Importación de datos de Fudo | Hecho (por tabla) | Importar carta y clientes pegando una tabla/CSV con vista previa; sin comitear datos de clientes |
| Multisucursal, balanzas | Falta | No aplica a Shivo's hoy |


## Cómo es Fudo por dentro (visto el 26/12, solo lectura) y qué copiamos

Se pudieron ver Clientes, Proveedores, Gastos, Cobros, Indicadores (Ventas, Productos, Stock) y Cocina.
Las pantallas de **Productos, Ventas y Mesas** no se abrieron desde el navegador de la sesión (quedaban en blanco), así que esas se arman con el mismo criterio de las que sí se vieron y hay que compararlas con Fudo cuando haya capturas.

| En Fudo | En este sistema |
|---|---|
| Barra superior blanca con todas las secciones a la vista (íconos), sin menús escondidos | Igual: 14 secciones planas con ícono y nombre; se sacó el menú "Gestión" |
| Barra oscura debajo con las pestañas de cada sección | Igual (barra negra, pestaña activa en blanco) |
| Lista a la izquierda y panel a la derecha con el detalle; el alta y la edición se hacen en ese mismo panel, sin ventanas | Igual en Productos y Clientes; el resto de los formularios largos se abren como panel lateral |
| Filtros con título arriba, tarjetas de números, filas cebradas, la fila elegida en amarillo | Igual |
| Botón principal de color arriba a la derecha ("+ Nuevo …"), Cancelar / Crear abajo del panel | Igual (botón amarillo de la marca) |
| Indicadores con variación contra el período anterior | Reportes ahora la muestra |
| Alta de producto: nombre, precio, categoría y listo; los extras se suman en la misma pantalla | Producto nuevo en un solo panel: nombre, precio, categoría y "+ Agregar extra" (nombre y cuánto suma) ahí mismo; "Más datos" esconde lo avanzado |

## Toma de pedido y Stock (visto el 26/12, solo lectura)

**Toma de pedido** (como Fudo): tocar un producto lo suma al pedido al toque. Los extras y aclaraciones se agregan después, tocando el renglón (botón “＋ extra”). Solo se pregunta antes de sumar cuando hay una opción obligatoria (ej: carne o pollo en la milanesa).

**Stock de Fudo** (Indicadores → Stock):
- *Análisis de movimientos de inventario*: por ingrediente/producto → inventario inicial, compras, ventas, desperdicios, conteo de inventario, ajustes manuales, inventario final. Con filtro de período y buscador.
- *Análisis de consumo*: inventario final, consumo promedio por día, días restantes, fecha de quiebre, sugerencia de compra.
- *Desperdicios por motivo* y *por ingrediente*.
- En Fudo hay **ingredientes** (a-CARNE-120, a-CHEDDAR, a-PAN…) y **productos con stock directo** (bebidas y cervezas: cada venta descuenta 1). Cada ingrediente tiene stock, stock mínimo y control de stock sí/no.

**Cómo quedó en Morfi** (pestaña Stock): Existencias · Movimientos · Consumo · Desperdicios · Recetas · Lista de compras. El stock se descuenta al cerrar la venta, según la receta del producto y los extras que tengan ingrediente asignado.

Pendiente: las recetas de las hamburguesas (qué ingredientes lleva cada una). En Fudo están dentro de “Productos”, que no abre en la sesión de Claude.

## Migración de datos desde Fudo (26/12, solo lectura en Fudo)

Se copió a la base privada de Morfi (no al repo): carta y precios (63 precios actualizados, 26 productos nuevos, extras con sus precios), 40 ingredientes con stock y mínimo, **1.535 clientes** (1.607 fichas de Fudo; las repetidas con mismo teléfono y mismo nombre se unieron) con su historial de compras (cantidad, total gastado y última compra, que suman a las estadísticas y segmentos), 3 proveedores y los 22 gastos cargados en Fudo en diciembre.

- Los teléfonos quedan sin +54 ni 9; al tomar un pedido el cliente se reconoce por los últimos 8 dígitos, venga como venga escrito el número.
- Los clientes con descuento en Fudo (7) quedan con una nota "Descuento en Fudo: X%". Las cuentas corrientes de Fudo estaban todas en $0.
- No se copiaron: el historial de ventas (la pantalla de Ventas de Fudo no abre en la sesión de Claude), las recetas de cada producto ni el contenido de los grupos de modificadores (Fudo solo los referencia por id), ni usuarios/PIN.
- Medios de pago: los de Fudo (Efectivo, Qr, Transferencia, Online Rappi, Online Pedidos Ya, Efectivo Pedidos Ya, Tarjeta) ya están cubiertos por los de Morfi. Propina sugerida: 10 %, igual que Fudo.

## Pantallas copiadas de Fudo (26/12)
- **Productos**: barra oscura de categorías a la izquierda (con cantidad), tabla Cód. / Producto / Costo / Margen $ / Margen % / Markup % / Precio / ★, "Ordenar productos", "Modificar precios", "Cargar menú". Al tocar un producto se abre la ficha completa ("Producto: …"): Detalles (nombre, categoría, precio, costo calculado, área de impresión, código, activo), Venta (vender solo, tienda online/QR, favorito, precio libre, descripción), Receta (cant. neta, merma %, cant. bruta, costo, total) y Grupos modificadores (mín/máx + opciones con precio e ingrediente que descuenta).
- **Grupos modificadores**: tabla (nombre, productos, mín, máx) + detalle a la derecha.
- **Stock**: Control de stock (dos columnas Productos/Ingredientes con barra de estado y "disponibles", filtros por proveedor/categorías/estado, detalle a la derecha) y Movimientos de stock (fecha, evento, tipo, nombre, stock anterior/actual, diferencia, exportar CSV).
- Merma: la cantidad bruta (neta / (1 − merma)) es la que cuesta y descuenta stock.

## Tomar pedido como en Fudo (26/12 noche)
- Buscador grande arriba que busca en TODA la carta (sin tildes, varias palabras, nombre de categoría o código). ↑/↓ mueven, Enter agrega y deja el cursor listo para el próximo; Esc borra. Las categorías son pestañas y los productos una lista.
- Opciones con cantidad: cada opción de un grupo se puede elegir varias veces (Happy hour = 2 cervezas iguales, 4x3, salsas, extras). Tope total = máx del grupo; tope por opción = campo "máx." (como "cantidad máxima" de Fudo). El ticket y la comanda juntan: "2× American ipa".
- Opción con receta propia (`rec: [{ins, q}]`): descuenta varios ingredientes (Combo Duo → hamburguesas elegidas).
- Si lo único obligatorio es una elección simple (carne o pollo) se agrega con un toque.
- (26/12 noche) Las opciones ya NO abren una ventana: al sumar un producto con algo obligatorio, las opciones salen debajo del mismo renglón del ticket (chips con contador, sub-filas con − para sacar de a una). Se cierra solo cuando queda completo; "＋ extra" / tocar el renglón lo vuelve a abrir. Enviar a cocina y Cobrar no dejan pasar un producto con opciones sin elegir. En el celu salta al pedido y vuelve solo a la carta al completar.
- (26/12 noche) Ticket más limpio: solo Enviar a cocina y Cobrar grandes + Precuenta/Descuento; Nota, Mover/juntar (o Cliente) y Anular están en "Más ▾". Los renglones solo muestran "＋ extra" si el producto tiene extras.
- Cobro: solo los medios de un salón (Efectivo, Transferencia, Débito, Crédito, QR); los de PedidosYa/Rappi aparecen únicamente en pedidos de esa app; "Cuenta corriente" en "Otros". Efectivo ofrece "Paga con" (Justo/billetes) y calcula el vuelto. "Cerrar cuenta" se habilita cuando está todo cubierto (Enter cierra); "Dividir la cuenta" y "Guardar pago parcial" aparecen solo cuando hacen falta. Escape cierra cualquier ventana.
- Fudo (visto en solo lectura): abrir mesa pide Personas (obligatorio), etiqueta, cliente, comentario; Delivery en columnas Pendientes / En preparación / Listo con flecha para avanzar; "Mostrador express" = categorías en mosaicos de colores + buscador. Pendiente evaluar para Morfi.

## Pedidos / Caja / Cocina (26/12, noche)
- **Pedidos**: un solo botón "+ Nuevo pedido" (el canal se elige adentro con botones y se recuerda el último) y "⚡ Venta rápida" (= Mostrador express de Fudo: abre el ticket del mostrador vacío sin preguntar nada). Sin pedidos activos muestra un cartel en vez de columnas vacías. La columna "En camino" aparece solo si hay delivery. El botón de avanzar es siempre el principal; un pedido sin productos ofrece "Cargar productos". En celular las columnas se apilan (las vacías se ocultan).
- **Caja**: cobrar con la caja cerrada pide el efectivo inicial en el momento (sugiere el cambio que se dejó al cerrar) y sigue al cobro. El cierre muestra en vivo "Coincide / Faltan $X / Sobran $X" mientras se escribe el efectivo contado (no en arqueo ciego). "Cuentas abiertas" lleva al Salón.
- **Cocina**: "1 comanda" en singular, "↩" para volver una comanda lista a pendientes.
- Visto en Fudo (solo lectura): Ventas > Historial (filtros Estado/Tipo/Cam-Rep/Cliente/Medio de pago/Mesa/Facturación, lista con ID, hora inicio/cierre, estado, mesa, cliente, total), Arqueos de caja con pestañas Cajas / Conciliación, Reportes con Monitor de cocina (KDS) y Auditoría.

## Ventas / Compras / retoques (26/12, noche)
- **Ventas** (copia el Historial de Fudo): períodos Hoy / Ayer / 7 días / Este mes + rango propio (Desde → Hasta); buscador (cliente, mesa, producto, N°) y filtros Origen / Medio de pago / Mozo / Estado; el resumen (total, ventas, ticket promedio, por persona, anuladas) sigue a los filtros. Columnas: #, Inicio, Cierre, Estado, Origen, Mozo, Cliente, Detalle, Pago, Total. Incluye las "En curso" (no suman al total). Exportar baja lo filtrado.
- **Compras**: el insumo se busca escribiendo (campo con lista) y Enter avanza Insumo → Cantidad → $ total → agrega el renglón (antes Enter guardaba toda la compra a medias).
- Retoques: avatar de Personal centrado, espacio bajo el título de Ajustes, "En cocina" en Inicio, KPIs más compactos en celular.

## Mesa en un toque, productos en botones, comandas, KDS apagado (26/12)
- **Abrir mesa**: tocar una mesa libre crea la orden y entra directo a cargar (sin ventanita). Las personas son opcionales: botones 1-8 y 9+ arriba del ticket. Una mesa vacía se descarta sola al tocar "← Volver" (si venía de una reserva, esa reserva vuelve a "confirmada"). Doble toque no abre dos veces la misma mesa. "Nombre de la mesa" está en Más ▾.
- **Pantalla de pedido**: categorías siempre a la vista (columna a la izquierda, un color por categoría; en celular, fila con scroll) y productos como botones grandes con contador de lo cargado en esa tanda. "★ Frecuentes" = favoritos (Productos) + lo más vendido de las ventas cerradas recientes. Tocar suma 1; Enter en el buscador suma el primero. El scroll de la grilla y del ticket se conserva al rearmarse la pantalla (`data-keep`).
- **KDS (monitor de cocina)**: apagado por defecto (`settings.kds`, se prende en Ajustes → Venta). Apagado: no aparece Cocina en el menú, ni avisos, ni KPI en Inicio (muestra "Mesas abiertas"); `#cocina` redirige; enviar a cocina NO guarda documentos en `kds` y siempre imprime (aunque "imprimir comandas" esté apagado en el equipo).
- **Comanda impresa** (`comandaHTML`, CSS en `PRINT_CSS`): 80 mm, solo negro/blanco, `print-color-adjust:exact`. Estación + hora grandes, bloque negro con MESA 4 / #pedido, personas y mozo, "ADICIONAL · Comanda N" desde la 2ª tanda (`orders.rondas`), cantidad enorme (en negro si es 2 o más), aclaraciones y notas en recuadro, nota del pedido, pie con ítems y número de comanda. Los descuentos por promo no se imprimen en cocina.
- **Aún más simple (26/12 noche)**: al enviar la comanda de una **mesa** se vuelve sola al Salón (mostrador y delivery se quedan para cobrar). Aclaraciones rápidas: al tocar un renglón salen botones ("Sin cebolla", "Sin panceta", "Sin salsa", "Sin cheddar", "Sin vegetales", "Sin sal", "Para llevar") que se suman/sacan de la nota y salen en la comanda; la lista se edita en Ajustes → Venta (`settings.aclaraciones`). Los renglones sin opciones ofrecen "＋ aclaración". En pantallas táctiles los botones −/+ del ticket son más grandes (42 px).

## Salón estilo Fudo: plano plano + pedido al costado (26/12, 22:30)
Ivan: "en Fudo clickeo una mesa, se redondea, y me aparece lo que pidió así al costado… la que hiciste vos parece todo más lento. Copiá totalmente a Fudo y después pensamos mejoras."
- **Plano plano (2D) por defecto**: mesas cuadradas/redondas planas (verde libre, rojo ocupada, naranja pidió la cuenta, gris-azul reservada, anillo si lleva mucho tiempo) con personas y total. "Local 3D" y "Lista" siguen como opciones; "Editar plano" mantiene la pantalla de siempre. "Ir a mesa" (número + Enter) elige la mesa y cambia de zona.
- **Tocar una mesa = se marca (anillo amarillo) y el pedido aparece a la derecha** (`#salon/<mesa>`). No hay pantalla aparte ni "← Volver" (en celular sí: panel a pantalla completa con "← Mesas"). El pedido **se crea recién al cargar el primer producto/personas/nota** (`ensure()`); mirar mesas no crea nada, y si otro equipo ya abrió la mesa se reutiliza esa orden.
- **Panel** (copia del de Fudo): barra de color por estado con "MESA N" + ✓ cobrar + ✎ (menú Más), línea "3 personas · Salón · fecha hora · mozo" (personas = botones 1-8 solo si falta cargarlas), barra ADICIONAR con **＋ (carta completa por categorías)**, **buscador** con lista desplegable (Enter suma el primero) y **favoritos** como botones, renglones, total, Enviar a cocina / Cobrar / Precuenta / Descuento.
- **Desplegables dentro del renglón (como Fudo)**: cada producto con grupos opcionales (extras, acompañamiento, reemplazos) muestra debajo un desplegable por grupo ("--- EXTRAS ---", "--- ACOMPAÑAMIENTO ---"); al elegir se suma/reemplaza al toque, respeta topes y recargos. Lo obligatorio (carne o pollo, bebidas de Happy hour) se sigue resolviendo con botones que se abren solos. Lo ya enviado a cocina no muestra desplegables. Tocar el renglón abre los botones con contador de siempre.
- Después de **Enviar a cocina** la mesa queda marcada (se imprime igual) para poder seguir sumando; después de **Cobrar** vuelve a quedar sin selección. Mostrador y delivery siguen en pantalla completa (`#orden/<id>`); una mesa abierta que se abre por esa dirección redirige al salón.
- Diferencia conocida con Fudo: el plano de arranque tiene la mesa 8 en otro lugar (en Fudo está arriba a la derecha); se acomoda con "Editar plano". No hay "+ Añadir venta" (varias ventas por mesa) todavía.
- Pruebas: t_mesa 74, t_sel (desplegables) 18, más las 19 anteriores adaptadas; toque de mesa → panel ≈ 6 ms en la página.

## Salón: segunda pasada, copia fiel de Fudo (26/12, 23:50)
Ivan (con capturas): "hay cosas que no me gustan como las diseñaste, poco accesible y fácil de entender. Seguí mirando Fudo y copiate más… duplicalo y copiá todo, para después implementar nuestros cambios."
Fudo mirado de nuevo en solo lectura (no se tocó nada). Lo que se copió:
- **Mesas**: libre verde `#79df9d`/borde `#38ae93`, ocupada roja `#f15d64`/`#cc3333`, **cuenta pedida azul `#428df1`/`#4747b5`** (antes naranja), reservada gris-azul. Cada mesa muestra número grande + mozo + píldora blanca con personas; la elegida lleva anillo amarillo. Barra gris `#666` de zonas con contadores de colores por estado (ocupadas / cuenta pedida) y botón "≡" (editar plano). Selector Plano / 3D / Lista.
- **Panel derecho** (`.fx-side`, fondo `#f6f6f6`): barra oscura "Ir a mesa" arriba, cabecera de color por estado "MESA N", barra gris "VENTA 1" con ✓ y ✎ (menú: Editar venta / Mover venta / Anular venta), línea "**3 personas**, mozo, fecha hora" (tocar personas las cambia), barra gris "ADICIONAR" con ⚙ (mostrar favoritos / hora), fila con **＋** naranja + buscador + favoritos, lista de renglones, barra gris de Total, y al pie "% Aplicar descuento" y "Cerrar mesa N".
- **Mesa libre = formulario** (como Fudo): Personas con −/+, Cliente, Camarero (por defecto el que está logueado), Comentario y botón "Abrir mesa" (apagado hasta poner personas). Si hay una reserva para esa mesa, avisa y precarga nombre y personas. La orden se crea recién al tocar "Abrir mesa".
- **Productos**: un toque = una línea nueva con cantidad 1 (no se agrupan; cada unidad es su renglón, como Fudo). Los que tienen opciones salen en un **bloque amarillo** arriba del ticket con un desplegable por grupo ("--- EXTRAS ---"), fichas con ✕ de lo elegido y "＋ aclaración"; lo obligatorio que falta se marca ("Falta elegir…") y no deja enviar ni cobrar, pero **ya no abre una pantalla aparte**. Lo enviado pasa al ticket sin bloque amarillo. Renglón pendiente con franja naranja; ✕ saca la línea (pendiente sin preguntar; ya enviada pide motivo y queda en `bajas`).
- **＋ ADICIONAR** (ventana): categorías a la izquierda, productos con círculo contador y precio a la derecha, buscador arriba, Cancelar / Continuar (N). Tocar suma uno, el − saca uno; Enter en el buscador suma el primero.
- **Celular**: sin mesa elegida solo se ve el plano; al elegir una, el panel ocupa toda la pantalla con "‹ Mesas".

**Diferencias con Fudo que quedaron a propósito o pendientes**
- ~~Fudo no tiene botón "Enviar a cocina"~~: sí tiene, se llama **"Confirmar pedido"** y la comanda sale al tocarlo, después de tomarle el pedido al cliente (Ivan, 29/12). En Morfi el botón de abajo del panel dice igual: "Confirmar pedido (N)" (solo aparece si hay algo pendiente).
- El ✓ de la barra VENTA se mapeó a "pedir la cuenta" (precuenta): el significado real en Fudo no está verificado.
- Sin implementar todavía: "+ Añadir venta" (varias ventas en una mesa), "Mover productos" y "Etiqueta de venta".
- Pruebas: 20 scripts de punta a punta (t_mesa 85, t_sel 22, t_order 58, t_fudo 28, t_flow 22, etc.), todos en verde.

## Salón: el 3D es el local real + mesas extra 6 y 8 (27/12 noche)
- **Vista "3D"** del salón (ADENTRO + AFUERA) = maqueta en perspectiva del local de Tinogasta 3239, armada con la foto de la cámara de Ivan (`local3d.js`). Piso de tablones gris, pared derecha blanca con mural y banco, pared izquierda negra con neón "SHIVO'S" y azulejos cerca de la puerta, fondo amarillo, exhibidora/caja, heladera Coca, parlante, mostrador amarillo, sillas Tolix amarillas y negras. La vereda (mesas 9, 10, 11) está al frente, del otro lado de la vidriera.
- Las medidas son aproximadas (Ivan: "las medidas no importan"). TAKE AWAY y cualquier zona que no tenga el local armado siguen con el 3D isométrico viejo (`arScene`).
- Mesas libres = negras (como las reales). Ocupadas con color de estado: amarillo ocupada, azul cuenta pedida, gris azulado reservada; aro que pulsa si pasaron más de 45 min o pidieron la cuenta; se ven los comensales sentados.
- **Mesas dobles**: 1, 2, 3 y 19 son dos mesas cuadradas juntas. La 4 es rectangular, la 5 cuadrada, la 7 chica.
- **Mesa 6 y mesa 8 no existen hasta armarlas**: salen de separar una doble (1, 2, 3 o 19). Botón **＋ Mesa** (barra de zonas, arriba del plano/3D) → elegir de cuál doble sacarla → queda armada y abre su formulario. Se guarda en `settings.extras = [{ n, from }]`.
  - En el plano plano las que no están armadas se ven fantasma (guiones, "＋ armar"); tocarlas o escribir "8" en "Ir a mesa" pide de cuál doble sacarla.
  - Una venta abierta en una extra que no está armada la dibuja igual (se arma sola para mostrarla).
  - En la mesa libre aparece **"Juntar de nuevo con la mesa X"** para deshacer la separación.
  - La Lista no muestra las no armadas.
- Pendiente: ver con Ivan qué detalles de la maqueta no coinciden con el local real.

## Mostrador y delivery con el mismo panel del salón (29/12)
Ivan: seguir con "Mostrador y delivery con el panel del salón". La comanda sale al tocar **Confirmar pedido**.
- **Pedidos** ahora es como el Salón: barra gris con "PEDIDOS" (contador), "⚡ Venta rápida" y "＋ Nuevo pedido"; el tablero (Nuevos / En preparación / Listos / En camino, más los pedidos online por aceptar) queda a la izquierda y a la derecha el panel. Sin pedido elegido, la derecha dice "Elegí un pedido" y tiene "Ir a pedido" (Enter: por número, nombre, teléfono, dirección o N° de app).
- **Tocar una tarjeta** abre ese pedido en el panel (`#orden/<id>`) sin salir de la pantalla; la tarjeta elegida lleva el aro amarillo y se actualiza sola al cargar. En el celu se ve el tablero o el panel (nunca los dos), con "‹ Pedidos" para volver.
- **El panel es el mismo de las mesas** (`orderUI`, modo `BOARD`): cabecera con "MOSTRADOR #N" / "TELÉFONO/WHATSAPP #N" / "PEDIDOSYA #N" y la etapa (Nuevo, En preparación, Listo, En camino), barra VENTA con ✎ (Cliente y envío, Nota del pedido, Anular venta), línea con cliente · canal · mozo · fecha, y debajo teléfono, dirección, zona y envío; ADICIONAR con ＋, buscador, favoritos, bloque amarillo de desplegables, una línea por unidad, total (con Envío) y al pie **Confirmar pedido (N)**, "% Aplicar descuento" y **Cobrar $X**. No tiene personas ni precuenta (son de mesa). Tocar el nombre abre "Datos del cliente" con el envío.
- **Después de Confirmar pedido** sale la comanda, el pedido pasa a "En preparación" y el panel sigue abierto para cobrar. Después de **Cobrar** se vuelve al tablero.
- **Un pedido vacío no deja rastro**: si no tiene productos, cliente, N° de app, nota ni pagos y te vas (otra pestaña del menú, otra tarjeta, "Pedidos", "Venta rápida"), se borra solo (`dropIfEmpty`, `ordWatch`). Un delivery con cliente pero sin productos queda en el tablero con "Cargar productos →".
- Los pedidos **ya cerrados** (cobrados, desde Ventas) siguen en pantalla completa con "Reimprimir ticket" y "Reabrir".
- El menú de arriba marca "Pedidos" (antes marcaba "Salón") cuando se está en un pedido de mostrador o delivery.
- Pruebas: `t_board` (35), `t_order` reescrito para el panel (48), y adaptados `t_ped`, `t_ux`, `t_flow`.

## Un solo ítem "Salón" con pestañas, como Fudo (29/12)
Fudo agrupa lo que se atiende en el momento en un solo ítem del menú con una barra oscura: **Mesas | Delivery | Mostrador | Mostrador express | Reservas**. Morfi hace lo mismo:
- Menú: `Salón` (con aviso rojo si hay pedidos online por aceptar). Ya no hay "Pedidos" ni "Reservas" sueltos. La barra de pestañas (`.grpbar`) aparece en esas 5 rutas y en `#orden/<id>` (marca Delivery, Mostrador o Express según el pedido).
- Rutas: `#salon`, `#delivery`, `#mostrador`, `#express`, `#reservas`. El viejo `#pedidos` redirige a Delivery (o a Mostrador si lo único pendiente es un retiro).
- Permisos: no cambian. `delivery`, `mostrador` y `express` usan el permiso `pedidos` (`ROUTE_PERM` en core.js); cada pestaña se muestra solo si el rol tiene su permiso, y con una sola pestaña no se dibuja la barra.
- **Delivery** (copia de Fudo): tablas apiladas PENDIENTES (pedidos online por aceptar: Rechazar / Aceptar, el detalle se despliega al tocar la fila) → EN PREPARACIÓN (naranja, con "Hace N min.") → LISTO PARA ENTREGAR (azul) → EN CAMINO (verde, solo si hay). La flecha azul avanza la etapa (pide repartidor al despachar). "＋ Nuevo pedido" abre el alta con los canales de reparto.
- **Mostrador**: PENDIENTE (retiros online) / EN CURSO / A ENTREGAR / CERRADAS (ÚLTIMAS 5), con "Buscar por etiqueta". "＋ Nuevo pedido" abre el ticket vacío al toque.
- **Mostrador express**: venta al paso. Izquierda: buscador, categorías como botones de colores (Favoritos primero) y productos; derecha: el mismo panel de venta. Tocar un producto lo suma (sin pasos de más). "Confirmar pedido" manda la comanda; "Cobrar" cierra la venta en el acto. Cada cajero tiene su venta express abierta (se crea al entrar y se descarta si se va sin cargar nada); "＋ Nuevo pedido" deja la actual abierta (queda en Mostrador › En curso) y empieza otra.
- Click en una fila abre el panel de la derecha (el de siempre) y la lista queda a la izquierda con la fila marcada.

## 3D "Desde la caja" (29/12)
El plano 3D de "El local" dejó de ser una maqueta que se gira: es una vista en perspectiva como si la compu tuviera una cámara trasera apuntando al salón desde la caja (`local3d.js`, modo `cam`, parámetros en `Local3D.HOME`: posición, giro, inclinación y apertura).
- Se arrastra (o flechas ◀ ▶) para mirar a los costados (±125°); "Centrar" vuelve a la posición de la caja. El giro se recuerda.
- Las mesas se pintan con los mismos colores que el plano plano (libre / ocupada / cuenta / reservada); tocar una mesa abre su pedido. Las mesas que quedan fuera de cuadro aparecen como etiquetas ◀ / ▶.
- De noche (20 a 7 h) cambia el cielo y la calle. Pruebas: `t_cam` (26).

## Ventas como Fudo (29/12)
Ventas es un solo ítem con 4 pestañas (barra oscura) y, en las 4, lista a la izquierda y **panel de detalle a la derecha** (en el celu el detalle reemplaza a la lista, con flecha para volver). Código: `v-gestion.js` (`VIEWFN.ventas`, `vHist`, `vMov`, `vArq`, `vDesc`); estilos `.vd*` / `.dp-*` / `.vsum`.
- **Historial**: período (Hoy / Ayer / 7 días / Este mes / Mes anterior + fechas), filtros Turno · Estado · Tipo de venta · Cam/Rep · Medio de pago · Mesa + buscador. Resumen: Ventas, Promedio por venta, Personas, Promedio por persona, Total y "MÁS INFO" (por medio, por tipo, descuentos, propinas, envíos, anuladas). Panel VENTA: hora inicio/cierre, creada por, cerrada por (`cerroPor`, se guarda al cobrar), tipo, estado, mesa, personas, camarero, ADICIONES, total, PAGOS, PROPINAS; botones imprimir ticket y abrir la venta. Se puede abrir o cerrar caja desde acá. Falta la facturación (hasta ARCA).
- **Movimientos de caja**: ingresos y retiros/gastos en efectivo; "+ Nuevo movimiento" (global `movCaja`) deja elegir el tipo y, si es un gasto, la categoría: se crea el gasto enlazado (`moveId` ↔ `gastoId`; borrar uno borra el otro).
- **Arqueos de caja**: cada caja con $ Sistema, $ Usuario y diferencia; la abierta se cierra desde el panel (global `cerrarCajaDlg`, con arqueo ciego); la cerrada muestra el resumen imprimible.
- **Descuentos**: ventas con descuento (valor, motivo, quién lo aplicó, monto descontado).
- Pruebas: `t_ventas` (34), `t_ventas2` (28).

## Gastos como Fudo (29/12)
El ítem del menú pasa a llamarse **Gastos** (ruta `#compras`, sin cambios) con pestañas **Gastos | Categorías de gastos | Compras | Proveedores**. Código: `v-admin.js` (`VIEWFN.compras`, `gHist`, `editGasto`, `importGastos`, `gCatsTab`, `gComprasTab`, `gProvsTab`).
- **Gastos**: interruptor Arqueo / Fecha (por caja o por período); "Tipo de fecha" (del gasto o de registro); filtros Proveedor · Categoría · Medio de pago · Tipo de comprobante + buscador; Registros y Total (+ "MÁS INFO" por categoría y medio); tabla Fecha de registro, Fecha, Proveedor, Categoría, Comentario, Importe; panel GASTO (creado por, fechas, importe, proveedor, categoría, comentario, MÁS DATOS con tipo y N° de comprobante, PAGOS, DETALLE DE MERCADERÍA, borrar y editar). Exportar e Importar CSV (importes y fechas en formato argentino, categorías nuevas se agregan solas).
- **Nuevo gasto**: Fecha*, Importe*, Proveedor, Categoría, Comentario, Más datos (comprobante), **Pagos** (uno o varios; deben sumar el importe; "Usar en arqueo" para efectivo, que crea el egreso en la caja abierta y lo mantiene al editar) y Detalle de mercadería. Modelo nuevo: `creado`, `pagos[{medio,monto,caja}]`, `comp{tipo,num}`, `items[{n,qty,p}]`, `cajaId`, `moveId`; los gastos viejos (un solo `medio`) se leen igual.
- **Categorías de gastos**: alta, renombrar (actualiza los gastos) y borrar si no se usa; es la misma lista de Ajustes.
- Falta: "Subir comprobante" con lectura automática (IA).
- Pruebas: `t_gastos` (46); `t_compra` ahora entra por la pestaña Compras.

## 3D "Vista general" (29/12, tarde)
- Ivan: la vista "Desde la caja" quedaba muy apretada; quiere el mapa grande, realista **y** con lo de plano (todas las mesas a la vista). Ahora la vista 3D abre en **Vista general** (cámara `mode:'top'` en `local3d.js`, preset `Local3D.TOP`): el local real (piso, paredes, muebles, mural) visto desde arriba en perspectiva, con las paredes cercanas bajadas a un borde bajo para que se vea todo, todas las mesas con etiqueta (nunca como aviso al costado) y el mapa ocupando todo el ancho/alto disponible.
- Botones arriba a la derecha del mapa: **Vista general | Desde la caja** (se guarda en `local.get('l3View')`) y **↻ Girar** (cuartos de vuelta 90 → 180 → −90 → 0, guardado en `l3Top`; en el celu el plano es vertical y Girar alterna 0/180).
- No se arrastra en la vista general (solo tocar una mesa). La leyenda de colores va encima del mapa (`.ar-leg`).
- Clase del contenedor: `.ar.real.cam.ovw` (ojo: NO llamarla `.top`, choca con la barra superior `.top`). Tests: `t_top.py` (36 checks) y `t_cam.py` (ahora entra primero a "Desde la caja").
