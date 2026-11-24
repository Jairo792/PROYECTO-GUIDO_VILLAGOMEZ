import { useEffect, useState } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import {
  CalendarDays,
  ClipboardCheck,
  Database,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Lista from './pages/Lista';
import Detalle from './pages/Detalle';
import Formulario from './pages/Formulario';
import Dashboard from './pages/Dashboard';
import Busqueda from './pages/Busqueda';
import Login from './pages/Login';
import Usuarios from './pages/Usuarios';
import Horarios from './pages/Horarios';
import Respaldo from './pages/Respaldo';
import Admisiones from './pages/Admisiones';
import { useAuth } from './auth/AuthContext';

type Tema = 'claro' | 'oscuro';

const CLAVE_TEMA = 'cee-tema';

function temaInicial(): Tema {
  const guardado = localStorage.getItem(CLAVE_TEMA);
  if (guardado === 'oscuro' || guardado === 'dark') return 'oscuro';
  if (guardado === 'claro' || guardado === 'light') return 'claro';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'oscuro'
    : 'claro';
}

function IconoSombrero() {
  return <GraduationCap size={18} strokeWidth={1.8} aria-hidden="true" />;
}

const claseNav = ({ isActive }: { isActive: boolean }) =>
  `nav-link${isActive ? ' active' : ''}`;

// Los guardas de ruta viven fuera de App a propósito: si se declaran dentro del
// componente, cada render (p. ej. al cambiar de tema) crea un tipo de componente
// nuevo y React desmonta la página actual, perdiendo el estado de los formularios.
function RequiereSesion({ children }: { children: JSX.Element }) {
  const { sesion } = useAuth();
  if (!sesion) return <Navigate to="/login" replace />;
  return children;
}

function SoloAdministrador({ children }: { children: JSX.Element }) {
  const { sesion } = useAuth();
  if (!sesion) return <Navigate to="/login" replace />;
  if (sesion.usuario.rol !== 'ADMINISTRADOR') return <Navigate to="/" replace />;
  return children;
}

function NoTutor({ children }: { children: JSX.Element }) {
  const { sesion } = useAuth();
  if (!sesion) return <Navigate to="/login" replace />;
  if (sesion.usuario.rol === 'TUTOR') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const [tema, setTema] = useState<Tema>(temaInicial);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { sesion, salir } = useAuth();
  const oscuro = tema === 'oscuro';

  useEffect(() => {
    document.documentElement.dataset.theme = oscuro ? 'dark' : 'light';
    localStorage.setItem(CLAVE_TEMA, tema);
  }, [tema, oscuro]);

  return (
    <BrowserRouter>
      {sesion && (
        <header className="topbar">
          <Link
            to="/"
            className="brand"
            aria-label="Inicio · Registro de Estudiantes · Educación Especial"
          >
            <span className="brand-logo" aria-hidden="true">
              <IconoSombrero />
            </span>
            <span className="brand-text brand-text-larga">
              Registro de Estudiantes · Educación Especial
            </span>
            <span className="brand-text brand-text-corta">Registro de Estudiantes</span>
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuAbierto}
            aria-controls="menu-principal"
            onClick={() => setMenuAbierto((v) => !v)}
          >
            {menuAbierto ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
          <nav id="menu-principal" className={menuAbierto ? 'abierto' : ''} onClick={() => setMenuAbierto(false)}>
            <div className="nav-links">
              <NavLink to="/estudiantes" className={claseNav}>
                <Users size={15} aria-hidden="true" />
                Estudiantes
              </NavLink>
              {sesion.usuario.rol !== 'TUTOR' && (
                <NavLink to="/busqueda" className={claseNav}>
                  <Search size={15} aria-hidden="true" />
                  Búsqueda
                </NavLink>
              )}
              <NavLink to="/horarios" className={claseNav}>
                <CalendarDays size={15} aria-hidden="true" />
                Horarios
              </NavLink>
              {sesion.usuario.rol === 'ADMINISTRADOR' && (
                <NavLink to="/admisiones" className={claseNav}>
                  <ClipboardCheck size={15} aria-hidden="true" />
                  Admisiones
                </NavLink>
              )}
              {sesion.usuario.rol === 'ADMINISTRADOR' && (
                <NavLink to="/usuarios" className={claseNav}>
                  <UserPlus size={15} aria-hidden="true" />
                  Nuevos tutores
                </NavLink>
              )}
              {sesion.usuario.rol === 'ADMINISTRADOR' && (
                <NavLink to="/respaldo" className={claseNav}>
                  <Database size={15} aria-hidden="true" />
                  Copias de seguridad
                </NavLink>
              )}
            </div>
            <div className="nav-acciones">
              <button
                type="button"
                className="theme-toggle"
                title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                onClick={() => setTema(oscuro ? 'claro' : 'oscuro')}
              >
                <span className="tt-icon">
                  {oscuro ? (
                    <Sun size={14} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Moon size={14} strokeWidth={2.2} aria-hidden="true" />
                  )}
                </span>
                <span className="tt-text">{oscuro ? 'Día' : 'Noche'}</span>
              </button>
              <span className="user-chip" title={sesion.usuario.rol}>
                {sesion.usuario.nombre}
              </span>
              {sesion.usuario.rol !== 'TUTOR' && (
                <Link
                  to="/estudiantes/nuevo"
                  className="btn primary btn-nuevo"
                  title="Nuevo estudiante"
                  aria-label="Nuevo estudiante"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span className="btn-label">Nuevo estudiante</span>
                </Link>
              )}
              <button
                type="button"
                className="btn ghost logout-btn"
                onClick={salir}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut size={15} aria-hidden="true" />
                <span className="btn-label">Cerrar sesión</span>
              </button>
            </div>
          </nav>
        </header>
      )}
      <main className="container">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <RequiereSesion>
                <Dashboard />
              </RequiereSesion>
            }
          />
          <Route
            path="/estudiantes"
            element={
              <RequiereSesion>
                <Lista />
              </RequiereSesion>
            }
          />
          <Route
            path="/busqueda"
            element={
              <RequiereSesion>
                <Busqueda />
              </RequiereSesion>
            }
          />
          <Route
            path="/horarios"
            element={
              <RequiereSesion>
                <Horarios />
              </RequiereSesion>
            }
          />
          <Route
            path="/usuarios"
            element={
              <SoloAdministrador>
                <Usuarios />
              </SoloAdministrador>
            }
          />
          <Route
            path="/admisiones"
            element={
              <SoloAdministrador>
                <Admisiones />
              </SoloAdministrador>
            }
          />
          <Route
            path="/respaldo"
            element={
              <SoloAdministrador>
                <Respaldo />
              </SoloAdministrador>
            }
          />
          <Route
            path="/estudiantes/nuevo"
            element={
              <NoTutor>
                <Formulario />
              </NoTutor>
            }
          />
          <Route
            path="/estudiantes/:id"
            element={
              <RequiereSesion>
                <Detalle />
              </RequiereSesion>
            }
          />
          <Route
            path="/estudiantes/:id/editar"
            element={
              <NoTutor>
                <Formulario />
              </NoTutor>
            }
          />
        </Routes>
      </main>
    </BrowserRouter>
  );
}