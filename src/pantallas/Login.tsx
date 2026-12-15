// Pantalla de inicio de sesión con correo y contraseña (Supabase Auth).
// Las cuentas las crea el administrador; aquí no hay "registrarse".
import { useState, type FormEvent } from "react";
import { supabase } from "../supabase";

export default function Login() {
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault(); // evita que el navegador recargue la página
    setEnviando(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
    if (error) setError(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos" : error.message);
    setEnviando(false);
    // Si entra bien, App.tsx detecta la sesión nueva y cambia de pantalla solo.
  }

  return (
    <form className="tarjeta login" onSubmit={entrar}>
      <h1>Captura de campo</h1>
      <label>
        Correo
        <input type="email" autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} required />
      </label>
      <label>
        Contraseña
        <input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
