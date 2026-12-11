#!/bin/sh
# Copia la base de datos "rastro" del MongoDB de Docker (el de clase) a Atlas.
# Uso: sh scripts/copiar-a-atlas.sh   (te pide la dirección de Atlas, sin enseñarla)
cd "$(dirname "$0")/.." || exit 1
LOCAL=$(grep '^MONGODB_URI=' .env | cut -d= -f2-)
printf "Pega tu dirección de Atlas (no se verá al pegarla) y pulsa Enter: "
stty -echo; read -r ATLAS; stty echo; echo
docker start mongodb-practica >/dev/null || exit 1
echo "Copiando..."
docker exec mongodb-practica sh -c 'mongodump --quiet --uri "$1" --db rastro --archive | mongorestore --quiet --uri "$2" --drop --archive' sh "$LOCAL" "$ATLAS" || { echo "Ha fallado la copia."; exit 1; }
echo "Hecho. Lo que hay ahora en Atlas:"
docker exec mongodb-practica mongosh "$ATLAS" --quiet --eval 'const d=db.getSiblingDB("rastro"); d.getCollectionNames().forEach(c=>print("  " + c + ": " + d[c].countDocuments()))'
