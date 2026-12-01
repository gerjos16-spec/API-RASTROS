import { Router } from "express";
import { ObjectId } from "mongodb";
import type { Filter } from "mongodb";
import { listingsCollection, offersCollection, usersCollection } from "../db";
import type { Listing } from "../types";

const router = Router();

// Lo que se enseña de cada anuncio en un listado
const LIST_FIELDS = { title: 1, price: 1, category: 1, city: 1, status: 1 };

// ---------- GET /api/listings (listado con filtros opcionales) ----------
// Ejemplo: /api/listings?category=Cars&city=Valencia&maxPrice=5000
router.get("/", async (req, res) => {
  // Construimos el filtro a mano: nunca pasamos req.query tal cual a MongoDB
  const filter: Filter<Listing> = {};

  if (typeof req.query.category === "string") {
    filter.category = req.query.category;
  }

  if (typeof req.query.city === "string") {
    filter.city = req.query.city;
  }

  if (req.query.maxPrice !== undefined) {
    // Todo lo que llega en la URL es texto: "400" hay que convertirlo al número 400.
    // Si llega dos veces (?maxPrice=1&maxPrice=2) es un array y Number() da NaN.
    // Si llega vacío (?maxPrice=) Number("") da 0, así que también lo rechazamos.
    const maxPrice = Number(req.query.maxPrice);
    if (req.query.maxPrice === "" || Number.isNaN(maxPrice)) {
      res.status(400).json({ error: "maxPrice tiene que ser un número" });
      return;
    }
    filter.price = { $lte: maxPrice };
  }

  const listings = await listingsCollection()
    .find(filter)
    .project(LIST_FIELDS)
    .sort({ publishedAt: -1 })
    .toArray();

  res.json(listings);
});

// ---------- GET /api/listings/:id (ficha) ----------
router.get("/:id", async (req, res) => {
  // 1. ¿El id tiene formato de ObjectId? Si no, la petición está mal hecha: 400
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: "El id no tiene un formato válido" });
    return;
  }

  // 2. Sumar 1 a las visitas y devolver el anuncio ya actualizado, en una sola operación
  const listing = await listingsCollection().findOneAndUpdate(
    { _id: new ObjectId(req.params.id) },
    { $inc: { views: 1 } },
    { returnDocument: "after" },
  );

  // 3. Si no ha encontrado ninguno, el id de la ruta no existe: 404
  if (!listing) {
    res.status(404).json({ error: "No existe ningún anuncio con ese id" });
    return;
  }

  res.json(listing);
});

// Comprueba que un valor es un texto con algo dentro (no vale "" ni "   ")
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

// Comprueba que un valor es un precio válido: un número (no un texto) y >= 0.
// Number.isFinite descarta también NaN e Infinity.
function isValidPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

// ---------- GET /api/listings/:id/offers (ofertas de un anuncio) ----------
router.get("/:id/offers", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: "El id no tiene un formato válido" });
    return;
  }

  const listingId = new ObjectId(req.params.id);

  // Primero comprobamos que el anuncio existe: si no, 404 (el id viene en la ruta).
  // Sin esto, un anuncio inexistente y uno sin ofertas responderían igual: [].
  // Usamos findOne (no findOneAndUpdate) para no sumar una visita.
  const listing = await listingsCollection().findOne({ _id: listingId }, { projection: { _id: 1 } });
  if (!listing) {
    res.status(404).json({ error: "No existe ningún anuncio con ese id" });
    return;
  }

  // Las ofertas guardan el id del anuncio en listing.id
  const offers = await offersCollection().find({ "listing.id": listingId }).sort({ createdAt: -1 }).toArray();

  res.json(offers);
});

// ---------- POST /api/listings (publicar un anuncio) ----------
router.post("/", async (req, res) => {
  // Si no llega body (falta Content-Type: application/json), req.body es undefined
  const body = req.body ?? {};

  // 1. Campos de texto obligatorios
  for (const field of ["title", "description", "category", "city"]) {
    if (!isNonEmptyString(body[field])) {
      res.status(400).json({ error: `${field} es obligatorio y tiene que ser un texto no vacío` });
      return;
    }
  }

  // 2. El precio tiene que ser un número >= 0 ("75" como texto no vale)
  if (!isValidPrice(body.price)) {
    res.status(400).json({ error: "price es obligatorio y tiene que ser un número mayor o igual que 0" });
    return;
  }

  // 3. attributes es opcional, pero si llega tiene que ser un objeto (no un array ni null)
  const attributes = body.attributes ?? {};
  if (typeof attributes !== "object" || attributes === null || Array.isArray(attributes)) {
    res.status(400).json({ error: "attributes tiene que ser un objeto" });
    return;
  }

  // 4. sellerId: primero el formato...
  if (typeof body.sellerId !== "string" || !ObjectId.isValid(body.sellerId)) {
    res.status(400).json({ error: "sellerId no tiene un formato válido" });
    return;
  }

  // ...y después que existe. MongoDB no comprueba las referencias: lo hacemos nosotros.
  // Es 400 (no 404) porque el id viene en el body, no en la ruta.
  const seller = await usersCollection().findOne({ _id: new ObjectId(body.sellerId) });
  if (!seller) {
    res.status(400).json({ error: "No existe ningún usuario con ese sellerId" });
    return;
  }

  // 5. Construimos el anuncio campo a campo. Nunca guardamos req.body tal cual:
  //    status, publishedAt, views y photos los pone la API, no el cliente.
  const newListing: Listing = {
    title: body.title.trim(),
    description: body.description.trim(),
    price: body.price,
    category: body.category.trim(),
    status: "AVAILABLE",
    city: body.city.trim(),
    publishedAt: new Date(),
    views: 0,
    // Desnormalización: copiamos el nombre del vendedor dentro del anuncio
    seller: { id: seller._id, name: seller.name },
    photos: [],
    attributes,
  };

  const result = await listingsCollection().insertOne(newListing);

  res.status(201).json({ _id: result.insertedId, ...newListing });
});

// ---------- PATCH /api/listings/:id (cambiar el precio) ----------
router.patch("/:id", async (req, res) => {
  // 1. Formato del id de la ruta
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: "El id no tiene un formato válido" });
    return;
  }

  // 2. Solo se puede cambiar el precio; cualquier otro campo del body se ignora
  const price = req.body?.price;
  if (!isValidPrice(price)) {
    res.status(400).json({ error: "price es obligatorio y tiene que ser un número mayor o igual que 0" });
    return;
  }

  // 3. $set cambia solo price; el resto del documento queda igual
  const listing = await listingsCollection().findOneAndUpdate(
    { _id: new ObjectId(req.params.id) },
    { $set: { price } },
    { returnDocument: "after" },
  );

  if (!listing) {
    res.status(404).json({ error: "No existe ningún anuncio con ese id" });
    return;
  }

  res.json(listing);
});

// ---------- DELETE /api/listings/:id (borrar) ----------
router.delete("/:id", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: "El id no tiene un formato válido" });
    return;
  }

  const result = await listingsCollection().deleteOne({ _id: new ObjectId(req.params.id) });

  // deletedCount es 0 si no había ningún documento con ese _id
  if (result.deletedCount === 0) {
    res.status(404).json({ error: "No existe ningún anuncio con ese id" });
    return;
  }

  // 204: borrado, sin body
  res.status(204).end();
});

export default router;
