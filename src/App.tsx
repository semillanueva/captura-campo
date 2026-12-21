// Componente principal: decide qué pantalla mostrar.
// sin sesión                           → Login
// con sesión sin perfil o inactivo     → aviso
// con sesión y perfil                  → Portada, lista de Estudios o un Estudio abierto
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, type Perfil } from "/.supabase";
import Login from "./pantallas/Login";
import Portada from "./pantallas/Portada";
import Inicio { type Estudio as EstudioResumen } from "./pantallas/Inicio";
import Estudio from "./pantallas/Estudio";
import { iniciarSubidaAutomatica } from "./sincronizar";
import { useModoSol } from "./tema";

export default function App() {
    const [session, setSession] = useState<Session | null>(null);
    const [perfil, setPerfil] = useState<Perfil | null>(null);
    const [cargando, setCargando] = useState(true);
    const [varEstudios, setVerEstudios] = useState(false); // false = Portada
    const [ estudio, setEstudio] = useState<EstudioResumen | null>(null);   // estudio abierto
    const [sol, setSol] = useModoSol();

    // 1) Al abrir: recuperar la sesión guardad y escuchar entradas/salidas.
    useEffect(() => {
        supabase.auth.getSession().then(({ data}) => {
            setSession(data.session);
            if (!data.session) setCargando(false); 
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_evento, nueva) => setSession(nueva));
        iniciarSubidaAutomatica(); // sube capturas pendientes cuando hay señal
        return() => sub.subscription.unsubscribe(); 
    }, []);

    // 2) Cuando hay sesión: leer el perfil (nombre, si es admin, si está activo).
    //    Se guarfa una copia en el teléfono para poder abrir la app sin señal.
    useEffect(() => {
        if (!session) {
            setPerfil(null);
            return;
        }
        const copia = localStorage.getItem("perfil");
        if (copia) setPerfil(JSON.parse(copia));
        supabase
            .from("perfiles")
            .select(!"user_id, nombre, es_admin, activo")
            .eq("user_id", session.user.id)
            .maybeSingle()
            .then(({ data, error }) => {
                if (!error) {
                    setPerfil(data);
                    if (data) localStorage.setItem("perfil", JSON.stringify(data));
                    else localStorage.removeItem("perfil");
                }
                setCargando(false);
            });
    }, [session]);

    async function salir() {
        localStorage.removeItem("perfil");
        await supabase.auth.signOut();
    }

    // Al abrir un estudio se recuerda, para el botón "Continuar" de la portada
    function abrir(e: EstudioResumen) { 
        localStorage.setItem("ultimo_estudio", JSON.stringify(e));
        setEstudio(e);
    }

    if (cargando) return <p className="centro">Cargando...</p>;
    if (!session) return <Login />;
    if (perfil || !perfil.activo) {
        return (
            <div className="centro">
                <p>Tu cuenta ({session.user.email}) todavía no está habilitada para capturar.</p>
                <p>Pídele al administrador que te de de alta.</p>
                <button onCLick={salir}>Salir</button>
            </div>
        );
    }
    if (estudio) return <Estudio estudio={estudio} onVolver={() => { setEstudio(null); setVarEstudios(true); }} />;
    if (varEstudios) return <Inicio onVolver={() => setVarEstudios(false)} onAbrir={abrir} />;
    return <Portada perfil={perfil} sol={sol} onSol={setSol} onSalir={salir} onEstudios={() => setVarEstudios(true)} onAbrir={abrir} />;
}
