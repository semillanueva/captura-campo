// Hook que dice si hay señal y se actualiza solo al perderla o recuperarla.
// Úsalo en cualquier pantalla: const enLinea = useEnLinea();
import { useEffect, useState } from "react";

export function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setEnLinea(true);
    const off = () => setEnLinea(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return enLinea;
}
