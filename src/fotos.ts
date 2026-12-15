// Reduce una foto de la cámara antes de guardarla.
// Una foto de celular pesa 3–6 MB; aquí se achica a máximo 1600 px de lado
// y se guarda como JPEG de calidad 70%, que queda en unos 200–400 KB.
const LADO_MAXIMO = 1600;
const CALIDAD = 0.7;

export async function comprimirFoto(archivo: File): Promise<{ imagen: Blob; ancho: number; alto: number }> {
  // createImageBitmap respeta la orientación de la foto (vertical/horizontal)
  const bitmap = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  const ancho = Math.round(bitmap.width * escala);
  const alto = Math.round(bitmap.height * escala);

  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  lienzo.getContext("2d")!.drawImage(bitmap, 0, 0, ancho, alto);
  bitmap.close();

  const imagen = await new Promise<Blob>((ok, falla) =>
    lienzo.toBlob((b) => (b ? ok(b) : falla(new Error("no se pudo comprimir la foto"))), "image/jpeg", CALIDAD),
  );
  return { imagen, ancho, alto };
}
