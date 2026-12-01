import { Router } from "express";
import { ObjectId } from "mongodb";
import type { Filter } from "mongodb";
import { listingsCollection } from "../db";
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

export default router;
