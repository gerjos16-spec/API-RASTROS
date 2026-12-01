import { Router } from "express";
import { ObjectId } from "mongodb";
import { listingsCollection, offersCollection, usersCollection } from "../db";
import type { Offer } from "../types";

const router = Router();

// ---------- POST /api/offers (hacer una oferta) ----------
router.post("/", async (req, res) => {
  const body = req.body ?? {};

  // 1. Formato de los dos ids que llegan en el body
  if (typeof body.listingId !== "string" || !ObjectId.isValid(body.listingId)) {
    res.status(400).json({ error: "listingId no tiene un formato válido" });
    return;
  }
  if (typeof body.buyerId !== "string" || !ObjectId.isValid(body.buyerId)) {
    res.status(400).json({ error: "buyerId no tiene un formato válido" });
    return;
  }

  // 2. amount tiene que ser un número mayor que 0 (aquí 0 no vale, a diferencia del precio)
  if (typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0) {
    res.status(400).json({ error: "amount tiene que ser un número mayor que 0" });
    return;
  }

  // 3. El anuncio tiene que existir. Es 400 porque el id viene en el body, no en la ruta.
  const listing = await listingsCollection().findOne({ _id: new ObjectId(body.listingId) });
  if (!listing) {
    res.status(400).json({ error: "No existe ningún anuncio con ese listingId" });
    return;
  }

  // 4. El comprador tiene que existir
  const buyer = await usersCollection().findOne({ _id: new ObjectId(body.buyerId) });
  if (!buyer) {
    res.status(400).json({ error: "No existe ningún usuario con ese buyerId" });
    return;
  }

  // 5. La petición está bien hecha, pero choca con el estado del anuncio: 409
  if (listing.status !== "AVAILABLE") {
    res.status(409).json({ error: `No se puede ofertar: el anuncio está ${listing.status}` });
    return;
  }

  // Construimos la oferta campo a campo, con las copias (desnormalización)
  // del anuncio y del comprador tal y como están ahora
  const newOffer: Offer = {
    amount: body.amount,
    status: "PENDING",
    createdAt: new Date(),
    listing: { id: listing._id, title: listing.title, price: listing.price },
    buyer: { id: buyer._id, name: buyer.name },
  };

  const result = await offersCollection().insertOne(newOffer);

  res.status(201).json({ _id: result.insertedId, ...newOffer });
});

export default router;
