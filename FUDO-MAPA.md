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
