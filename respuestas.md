# Respuestas — API de Rastro

## Ejercicio 0

Línea importante del error al hacer `git push` directamente a `main`:

```text
remote: error: GH013: Repository rule violations found for refs/heads/main.
```

GitHub rechaza el push porque el ruleset `proteger-main` obliga a cambiar `main` mediante una pull request con los checks en verde.

## Pregunta 1

Con MongoDB parado recibo un `500` con `{ "error": "Error interno del servidor" }`. Ha respondido el middleware de errores (el bloque 5 de `index.ts`): el `ping` a MongoDB falla, Express 5 pasa ese error al middleware y este responde un mensaje genérico sin enseñar los detalles internos.

## Pregunta 2

Todo lo que llega en una URL es texto, así que `req.query` es `{ price: "380" }` y MongoDB busca el texto `"380"`, mientras que en la base de datos el precio es el número `380`. Como `"380"` y `380` no son iguales, no encuentra nada.

## Pregunta 3

Porque esos campos los decide la API, no el cliente: un anuncio nuevo siempre empieza `AVAILABLE` y con 0 visitas. Si no los ignorara, alguien podría publicar un anuncio con miles de visitas falsas para salir más arriba, o crearlo directamente como `SOLD` o `RESERVED` saltándose el proceso de venta.

## Pregunta 4

No. La copia de la oferta guarda el precio que tenía el anuncio cuando Sara ofertó, y ese dato histórico debe seguir siendo 380 € para saber en qué condiciones hizo su oferta; el precio actual siempre se puede consultar en el propio anuncio.

## Pregunta 5

Porque la petición está bien hecha (ids válidos, cantidad correcta, el anuncio y el comprador existen): el problema no es lo que envía el cliente, sino el estado actual del anuncio, que ya está vendido. `400` es para peticiones mal formadas y `409` para peticiones correctas que chocan con el estado del recurso.

## Pregunta 6

MongoDB comprueba por mí los índices únicos, por ejemplo que no haya dos usuarios con el mismo `email`, y genera el `_id` de cada documento. En cambio, he tenido que comprobar yo en el código que las referencias existen (que el `sellerId` de un anuncio nuevo es un usuario real) y que los tipos son correctos (que `price` es un número y no el texto `"75"`), porque MongoDB guardaría ambos sin quejarse.
