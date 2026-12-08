import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { apiLogin } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const { sesion, entrar } = useAuth();
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);

  if (sesion) {
    return <Navigate to="/" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje('');
    setCargando(true);

    try {
      const respuesta = await apiLogin(usuario, contrasena);
      entrar({ token: respuesta.token, usuario: respuesta.usuario });
      navigate('/', { replace: true });
    } catch (error) {
      const msg = (error as Error).message;
      setMensaje(msg);
      if (msg.toLowerCase().includes('bloqueado')) {
        setBloqueado(true);
      }
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="login-card card">
        <div className="login-head">
          <span className="brand-logo" aria-hidden="true">
            <GraduationCap size={42} strokeWidth={1.8} />
          </span>
          <h1>Registro de Estudiantes</h1>
          <p>Educación Especial · Centro Educativo Especial</p>
          <small>Inicie sesión para acceder al sistema</small>
        </div>

        <form onSubmit={handleLogin}>
          <div className="field">
            <label>USUARIO</label>
            <input
              type="text"
              placeholder="Ingrese su usuario"
              value={usuario}
              disabled={bloqueado || cargando}
              onChange={(e) => setUsuario(e.target.value)}
            />
          </div>

          <div className="field">
            <label>CONTRASEÑA</label>
            <input
              type="password"
              placeholder="Ingrese su contraseña"
              value={contrasena}
              disabled={bloqueado || cargando}
              onChange={(e) => setContrasena(e.target.value)}
            />
          </div>

          {mensaje && <div className="alert error">{mensaje}</div>}

          <button type="submit" className="btn primary login-btn" disabled={cargando || bloqueado}>
            {cargando ? 'Verificando…' : 'Iniciar Sesión'}
          </button>
        </form>

        <div className="login-ayuda">
          <strong>Usuarios de prueba</strong>
          <code>jairo / Flores2026</code>
          <code>mauricio / Alanes2026</code>
          <code>rodrigo / Juaniquina2026</code>
        </div>
      </div>
    </div>
  );
}